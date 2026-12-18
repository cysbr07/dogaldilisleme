from collections import defaultdict
import csv
import json
from data import ROOT, read_json, claims, ids

base = ROOT
queries = {row['_id']: row['text'] for row in map(json.loads, (base / 'queries.jsonl').read_text(encoding='utf8').splitlines())}
dev = set(read_json(ROOT / 'dev.json'))


def labels(split):
    result = defaultdict(set)
    with (base / (split+'.tsv')).open(encoding='utf8') as f:
        for row in csv.DictReader(f, delimiter='\t'):
            if int(row['score']) > 0:
                result[row['query-id']].add(row['corpus-id'])
    return dict(result)


if __name__ == '__main__':
    train, test = labels('train'), labels('test')
    assert len(train) == 809 and len(test) == 300 and len(dev) == 163
    assert dev <= train.keys() and train.keys().isdisjoint(test)
    import re
    def normalized(k):
        return ' '.join(re.findall('[a-z0-9]+', queries[k].lower()))
    test_texts = set(map(normalized, test))
    excluded = {k for k in train if normalized(k) in test_texts}
    print('Excluded:', excluded)
    assert dev.isdisjoint(excluded)
    fit = train.keys()-dev-excluded
    assert set().union(*(train[k] for k in fit)).isdisjoint(set().union(*(train[k] for k in dev)))
    assert set().union(*train.values(), *test.values()) <= set(ids)
    assert {c['id'] for c in claims} == test.keys()
    for c in claims:
        assert set(c['gold']) == test[c['id']]
        assert c['text'].strip() == queries[c['id']].strip()
    print('SciFact:', len(ids), 'fit:', len(fit), 'dev:', len(dev), 'test:', len(test), 'pairs:', sum(map(len,test.values())))


