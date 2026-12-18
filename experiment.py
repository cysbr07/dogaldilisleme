import json
import argparse
from data import ROOT, claims
from retrieval import METHODS, bm25, encode, matrix, hybrid, rerank, ids
from metrics import measures, evaluate
import numpy as np


def run(count, use_saved):
    selected = claims[:count]
    runs = {}
    def record(method, rankings):
        rows = [measures(r, c['gold']) for r, c in zip(rankings, selected)]
        matches = sum([d for d, _ in r[:10]] == [d for d, _ in c['methods'][method]['ranking']]
                      for c, r in zip(selected, rankings))
        runs[method] = dict(metrics=evaluate(rows), matches=matches,
                            rankings={c['id']: r for c, r in zip(selected, rankings)})
        print(method, runs[method]['metrics'], matches, '/', count, flush=True)

    if use_saved:
        for method in METHODS:
            record(method, [c['methods'][method]['ranking'] for c in selected])
    else:
        queries = [c['text'] for c in selected]
        lexical = [bm25(q) for q in queries]
        record('bm25', lexical)
        for key in ('minilm', 'bge'):
            scores = encode(key, queries, query=True) @ matrix(key).T
            semantic = [[(ids[i], float(row[i])) for i in np.argsort(-row, kind='stable')[:100]] for row in scores]
            record(key, semantic)
        fused = [hybrid(a, b) for a, b in zip(lexical, semantic)]
        record('hybrid', fused)
        record('rerank20', [rerank(q, r) for q, r in zip(queries, fused)])
    name = 'saved' if use_saved else 'live'
    (ROOT / f'{name}-{count}.json').write_text(json.dumps(runs), encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--saved', action='store_true')
    parser.add_argument('--count', type=int, default=300)
    args = parser.parse_args()
    if not 1 <= args.count <= len(claims):
        parser.error('1-300')
    run(args.count, args.saved)

