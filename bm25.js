// Same tokenizer, positive IDF, k1 and b as the evaluated Python baseline.
export const tokenize = text => text.toLowerCase().match(/[a-z0-9]+(?:[-'][a-z0-9]+)*/g) || [];
export function buildIndex(docs, k1 = 1.2, b = .25) {
  const postings = new Map();
  const lengths = new Float32Array(docs.length);
  docs.forEach((doc, i) => {
    const tokens = tokenize(`${doc.title} ${doc.text}`);
    lengths[i] = tokens.length;
    const counts = new Map();
    for (const token of tokens) counts.set(token, (counts.get(token) || 0) + 1);
    for (const [token, count] of counts) {
      if (!postings.has(token)) postings.set(token, []);
      postings.get(token).push([i, count]);
    }
  });
  const avg = lengths.reduce((a, b) => a + b, 0) / docs.length;
  for (const list of postings.values()) {
    const idf = Math.log1p((docs.length - list.length + .5) / (list.length + .5));
    for (const entry of list) {
      const [i, tf] = entry;
      entry[1] = Math.fround(idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * lengths[i] / avg)));
    }
  }
  return { docs, postings };
}
export function search(index, query, limit = 100) {
  const scores = new Float32Array(index.docs.length);
  for (const term of [...new Set(tokenize(query))].sort()) {
    for (const [i, weight] of index.postings.get(term) || []) scores[i] += weight;
  }
  return Array.from(scores, (score, i) => ({ id: index.docs[i].id, score, i }))
    .filter(x => x.score > 0).sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit).map(({ id, score }) => [id, score]);
}
