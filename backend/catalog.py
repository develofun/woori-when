"""Participant lookup and ranking of candidates returned by Kakao Local."""
import math
if __package__:
    from . import kakao
    from .directory import build_directory, normalize
    from .locations import NEIGHBORHOODS
    from .transit import make_estimator
else:
    import kakao
    from directory import build_directory, normalize
    from locations import NEIGHBORHOODS
    from transit import make_estimator
LOCATIONS = {
    '강남역': (37.4981, 127.0276), '성수역': (37.5446, 127.0560),
    '여의도역': (37.5216, 126.9242), '홍대입구역': (37.5572, 126.9245),
    '잠실역': (37.5133, 127.1001), '왕십리역': (37.5615, 127.0378),
    '공덕역': (37.5440, 126.9516), '신촌역': (37.5551, 126.9368),
    '서울역': (37.5547, 126.9707), '사당역': (37.4765, 126.9816),
    '건대입구역': (37.5404, 127.0692), '광화문역': (37.5715, 126.9769),
    '종각역': (37.5702, 126.9830), '을지로입구역': (37.5660, 126.9827),
    '합정역': (37.5496, 126.9140), '신도림역': (37.5089, 126.8912),
    '선릉역': (37.5045, 127.0490), '서울숲역': (37.5436, 127.0447),
    '혜화역': (37.5822, 127.0019), '고속터미널역': (37.5049, 127.0049),
}

def demo_person(person_id, name, origin, home, days):
    return {
        'id': f'demo-{person_id}', 'name': name, 'origin': origin, 'home': home,
        'dates': [f'2026-06-{day:02}' for day in days],
    }
DEMO_STATE = {
    'selected': '2026-06-18',
    'people': [
        demo_person(1, '김민지', '강남역', '사당역', [10, 16, 18, 20, 24, 27]),
        demo_person(2, '이준호', '성수역', '왕십리역', [12, 18, 20, 24, 26]),
        demo_person(3, '박서연', '여의도역', '공덕역', [13, 16, 18, 20, 27]),
        demo_person(4, '최현우', '홍대입구역', '신촌역', [12, 17, 18, 20, 29]),
        demo_person(5, '정하은', '잠실역', '건대입구역', [13, 17, 20, 24, 26]),
    ],
}
STATIONS = LOCATIONS.copy()
REGIONS, LOCATION_INDEX, LOCATION_OPTIONS = build_directory(STATIONS, NEIGHBORHOODS)
LOCATIONS.update(NEIGHBORHOODS)
def distance_km(start, end):
    lat1, lng1, lat2, lng2 = map(math.radians, (*start, *end))
    h = math.sin((lat2 - lat1) / 2) ** 2 + (
        math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    )
    return 2 * 6371.0088 * math.asin(math.sqrt(min(1.0, h)))
route_minutes = make_estimator(STATIONS, distance_km)

def recommend(people, date, query):
    attending = [person for person in people if date in person.dates]
    if not attending:
        return {'status': 'ok', 'places': []}
    legs = [(LOCATION_INDEX.get(normalize(person.origin)),
             LOCATION_INDEX.get(normalize(person.home))) for person in attending]
    unresolved = [f'{person.name} · {label}: {text}' for person, (origin, home) in zip(attending, legs)
                  for label, text, coord in [('출발지', person.origin, origin), ('귀가 위치', person.home, home)]
                  if coord is None]
    points = [point for leg in legs for point in leg if point is not None]
    center = tuple(sum(axis) / len(points) for axis in zip(*points)) if points else None
    result = kakao.search(center=center, query=query)
    candidates = []
    for place in result['places']:
        point = (place['lat'], place['lng'])
        distance = (sum(distance_km(origin, point) + distance_km(point, home)
                        for origin, home in legs) if not unresolved else None)
        times = ([minutes for origin, home in legs
                  for minutes in (route_minutes(origin, point), route_minutes(point, home))] if not unresolved else [])
        total_minutes = sum(times) if times and all(n is not None for n in times) else None
        candidates.append((total_minutes, {**place,
            'distance': round(distance, 1) if distance is not None else None,
            'minutes': round(total_minutes) if total_minutes is not None else None,
            'unresolved': unresolved,
        }))
    candidates.sort(key=lambda candidate: (
        candidate[1]['distance'] if candidate[1]['distance'] is not None else math.inf,
        candidate[0] if candidate[0] is not None else math.inf, candidate[1]['id'],
    ))
    return {'status': result['status'], 'places': [place for _, place in candidates[:3]], 'unresolved': unresolved}
