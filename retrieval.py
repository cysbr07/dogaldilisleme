import re
import math
import hashlib
from collections import Counter, defaultdict
from functools import lru_cache
import numpy as np
from data import ROOT, ids, texts, by_id
from models import LOCK

METHODS = ('bm25', 'minilm', 'bge', 'hybrid', 'rerank20')


def tokenize(text):
    return re.findall(r"[a-z0-9]+(?:[-'][a-z0-9]+)*", text.lower())


@lru_cache(maxsize=1)
def postings():
    index = defaultdict(list)
    lengths = []
    for i, text in enumerate(texts):
        tokens = tokenize(text)
        lengths.append(len(tokens))
        for term, tf in Counter(tokens).items():
            index[term].append((i, tf))
    avg = sum(lengths) / len(ids)
    for rows in index.values():
        idf = math.log1p((len(ids) - len(rows) + .5) / (len(rows) + .5))
        for j, (i, tf) in enumerate(rows):
            rows[j] = (i, np.float32(idf * tf * 2.2 / (tf + 1.2 * (.75 + .25 * lengths[i] / avg))))
    return index


def bm25(query):
    scores = np.zeros(len(ids), dtype=np.float32)
    for term in sorted(set(tokenize(query))):
        for i, weight in postings().get(term, ()):
            scores[i] += weight
    return [(ids[i], float(scores[i])) for i in np.argsort(-scores, kind='stable')[:100] if scores[i] > 0]


@lru_cache(maxsize=3)
def model(key):
    import torch
    from transformers import AutoTokenizer, AutoModel, AutoModelForSequenceClassification
    torch.set_num_threads(6)
    path = ROOT / 'models' / key
    cls = AutoModelForSequenceClassification if key == 'reranker' else AutoModel
    net = cls.from_pretrained(path, local_files_only=True, use_safetensors=True).eval()
    if torch.cuda.is_available():
        net.cuda()
    return AutoTokenizer.from_pretrained(path, local_files_only=True), net


def encode(key, strings, query=False):
    import torch
    tokenizer, net = model(key)
    if query and key == 'bge':
        strings = ['Represent this sentence for searching relevant passages: ' + s for s in strings]
    order = sorted(range(len(strings)), key=lambda i: len(strings[i]))
    vectors = np.empty((len(strings), 384), dtype=np.float32)
    with torch.inference_mode():
        for start in range(0, len(order), 16):
            group = order[start:start+16]
            inputs = tokenizer([strings[i] for i in group], padding=True, truncation=True,
                               max_length=256 if key == 'minilm' else 512, return_tensors='pt').to(net.device)
            hidden = net(**inputs).last_hidden_state
            mask = inputs.attention_mask.unsqueeze(-1)
            pooled = hidden[:, 0] if key == 'bge' else (hidden * mask).sum(1) / mask.sum(1)
            vectors[group] = torch.nn.functional.normalize(pooled).cpu().numpy()
            if len(order) > 500 and start % 512 == 0:
                print(key, start, '/', len(order), flush=True)
    return vectors


@lru_cache(maxsize=2)
def matrix(key):
    signature = LOCK['models'][key]['revision'] + '\n'.join(texts)
    path = ROOT / 'index' / (key + '-' + hashlib.sha256(signature.encode()).hexdigest()[:16] + '.npy')
    if not path.exists():
        path.parent.mkdir(exist_ok=True)
        vectors = encode(key, texts)
        np.save(path.with_suffix('.tmp.npy'), vectors)
        path.with_suffix('.tmp.npy').replace(path)
    return np.load(path, allow_pickle=False)


def dense(key, query):
    scores = matrix(key) @ encode(key, [query], query=True)[0]
    return [(ids[i], float(scores[i])) for i in np.argsort(-scores, kind='stable')[:100]]


def hybrid(first, second):
    scores = defaultdict(float)
    for ranking in (first, second):
        for rank, (doc, _) in enumerate(ranking, 1):
            scores[doc] += 1 / (10 + rank)
    return sorted(scores.items(), key=lambda x: (-x[1], x[0]))[:100]


def rerank(query, candidates):
    import torch
    tokenizer, net = model('reranker')
    pairs = [(query, by_id[doc]) for doc, _ in candidates[:20]]
    inputs = tokenizer(pairs, truncation=True, padding=True, max_length=512, return_tensors='pt').to(net.device)
    with torch.inference_mode():
        scores = net(**inputs).logits.flatten().tolist()
    top = sorted(zip([d for d, _ in candidates[:20]], scores), key=lambda x: (-x[1], x[0]))
    ordered = top + candidates[20:]
    return [(doc, len(ordered)-i) for i, (doc, _) in enumerate(ordered)]


def search(query, method):
    if method == 'bm25':
        return bm25(query)
    if method in ('bge', 'minilm'):
        return dense(method, query)
    if method not in METHODS:
        raise ValueError(method)
    candidates = hybrid(bm25(query), dense('bge', query))
    return candidates if method == 'hybrid' else rerank(query, candidates)


if __name__ == '__main__':
    for name in ('bge', 'minilm'):
        print(name, matrix(name).shape, flush=True)

