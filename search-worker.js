import { buildIndex, search } from './bm25.js';
let index;
self.onmessage = async ({data}) => {
  try {
    if (data.type === 'init') {
      const response = await fetch('./corpus.json');
      if (!response.ok) throw new Error('Makale koleksiyonu yüklenemedi.');
      const docs = await response.json();
      index = buildIndex(docs);
      self.postMessage({type:'ready', docs});
    } else if (data.type === 'search') {
      const start = performance.now();
      self.postMessage({type:'results', requestId:data.requestId, ranking:search(index,data.query), ms:performance.now()-start});
    }
  } catch (error) { self.postMessage({type:'error', message:error.message, requestId:data.requestId}); }
};
