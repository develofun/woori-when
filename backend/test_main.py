import tempfile
import unittest
from collections import Counter
from pathlib import Path
from unittest.mock import patch
from types import SimpleNamespace
from pydantic import ValidationError
if __package__:
    from . import catalog
    from . import main
    from .catalog import LOCATIONS, distance_km
    from .venue_fixtures import fake_places, fake_venue
else:
    import catalog
    import main
    from catalog import LOCATIONS, distance_km
    from venue_fixtures import fake_places, fake_venue
class MeetingTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        db_path = patch.object(main, 'DB_PATH', str(Path(directory.name) / 'test.db'))
        db_path.start()
        self.addCleanup(db_path.stop)
        main.init_db()
        self.candidates = fake_places()
        provider = patch.object(catalog.kakao, 'search', return_value={'status': 'ok', 'places': self.candidates})
        self.search = provider.start()
        self.addCleanup(provider.stop)
    def test_seed_dates(self):
        state = main.get_state()
        counts = Counter(day for person in state.people for day in person.dates)
        self.assertEqual(len(state.people), 5)
        self.assertEqual(state.selected, '2026-06-18')
        self.assertEqual(counts.most_common(3), [
            ('2026-06-20', 5), ('2026-06-18', 4), ('2026-06-24', 3),
        ])
    def test_saved_empty_meeting_is_not_reseeded(self):
        state = main.State(people=[], selected='2026-06-23')
        main.put_state(state)
        main.init_db()
        self.assertEqual(main.get_state(), state)
        response = main.get_recommendations(state.selected, '')
        self.assertEqual(response['status'], 'ok')
        self.assertEqual(response['places'], [])
        self.search.assert_not_called()
    def test_invalid_date(self):
        with self.assertRaises(ValidationError):
            main.State(people=[], selected='2026-02-30')
    def test_history_is_unique_and_recent_first(self):
        for query in ['성수    카페', '공원', ' 성수 카페 ']:
            main.post_history(main.Search(query=query))
        main.init_db()
        self.assertEqual(main.get_history(), {'queries': ['성수 카페', '공원']})
    def test_rank_by_attendees_round_trip_and_keep_provider_fields(self):
        date = '2026-06-18'
        state = main.get_state()
        attending = [person for person in state.people if date in person.dates]
        state.people[-1].origin = '미지원 위치'  # A non-attendee must not affect results.
        main.put_state(state)
        response = main.get_recommendations(date, '카페')
        self.assertEqual(response['status'], 'ok')
        self.assertEqual(response['date'], date)
        self.assertEqual(self.search.call_args.kwargs['query'], '카페')
        places = response['places']
        self.assertEqual(len(places), 3)

        def total(place):
            point = (place['lat'], place['lng'])
            return round(sum(distance_km(LOCATIONS[person.origin], point) +
                             distance_km(point, LOCATIONS[person.home]) for person in attending), 1)

        expected = sorted(self.candidates, key=total)[:3]
        self.assertEqual([p['id'] for p in places], [p['id'] for p in expected])
        for place, candidate in zip(places, expected):
            for field in ('id', 'name', 'address', 'category', 'lat', 'lng', 'url'):
                self.assertEqual(place[field], candidate[field])
            self.assertEqual(place['distance'], total(candidate))
            self.assertFalse(place['unresolved'])

    def test_recommendations_pass_provider_status_without_demo_fallback(self):
        date = main.get_state().selected
        for status in ('missing_key', 'provider_error', 'ok'):
            with self.subTest(status=status):
                self.search.return_value = {'status': status, 'places': []}
                response = main.get_recommendations(date, '')
                self.assertEqual(response['status'], status)
                self.assertEqual(response['date'], date)
                self.assertEqual(response['places'], [])
    def test_unknown_attendee_location_yields_no_distance(self):
        state = main.get_state()
        state.people[0].origin = '미지원 위치'
        main.put_state(state)
        places = main.get_recommendations(state.selected, '')['places']
        self.assertEqual(len(places), 3)
        self.assertTrue(all(place['distance'] is None for place in places))
        self.assertTrue(all(place['minutes'] is None and place['unresolved'] for place in places))
    def test_locations_and_old_values_survive_reopening(self):
        state = main.get_state()
        state.people[0].origin = '강남'
        state.people[0].home = '마포구 연남동'
        main.put_state(state)
        main.init_db()
        self.assertEqual(main.get_state(), state)
        place = main.get_recommendations(state.selected, '')['places'][0]
        self.assertFalse(place['unresolved'])
        self.assertGreater(place['minutes'], 0)
        self.assertNotIn('신사동', catalog.LOCATION_INDEX)
        self.assertIn('서래마을', catalog.LOCATION_INDEX)
    def test_rounded_distance_then_time(self):
        lat, lng = LOCATIONS['강남역']
        # ~0.20 and ~0.22 km across two legs: the same displayed 0.2 km.
        points = [('900011', lat + .0009, 20), ('900012', lat + .001, 10), ('900013', lat + .002, 2)]
        self.search.return_value = {'status': 'ok', 'places': [fake_venue(key, key, y, lng) for key, y, _ in points]}
        costs = {y: minutes for key, y, minutes in points}
        person = SimpleNamespace(dates=['d'], origin='강남역', home='강남', name='참석자')
        def times(a, b):
            return costs.get(max(a[0], b[0]))
        with patch.object(catalog, 'route_minutes', times):
            rows = catalog.recommend([person], 'd', '')['places']
            self.assertEqual([r['id'] for r in rows], ['900012', '900011', '900013'])
            self.assertEqual([r['distance'] for r in rows], [0.2, 0.2, 0.4])
            self.assertEqual([r['minutes'] for r in rows], [20, 40, 4])
            costs[points[1][1]] = None
            rows = catalog.recommend([person], 'd', '')['places']
            self.assertEqual([r['id'] for r in rows], ['900011', '900012', '900013'])
            self.assertIsNone(rows[1]['minutes'])
if __name__ == '__main__':
    unittest.main()
