import fs from 'node:fs';
const read = file => fs.readFileSync(new URL(file,import.meta.url),'utf8');
const worker = read('bm25.js').replaceAll('export function','function').replace('export const','const') +
 read('search-worker.js').replace(/^import .*$/m,'').replace(/const response[\s\S]*?await response.json\(\);/,'const docs = data.docs;');
const script = read('app.js')
 .replace("new Worker('./search-worker.js',{type:'module'})",()=> 'new Worker(URL.createObjectURL(new Blob(['+JSON.stringify(worker)+'],{type:"text/javascript"})))')
 .replace("{type:'init'}",()=>"{type:'init',docs:"+read('corpus.json')+"}")
 .replace(/const benchmarkReady=.*$/m,()=> 'const benchmarkReady=Promise.resolve(benchmark='+read('benchmark.json')+');');
const html = read('index.html') .replace('src="app.js">',()=> '>'+script.replace(/<\/script/gi,'<\\/script'));
fs.writeFileSync(new URL('SciFact.html',import.meta.url),html);


