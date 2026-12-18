import {readFileSync as read} from 'node:fs';
import {buildIndex,search} from './bm25.js';
import assert from 'node:assert/strict';
const load=name=>JSON.parse(read(new URL('./'+name+'.json',import.meta.url)));
const docs=load('corpus'), {claims,summary}=load('benchmark');
const ids=new Set(docs.map(d=>d.id));
assert.equal(ids.size,5183);
assert.equal(claims.length,300);
const index=buildIndex(docs);
let matches=0;
for(const method of ['bm25','minilm','bge','hybrid','rerank20']){
 const totals=[0,0,0,0];
 for(const c of claims){
  const rank=c.methods[method].ranking.map(r=>r[0]);
  assert.ok([...rank,...c.gold].every(id=>ids.has(id)));
  assert.equal(new Set(rank).size,10);
  if(method==='bm25' && JSON.stringify(search(index,c.text,10).map(r=>r[0]))===JSON.stringify(rank))matches++;
  const hits=rank.map(id=>Number(c.gold.includes(id)));
  const dcg=a=>a.reduce((s,h,i)=>s+h/Math.log2(i+2),0);
  const recall=n=>hits.slice(0,n).reduce((s,h)=>s+h,0)/c.gold.length;
  const metrics=[recall(5),recall(10),dcg(hits)/dcg(Array(Math.min(10,c.gold.length)).fill(1)),hits.includes(1)?1/(1+hits.indexOf(1)):0];
  metrics.forEach((x,i)=>totals[i]+=x/claims.length);
 }
 console.log(method,totals);
 ['Recall@5','Recall@10','nDCG@10','MRR@10'].forEach((key,i)=>assert.ok(Math.abs(totals[i]-summary[method][key])<1e-8,key));
}
console.log('BM25 top 10:',matches,'/',claims.length);
assert.equal(matches,claims.length);

