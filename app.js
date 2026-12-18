const $ = selector => document.querySelector(selector);
const labels = {bm25:'BM25', minilm:'MiniLM', bge:'BGE-small', hybrid:'Hibrit RRF', rerank20:'Yeniden sıralama'};
const routeTitles = {search:'Makale keşfet', experiments:'Deney sonuçları', compare:'Yöntemleri karşılaştır', saved:'Kaydedilenler', about:'Nasıl çalışır?'};
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const percent = value => new Intl.NumberFormat('tr-TR', {style:'percent', maximumFractionDigits:1}).format(value);
let docs = new Map(), benchmark, local = false, lastSearch, loading = false, serial = 0, toastTimer;
let saved = new Set();
try { const stored=JSON.parse(localStorage.getItem('scifact-reading-list') || '[]'); if(Array.isArray(stored)) saved=new Set(stored.filter(x=>typeof x==='string')); } catch { /* Storage may be unavailable in private browsing. */ }
function toast(message) { $('#toast').textContent=message; $('#toast').classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2600); }
function setStatus(message, error=false) { $('#search-status').textContent=message; $('#search-status').classList.toggle('error',error); }
function updateSaved() { $('#saved-count').textContent=saved.size; }
function toggleSaved(id) {
  if (!docs.has(id)) return;
  saved.has(id) ? saved.delete(id) : saved.add(id);
  try { localStorage.setItem('scifact-reading-list',JSON.stringify([...saved])); toast(saved.has(id)?'Makale okuma listene eklendi.':'Makale okuma listesinden çıkarıldı.'); }
  catch { toast('Tarayıcı depolaması kapalı. Liste yalnızca bu oturumda saklanır.'); }
  updateSaved();
  document.querySelectorAll('[data-save]').forEach(button=>{if(button.dataset.save===id){button.setAttribute('aria-pressed',String(saved.has(id)));button.innerHTML=saved.has(id)?'◆ Kaydedildi':'◇ Kaydet';}});
  if(location.hash==='#saved') renderSaved();
}
function card(id, rank, gold=false, score=null) {
  const doc=docs.get(id); if(!doc) return '';
  return `<article class="article-card"><div class="card-top">${rank?`<span class="rank">${rank}</span>`:''}<span>SCIFACT · ${esc(id)}</span>${gold?'<span class="gold">İlgili olarak etiketli</span>':''}<button class="save" data-save="${esc(id)}" aria-pressed="${saved.has(id)}" aria-label="Makaleyi kaydet: ${esc(doc.title)}">${saved.has(id)?'◆ Kaydedildi':'◇ Kaydet'}</button></div><h3 lang="en">${esc(doc.title)}</h3><p class="abstract abstract-preview" lang="en">${esc(doc.text)}</p><details><summary>Tam özeti oku</summary><p class="abstract" lang="en">${esc(doc.text)}</p></details><div class="card-bottom"><span>${score===null?'Makale özeti':`Sıralama puanı: ${Number(score).toFixed(3)}`}</span><a href="https://scholar.google.com/scholar?q=${encodeURIComponent(doc.title)}" target="_blank" rel="noopener noreferrer">Scholar'da başlığı ara ↗</a></div></article>`;
}
const empty = (title,message) => `<div class="empty-state"><h2>${esc(title)}</h2><p>${esc(message)}</p></div>`;
let readyResolve, readyReject;
const ready = new Promise((resolve,reject)=>{readyResolve=resolve;readyReject=reject;});
ready.catch(()=>{});
let worker;
const pending=new Map();
function failWorker(message) { readyReject(new Error(message));setStatus(message,true);for(const task of pending.values())task.reject(new Error(message));pending.clear(); }
try {
  worker=new Worker('./search-worker.js',{type:'module'});
  worker.onmessage=({data})=>{
    if(data.type==='ready') { docs=new Map(data.docs.map(doc=>[doc.id,doc])); saved=new Set([...saved].filter(id=>docs.has(id)));updateSaved();readyResolve();if(!loading)setStatus(local?'Canlı arama hazır · Beş yöntem de kullanılabilir.':'Arama hazır · BM25, 5.183 makalede tarayıcında çalışır.'); }
    if(data.type==='results') { const task=pending.get(data.requestId);if(task){pending.delete(data.requestId);task.resolve(data);} }
    if(data.type==='error') failWorker(data.message);
  };
  worker.onerror=()=>failWorker('Arama motoru yüklenemedi. Bağlantını kontrol edip sayfayı yenile.');
  worker.postMessage({type:'init'});
} catch { failWorker('Bu tarayıcı arama motorunu başlatamadı. Güncel bir tarayıcıyla yeniden dene.'); }
const benchmarkReady=fetch('./benchmark.json').then(response=>{if(!response.ok)throw new Error('Deney verisi yüklenemedi.');return response.json();}).then(value=>{benchmark=value;return value;});
benchmarkReady.catch(()=>{});
const healthReady=(async()=>{
  if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))return;
  try {
    const response=await fetch('/api/health',{signal:AbortSignal.timeout(3000)});
    if(response.ok && (await response.json()).service==='scifact-live') {
      local=true;
      $('#method').innerHTML=Object.entries(labels).map(([id,label])=>`<option value="${id}">${label}${id==='bm25'?' · Kelime eşleşmesi':id==='bge'?' · Anlamsal arama':''}</option>`).join('');
      if(docs.size&&!loading)setStatus('Canlı arama hazır · Beş yöntem de kullanılabilir.');
      $('#mode-description').textContent='Yerel Python sunucusuna bağlısın. Beş arama yöntemi de kendi yazdığın yeni iddialarda çalışır. İlk anlamsal aramada model yüklemesi biraz zaman alabilir. Deney sayfaları kayıtlı araştırma sonuçlarını gösterir.';
    }
  } catch { /* Static preview intentionally has no Python API. */ }
})();
async function runSearch(event) {
  event?.preventDefault();if(loading)return;
  const query=$('#query').value.trim();if(!query){setStatus('Önce İngilizce bir bilimsel iddia yaz.',true);$('#query').focus();return;}
  loading=true;$('#search-button').disabled=true;$('#search-button').textContent='Aranıyor…';$('#search-results').setAttribute('aria-busy','true');
  $('#search-results').hidden=true;$('#search-intro').hidden=true;setStatus('İlgili makaleler aranıyor. İlk aramada koleksiyon veya model yüklenebilir…');
  try {
    await Promise.all([ready,healthReady]);
    const method=$('#method').value;let result;
    if(method==='bm25') {
      result=await new Promise((resolve,reject)=>{const requestId=++serial;pending.set(requestId,{resolve,reject});worker.postMessage({type:'search',query,requestId});});
    } else {
      if(!local)throw new Error('Bu yöntem yeni iddialarda yerel Python sunucusu gerektirir.');
      const response=await fetch('/api/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,method}),signal:AbortSignal.timeout(180000)});
      const body=await response.json();if(!response.ok)throw new Error(body.error||'Arama tamamlanamadı.');result=body;
    }
    lastSearch={query,method,ranking:result.ranking,ms:result.ms,created_at:new Date().toISOString()};
    renderResults();setStatus(`${labels[method]} · Arama tamamlandı. ${query.match(/[çğıöşü]/i)?'Türkçe sorgular için ölçülmüş başarı sunulmuyor; İngilizce denemeni öneririz.':''}`);
  } catch(error) {lastSearch=null;setStatus(error.message||'Arama tamamlanamadı. Yeniden deneyebilirsin.',true);$('#search-results').hidden=false;$('#result-count').textContent='';$('#result-list').innerHTML=empty('Arama tamamlanamadı','Yukarıdaki açıklamayı kontrol edip tekrar dene.');$('#result-context').textContent='';}
  finally {loading=false;$('#search-button').disabled=false;$('#search-button').innerHTML='Makaleleri bul <span aria-hidden="true">↗</span>';$('#search-results').removeAttribute('aria-busy');}
}
function renderResults() {
  if(!lastSearch)return;
  const limit=Number($('#limit').value), ranking=lastSearch.ranking.slice(0,limit);
  $('#search-results').hidden=false;$('#search-intro').hidden=true;
  $('#result-count').textContent=ranking.length?`İlk ${ranking.length}`:'';
  $('#result-context').textContent=`“${lastSearch.query}” · ${labels[lastSearch.method]} · ${new Intl.NumberFormat('tr-TR',{maximumFractionDigits:0}).format(lastSearch.ms)} ms (indirme ve başlangıç hariç)`;
  $('#result-list').innerHTML=ranking.length?ranking.map(([id,score],i)=>card(id,i+1,false,score)).join(''):empty('Eşleşen makale bulunamadı.','Daha genel İngilizce terimler kullanarak veya başka bir bilimsel iddiayla tekrar dene.');
}
function renderSaved() {
  $('#saved-list').innerHTML=saved.size?[...saved].map(id=>card(id,null)).join(''):empty('Okuma listen henüz boş.','Arama sonuçlarında “Kaydet” düğmesine basarak makaleleri buraya ekleyebilirsin.');
}
function renderExperiments() {
  const summary=benchmark.summary;
  $('#experiment-content').innerHTML=`<div class="metric-cards"><article class="surface"><span>En yüksek Recall@5</span><strong>${percent(summary.bge['Recall@5'])}</strong><small>BGE-small · 300 test iddiası</small></article><article class="surface"><span>BM25'e göre fark</span><strong>+8,12</strong><small>Yüzde puan · BGE-small</small></article><article class="surface"><span>Değerlendirme</span><strong>300</strong><small>İddia · 339 ilgili makale eşleşmesi</small></article></div><div class="surface"><div class="section-head"><h2>İlk 5 sonuç ne kadarını buluyor?</h2><span class="muted">Recall@5 · yüksek daha iyi</span></div><div class="chart">${Object.entries(labels).map(([id,label])=>`<div class="chart-row ${id==='bge'?'best':''}"><span>${label}</span><div class="chart-track"><div class="chart-fill" style="width:${summary[id]['Recall@5']*100}%"></div></div><strong>${percent(summary[id]['Recall@5'])}</strong></div>`).join('')}</div><p class="muted">Çubukların tamamı %100'ü temsil eder. Değerler, her iddia için hesaplanan Recall@5'in ortalamasıdır; “iddiaların yüzde kaçı doğru?” anlamına gelmez.</p></div><div class="table-wrap"><table><caption class="sr-only">Beş yöntemin test sonuçları</caption><thead><tr><th scope="col">Yöntem</th><th scope="col">Recall@5</th><th scope="col">Recall@10</th><th scope="col">nDCG@10</th><th scope="col">MRR@10</th></tr></thead><tbody>${Object.entries(labels).map(([id,label])=>`<tr class="${id==='bge'?'best':''}"><th scope="row">${label}</th>${['Recall@5','Recall@10','nDCG@10','MRR@10'].map(metric=>`<td>${summary[id][metric].toLocaleString('tr-TR',{minimumFractionDigits:4,maximumFractionDigits:4})}</td>`).join('')}</tr>`).join('')}</tbody></table></div><button class="outline" id="export-metrics">Sonuç tablosunu indir · CSV ↓</button><div class="notice"><span>ⓘ</span><p><b>Daha karmaşık yöntem, her zaman daha iyi sonuç vermedi.</b> Bu deneyde BGE-small en yüksek Recall@5 değerine ulaştı. Hibrit ve yeniden sıralama yöntemleri bu ölçütte BGE'yi geçmedi. BGE–BM25 farkının %95 güven aralığı yaklaşık +2,75 ile +13,56 yüzde puandır.</p></div>`;
  $('#export-metrics').onclick=()=>download('scifact-deney-sonuclari.csv','text/csv;charset=utf-8','\uFEFF'+['Yöntem,Recall@5,Recall@10,nDCG@10,MRR@10',...Object.entries(labels).map(([id,label])=>[label,...['Recall@5','Recall@10','nDCG@10','MRR@10'].map(metric=>summary[id][metric])].join(','))].join('\r\n'));
}
function fillClaims() {
  const filter=$('#claim-filter').value.toLowerCase().trim(), previous=$('#claim').value;
  const claims=benchmark.claims.filter(claim=>`${claim.id} ${claim.text}`.toLowerCase().includes(filter));
  $('#claim').innerHTML=claims.map(claim=>`<option value="${claim.id}">${claim.id} · ${esc(claim.text)}</option>`).join('');
  if(claims.some(claim=>claim.id===previous))$('#claim').value=previous;
  $('#claim').disabled=!claims.length;$('#comparison-status').textContent=claims.length?`${claims.length} test iddiası`:'Bu filtreyle iddia bulunamadı. Başka bir kelime dene.';
  renderComparison();
}
function renderComparison() {
  const claim=benchmark?.claims.find(claim=>claim.id===$('#claim').value);
  if(!claim){$('#comparison').innerHTML='';return;}
  $('#comparison').innerHTML=[$('#compare-left').value,$('#compare-right').value].map(method=>{
    const result=claim.methods[method];if(!result)return '';
    return `<div><div class="compare-title"><h2>${labels[method]}</h2><span>Recall@5 ${percent(result.recall5)}</span></div>${result.ranking.slice(0,5).map(([id],i)=>card(id,i+1,claim.gold.includes(id))).join('')}</div>`;
  }).join('');
}
let compareInitialized=false, routeSerial=0;
async function route() {
  const current=++routeSerial, routeName=location.hash.slice(1) in routeTitles?location.hash.slice(1):'search';
  document.querySelectorAll('.view').forEach(view=>view.hidden=view.id!==`view-${routeName}`);
  document.querySelectorAll('[data-route]').forEach(link=>{const active=link.dataset.route===routeName;link.classList.toggle('active',active);active?link.setAttribute('aria-current','page'):link.removeAttribute('aria-current');});
  $('#crumb').textContent=routeTitles[routeName];document.title=`${routeTitles[routeName]} — SciFact Lab`;
  try {
    if(routeName==='saved'){await ready;if(current===routeSerial)renderSaved();}
    if(routeName==='experiments'){await benchmarkReady;if(current===routeSerial)renderExperiments();}
    if(routeName==='compare'){
      await Promise.all([ready,benchmarkReady]);if(current!==routeSerial)return;
      if(!compareInitialized){for(const selector of ['#compare-left','#compare-right'])$(selector).innerHTML=Object.entries(labels).map(([id,label])=>`<option value="${id}">${label}</option>`).join('');$('#compare-right').value='bge';compareInitialized=true;}
      fillClaims();
    }
  } catch { toast('Veriler yüklenemedi. Bağlantını kontrol edip sayfayı yenile.'); }
}
function download(name,type,content) {
  const url=URL.createObjectURL(new Blob([content],{type}));const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.addEventListener('click',event=>{
  const save=event.target.closest('[data-save]');if(save)toggleSaved(save.dataset.save);
  const example=event.target.closest('[data-query]');if(example&&!loading){$('#query').value=example.dataset.query;runSearch();}
});
$('#search-form').addEventListener('submit',runSearch);$('#limit').addEventListener('change',renderResults);
$('#export-results').onclick=()=>{if(lastSearch)download('scifact-arama.json','application/json',JSON.stringify({...lastSearch,results:lastSearch.ranking.map(([id,score])=>({...docs.get(id),score}))},null,2));};
$('#claim-filter').oninput=fillClaims;$('#claim').onchange=renderComparison;$('#compare-left').onchange=renderComparison;$('#compare-right').onchange=renderComparison;
window.addEventListener('hashchange',()=>{route();window.scrollTo({top:0,behavior:'instant'});});updateSaved();route();
