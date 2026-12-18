from pathlib import Path
import json

ROOT = Path(__file__).resolve().parent
DATA = ROOT


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


docs = read_json(DATA / 'corpus.json')
claims = read_json(DATA / 'benchmark.json')['claims']
ids = [doc['id'] for doc in docs]
texts = [f"{doc['title']} {doc['text']}" for doc in docs]
by_id = dict(zip(ids, texts))
if len(by_id) != 5183 or len(claims) != 300:
    raise ValueError('Eksik SciFact verisi')

