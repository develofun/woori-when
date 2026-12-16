"""Exercise the directory -> saved participant -> recommendation path in a temporary DB."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from . import catalog, main
from .directory import normalize
from .venue_fixtures import fake_places


class RegionalSearchTests(unittest.TestCase):
    def setUp(self):
        provider = patch.object(catalog.kakao, 'search', return_value={'status': 'ok', 'places': fake_places()})
        provider.start()
        self.addCleanup(provider.stop)

    def test_city_and_county_reference_points(self):
        options = main.get_location_directory()['locations']
        for province, kinds, count in [('서울특별시', {'구'}, 25), ('경기도', {'시', '군'}, 31)]:
            labels = {p['full'] for p in options if p['full'].split()[0] == province
                      and len(p['full'].split()) == 2 and p['kind'] in kinds and p['located']}
            self.assertEqual(len(labels), count, province)
            for label in labels:
                self.assertEqual(catalog.LOCATION_INDEX[normalize(label)], catalog.REGIONS[label])
    def test_gyeonggi_legs_are_used_after_save(self):
        options = main.get_location_directory()['locations']
        def find(suffix, kind):
            return next(p['full'] for p in options if p['full'].startswith('경기도 ')
                        and p['full'].endswith(suffix) and p['kind'] == kind and p['located'])
        origin = find('수원역', '역')
        home = find('분당구 정자1동', '동')
        day = '2026-06-20'
        p = main.Person(id='test', name='참석자', origin=origin, home=home, dates=[day])
        with tempfile.TemporaryDirectory() as tmp, patch.object(main, 'DB_PATH', str(Path(tmp)/'meeting.db')):
            main.init_db()
            state = main.State(selected=day, people=[p])
            main.put_state(state)
            self.assertEqual(main.get_state(), state)
            response = main.get_recommendations(day, '')
            self.assertEqual(response['status'], 'ok')
            places = response['places']
            self.assertEqual(len(places), 3)
            for place in places:
                point = (place['lat'], place['lng'])
                km = catalog.distance_km(catalog.REGIONS[origin], point) + catalog.distance_km(point, catalog.REGIONS[home])
                self.assertFalse(place['unresolved'])
                self.assertEqual(place['distance'], round(km, 1))
    def test_hoegi_to_pangyo_uses_station_points_after_reload(self):
        origin = '서울특별시 동대문구 회기역'
        home = '경기도 성남시 분당구 판교역'
        for label, expected in [(origin, (37.5897, 127.0579)), (home, (37.3953, 127.1112))]:
            point = catalog.REGIONS[label]
            self.assertLess(catalog.distance_km(point, expected), 0.15)
            leaf = label.split()[-1]
            for alias in (leaf, leaf[:-1], label):
                self.assertEqual(catalog.LOCATION_INDEX[normalize(alias)], point)
        day = '2026-06-21'
        with tempfile.TemporaryDirectory() as tmp, patch.object(main, 'DB_PATH', str(Path(tmp)/'meeting.db')):
            main.init_db()
            main.put_state(main.State(selected=day, people=[main.Person(
                id='route', name='참여자', origin=origin, home=home, dates=[day])]))
            main.init_db()
            response = main.get_recommendations(day, '')
            self.assertEqual(response['status'], 'ok')
            result = response['places']
            self.assertEqual(len(result), 3)
            for venue in result:
                point = (venue['lat'], venue['lng'])
                km = sum(catalog.distance_km(catalog.REGIONS[label], point) for label in (origin, home))
                self.assertFalse(venue['unresolved'])
                self.assertEqual(venue['distance'], round(km, 1))
    def test_directory_full_names_resolve_to_selected_coordinates(self):
        options = main.get_location_directory()['locations']
        for p in options:
            with self.subTest(full=p['full']):
                self.assertTrue(p['located'])
                self.assertEqual(catalog.LOCATION_INDEX[normalize(p['full'])], catalog.REGIONS[p['full']])
    def test_preserved_station_and_neighborhood_inputs(self):
        for label, coords in catalog.LOCATIONS.items():
            self.assertEqual(catalog.LOCATION_INDEX[normalize(label)], coords, label)
