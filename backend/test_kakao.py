import io
import json
import os
import unittest
from unittest.mock import patch
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlsplit

from . import kakao


def document(place_id='900001', **changes):
    return {
        'id': place_id,
        'place_name': '  검증   카페 ',
        'address_name': '서울 성동구 테스트동 1',
        'road_address_name': '서울 성동구 테스트길 1',
        'category_group_code': 'CE7',
        'category_name': '음식점 > 카페',
        'x': '127.056',
        'y': '37.545',
        'place_url': f'https://place.map.kakao.com/{place_id}',
        **changes,
    }


def response(documents):
    return io.BytesIO(json.dumps({'documents': documents}).encode('utf-8'))


class KakaoVenueTests(unittest.TestCase):
    def test_valid_seoul_cafe_with_road_address(self):
        self.assertEqual(kakao.venue(document()), {
            'id': '900001', 'name': '검증 카페', 'category': '카페',
            'category_detail': '음식점 > 카페', 'address': '서울 성동구 테스트길 1',
            'lat': 37.545, 'lng': 127.056, 'url': 'https://place.map.kakao.com/900001',
        })

    def test_gyeonggi_restaurant_uses_lot_address_if_road_address_is_missing(self):
        place = kakao.venue(document(
            address_name='경기 수원시 팔달구 테스트동 2', road_address_name='',
            category_group_code='FD6', category_name='음식점 > 한식',
            x='127.002', y='37.266', place_url='http://place.map.kakao.com/900001',
        ))
        self.assertEqual(place['category'], '음식점')
        self.assertEqual(place['address'], '경기 수원시 팔달구 테스트동 2')

    def test_park_requires_provider_category_not_name_alone(self):
        park = document(category_group_code='AT4', category_name='여행 > 관광,명소 > 공원', place_name='검증 녹지')
        self.assertEqual(kakao.venue(park)['category'], '공원')
        self.assertIsNone(kakao.venue(document(
            category_group_code='', category_name='부동산 > 아파트', place_name='검증 공원 아파트',
        )))
        cafe = document(place_name='검증 공원 카페')
        self.assertEqual(kakao.venue(cafe)['category'], '카페')

    def test_rejects_invalid_provider_documents(self):
        for changes in (
            {'id': '', 'place_url': 'https://place.map.kakao.com/'},
            {'id': 'not-a-number', 'place_url': 'https://place.map.kakao.com/not-a-number'},
            {'place_name': ' '},
            {'road_address_name': '', 'address_name': ''},
            {'road_address_name': '인천 부평구 테스트길 1', 'x': '126.72'},
            {'road_address_name': '충남 천안시 테스트길 1'},
            {'x': '37.545', 'y': '127.056'},
            {'x': 'NaN'}, {'y': 'Infinity'}, {'x': None},
            {'y': '36.99'},  # Valid latitude in Gyeonggi, but not for a Seoul address.
            {'place_url': ''},
            {'place_url': 'ftp://place.map.kakao.com/900001'},
            {'place_url': 'https://place.map.kakao.com.example/900001'},
            {'place_url': 'https://place.map.kakao.com/900002'},
        ):
            with self.subTest(changes=changes):
                self.assertIsNone(kakao.venue(document(**changes)))
        self.assertIsNone(kakao.venue(None))


class KakaoSearchTests(unittest.TestCase):
    def test_default_queries_and_deduplication(self):
        cafe = document()
        restaurant = document('900002', category_group_code='FD6', category_name='음식점 > 한식')
        park = document('900003', category_group_code='AT4', category_name='여행 > 관광,명소 > 공원')
        invalid = document('900004', road_address_name='인천 부평구 테스트길 1')

        def send(request, timeout):
            url = urlsplit(request.full_url)
            params = parse_qs(url.query)
            self.assertEqual(url.scheme, 'https')
            self.assertEqual(url.hostname, 'dapi.kakao.com')
            self.assertEqual(request.get_header('Authorization'), 'KakaoAK test-key')
            self.assertEqual(timeout, 1.5)
            self.assertAlmostEqual(float(params['x'][0]), 127.03)
            self.assertAlmostEqual(float(params['y'][0]), 37.55)
            self.assertGreater(int(params['radius'][0]), 0)
            self.assertLessEqual(int(params['radius'][0]), 20000)
            if url.path.endswith('/category.json'):
                group = params['category_group_code'][0]
                observed.append(group)
                return response({'FD6': [restaurant, invalid], 'CE7': [cafe, cafe]}[group])
            self.assertTrue(url.path.endswith('/keyword.json'))
            self.assertEqual(params['query'], ['공원'])
            observed.append('공원')
            return response([park])

        observed = []
        with patch.object(kakao.urllib.request, 'urlopen', side_effect=send):
            result = kakao.search(center=(37.55, 127.03), key='test-key', timeout=1.5)
        self.assertCountEqual(observed, ['FD6', 'CE7', '공원'])
        self.assertEqual(result['status'], 'ok')
        self.assertCountEqual([p['id'] for p in result['places']], ['900001', '900002', '900003'])

    def test_keyword_is_sent_to_provider(self):
        observed = []

        def send(request, timeout):
            observed.extend(parse_qs(urlsplit(request.full_url).query).get('query', []))
            return response([])

        with patch.object(kakao.urllib.request, 'urlopen', side_effect=send):
            result = kakao.search(center=(37.55, 127.03), query='  성수   카페 ', key='test-key')
        self.assertIn('성수 카페', observed)
        self.assertEqual(result, {'status': 'ok', 'places': []})

    def test_missing_key_does_not_contact_provider(self):
        with patch.dict(os.environ, {kakao.KEY_ENV: '  '}), patch.object(kakao.urllib.request, 'urlopen') as call:
            self.assertEqual(kakao.search(), {'status': 'missing_key', 'places': []})
        call.assert_not_called()

    def test_success_with_no_qualified_places_is_not_an_error(self):
        with patch.object(kakao.urllib.request, 'urlopen', side_effect=lambda *_a, **_kw: response([None, {}])):
            result = kakao.search(center=(37.55, 127.03), key='test-key')
        self.assertEqual(result, {'status': 'ok', 'places': []})

    def test_http_network_and_bad_payload_errors_are_not_empty_successes(self):
        bad_responses = (
            HTTPError(kakao.CATEGORY_URL, 403, 'Forbidden', {}, None),
            URLError('offline'),
            io.BytesIO(b'not JSON'),
            io.BytesIO(b'{"documents": {}}'),
        )
        for failure in bad_responses:
            with self.subTest(failure=failure), patch.object(kakao.urllib.request, 'urlopen', side_effect=[failure]):
                result = kakao.search(center=(37.55, 127.03), key='test-key')
                self.assertEqual(result, {'status': 'provider_error', 'places': []})


if __name__ == '__main__':
    unittest.main()
