from math import log2
from statistics import mean


def measures(ranking, gold):
    relevant = set(gold)
    if not relevant:
        raise ValueError('En az bir ilgili belge gerekir')
    ranks = [i for i, (doc, _) in enumerate(ranking[:10], 1) if doc in relevant]
    ideal = sum(1/log2(i+1) for i in range(1, min(len(relevant), 10)+1))
    return {'Recall@5': sum(i <= 5 for i in ranks)/len(relevant),
            'Recall@10': len(ranks)/len(relevant),
            'MRR@10': 1/ranks[0] if ranks else 0,
            'nDCG@10': sum(1/log2(i+1) for i in ranks)/ideal}


def evaluate(rows):
    return {key: mean(row[key] for row in rows) for key in rows[0]}

