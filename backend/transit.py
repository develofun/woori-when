"""Offline, reduced Seoul rail network for comparing sample locations.

Edges join successive *modeled* stations on one line (intermediate stops
are not necessarily listed). Costs are modeling assumptions, not published
journey times: 30 km/h commercial rail speed, 12% rail detour, 4.5 km/h
walking with 25% detour, 4 min initial wait, 6 min per interchange.
"""
from collections import defaultdict
from functools import lru_cache
from heapq import heappush, heappop
from math import inf

LINES = (
    '서울역 시청역 종각역 종로3가역',
    '시청역 을지로입구역 을지로3가역 왕십리역 성수역 건대입구역 잠실역 삼성역 선릉역 강남역 교대역 사당역 신도림역 당산역 합정역 홍대입구역 신촌역 충정로역 시청역',
    '교대역 고속터미널역 압구정역 옥수역 충무로역 을지로3가역 종로3가역',
    '사당역 이촌역 서울역 충무로역 혜화역',
    '여의도역 공덕역 충정로역 광화문역 종로3가역 왕십리역',
    '합정역 공덕역 삼각지역',
    '당산역 여의도역 고속터미널역',
    '왕십리역 서울숲역 압구정로데오역 선릉역',
    '서울역 공덕역 홍대입구역',
)
INTERCHANGES = {
    '시청역': (37.5657,126.9771), '종로3가역': (37.5704,126.9919),
    '을지로3가역': (37.5663,126.9917), '삼성역': (37.5088,127.0630),
    '교대역': (37.4934,127.0140), '당산역': (37.5349,126.9026),
    '충정로역': (37.5598,126.9641), '압구정역': (37.5271,127.0285),
    '옥수역': (37.5407,127.0173), '충무로역': (37.5614,126.9941),
    '이촌역': (37.5223,126.9747), '삼각지역': (37.5348,126.9727),
    '압구정로데오역': (37.5274,127.0406),
}

def make_estimator(stations, distance):
    points = {**stations, **INTERCHANGES}
    graph = defaultdict(list)
    for line, sequence in enumerate(LINES):
        names = sequence.split()
        for a, b in zip(names, names[1:]):
            cost = distance(points[a], points[b]) * 1.12 / 30 * 60
            graph[a].append((b, line, cost))
            graph[b].append((a, line, cost))

    @lru_cache(maxsize=128)
    def rail_from(start):
        queue = [(0, start, -1)]
        best = {(start, -1): 0}
        result = {start: 0}
        while queue:
            cost, node, prev = heappop(queue)
            if cost > best[node, prev]:
                continue
            for dest, line, edge in graph[node]:
                total = cost + (0 if prev == line else 4 if prev == -1 else 6) + edge
                if total < best.get((dest, line), inf):
                    best[dest, line] = total
                    result[dest] = min(total, result.get(dest, inf))
                    heappush(queue, (total, dest, line))
        return result

    @lru_cache(maxsize=512)
    def access(point):
        nearby = sorted((distance(point, points[n]), n) for n in graph)
        return [(km * 1.25 / 4.5 * 60, name) for km, name in nearby[:3] if km <= 2.5]

    @lru_cache(maxsize=8192)
    def estimate(start, end):
        km = distance(start, end)
        best = km * 1.25 / 4.5 * 60 if km <= 1.5 else inf
        for walk_in, a in access(start):
            for walk_out, b in access(end):
                best = min(best, walk_in + rail_from(a).get(b, inf) + walk_out)
        return None if best == inf else best
    return estimate
