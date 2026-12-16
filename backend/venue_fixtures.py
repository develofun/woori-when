"""Synthetic places for recommendation tests only; no live API calls."""


def fake_venue(place_id, name, lat, lng, *, address='서울 성동구 테스트길 1', category='카페'):
    return {
        'id': place_id,
        'name': name,
        'address': address,
        'category': category,
        'category_detail': f'음식점 > {category}' if category != '공원' else '여행 > 관광,명소 > 공원',
        'lat': lat,
        'lng': lng,
        'url': f'https://place.map.kakao.com/{place_id}',
    }


def fake_places():
    return [
        fake_venue('900004', '수원 검증 카페', 37.266, 127.002, address='경기 수원시 팔달구 테스트길 4'),
        fake_venue('900002', '성수 검증 카페', 37.545, 127.056),
        fake_venue('900001', '서울 검증 카페', 37.556, 126.982, address='서울 중구 테스트길 1'),
        fake_venue('900003', '여의도 검증 카페', 37.522, 126.924, address='서울 영등포구 테스트길 3'),
    ]
