import csv
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from . import import_areas as importer
# Synthetic boundaries/IDs exercise the algorithm, not published geography.
SEOUL = '서울특별시 중구 테스트동'
GYEONGGI = '경기도 성남시 분당구 테스트동'
INCHEON = '인천광역시 옹진군 테스트면'
EXPECTED = {'1111051100': SEOUL, '4113551100': GYEONGGI, '2872051100': INCHEON}
FIXTURE_TOPS = {'서울특별시 중구', '경기도 성남시'}
def box(x, y, d=0.01):
    return [[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]
def feature(code, name, rings):
    return {'type': 'Feature', 'properties': {'adm_nm': name, 'adm_cd2': code},
            'geometry': {'type': 'Polygon', 'coordinates': rings}}
def sample():
    return {'type': 'FeatureCollection', 'features': [
        feature('1111051100', SEOUL, [box(126.98, 37.56)]),
        feature('4113551100', GYEONGGI.replace('성남시 분당구', '성남시분당구'), [box(127.10, 37.36)]),
        feature('2872051100', INCHEON, [box(124.65, 37.94)]),
    ]}
def inventory(rows):
    out = io.StringIO(newline='')
    csv.writer(out).writerows([('행정기관코드', '전체명'), *rows])
    return out.getvalue().encode('utf-8-sig')
class AreaImportTests(unittest.TestCase):
    def setUp(self):
        patcher = patch.object(importer, 'EXPECTED', FIXTURE_TOPS)
        patcher.start()
        self.addCleanup(patcher.stop)
    def test_two_regions_with_same_leaf_are_preserved_and_islands_pass(self):
        rows, report = importer.convert(sample(), EXPECTED)
        self.assertTrue(report['passed'], report)
        self.assertEqual(report['matched_areas_by_code'], EXPECTED)
        points = {name: (lat, lng) for name, lat, lng in rows}
        self.assertEqual(points[SEOUL], (37.565, 126.985))
        self.assertEqual(points[GYEONGGI], (37.365, 127.105))
        self.assertEqual(points[INCHEON], (37.945, 124.655))
        self.assertEqual(points['경기도 성남시 분당구'], points[GYEONGGI])
    def test_concave_polygon_gets_a_valid_interior_fallback(self):
        outer = [[126.98, 37.55], [127.01, 37.55], [127.01, 37.56], [126.99, 37.56],
                 [126.99, 37.58], [126.98, 37.58], [126.98, 37.55]]
        self.assertEqual(importer.ring_relation(importer.ring_stats(outer)[1], outer), 0)
        lng, lat, _ = importer.representative(feature('1111051100', SEOUL, [outer])['geometry'], '서울특별시')
        self.assertEqual(importer.ring_relation((lng, lat), outer), 1)
    def test_hole_is_excluded_after_rounding(self):
        outer, hole = box(126.98, 37.55, 0.02), box(126.988, 37.558, 0.004)
        lng, lat, _ = importer.representative(feature('1111051100', SEOUL, [outer, hole])['geometry'], '서울특별시')
        self.assertEqual(importer.ring_relation((lng, lat), outer), 1)
        self.assertEqual(importer.ring_relation((lng, lat), hole), 0)
    def test_code_gaps_duplicate_and_wrong_district_are_reported(self):
        doc = sample()
        doc['features'].append(doc['features'][0])
        doc['features'][1]['properties']['adm_nm'] = '경기도 성남시 수정구 테스트동'
        doc['features'].pop(2)
        doc['features'].append(feature('2872051200', INCHEON, [box(124.65, 37.94)]))
        _, report = importer.convert(doc, EXPECTED)
        self.assertFalse(report['passed'])
        self.assertEqual(report['missing_codes'], {'4113551100': GYEONGGI, '2872051100': INCHEON})
        # Neither the wrong Gyeonggi district nor the unknown Incheon code is a validated match.
        self.assertEqual(report['missing_provinces'], ['경기도', '인천광역시'])
        self.assertIn('관할', report['rejected'][0][-1])
        self.assertIn('중복', report['rejected'][1][-1])
        self.assertIn('공식 목록에 없는', report['rejected'][2][-1])
    def test_missing_reversed_and_mislabelled_coordinates_are_rejected(self):
        cases = [None, [box(37.55, 126.98)], [box(124.65, 37.94)], [[[126.98, None]] * 4]]
        for rings in cases:
            with self.subTest(rings=rings):
                doc = sample()
                doc['features'][0]['geometry']['coordinates'] = rings
                _, report = importer.convert(doc, EXPECTED)
                self.assertFalse(report['passed'])
                self.assertIn('1111051100', report['missing_codes'])
                self.assertEqual(len(report['rejected']), 1)
    def test_inventory_rejects_duplicate_wrong_province_and_wrong_code_system(self):
        for rows, message in [
            ([('1111051100', SEOUL)] * 2, '중복'),
            ([('1111051100', GYEONGGI)], '시·도 불일치'),
            ([('1101051', SEOUL)], '10자리'),
            ([('1111000000', SEOUL)], '읍·면·동 단위'),
            ([('1111051100', SEOUL), ('1111051200', '서울특별시 강남구 다른동')], '일대일'),
        ]:
            with self.subTest(rows=rows), self.assertRaisesRegex(ValueError, message):
                importer.read_inventory(inventory(rows))
    def test_cli_does_not_replace_old_list_or_report_on_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            geo = root / 'synthetic.geojson'
            doc = sample()
            doc['features'].pop()
            geo.write_text(json.dumps(doc), encoding='utf-8')
            table = root / 'inventory.csv'
            table.write_bytes(inventory(EXPECTED.items()))
            catalogue, old_report = root / 'areas.json', root / 'areas-report.json'
            catalogue.write_bytes(b'[]')
            old_report.write_bytes(b'{}')
            args = ['import_areas', str(geo), '--source', 'synthetic fixture', '--source-terms', 'test',
                    '--inventory', str(table), '--inventory-source', 'synthetic independent inventory',
                    '--as-of', '2026-10-01', '--output', str(root)]
            with patch('sys.argv', args), patch('sys.stderr', new_callable=io.StringIO):
                with self.assertRaises(SystemExit) as exit_reason:
                    importer.main()
            self.assertEqual(exit_reason.exception.code, 2)
            self.assertEqual(catalogue.read_bytes(), b'[]')
            self.assertEqual(old_report.read_bytes(), b'{}')
            failed = json.loads((root / 'areas-validation-failed.json').read_text(encoding='utf-8'))
            self.assertEqual(failed['missing_codes'], {'2872051100': INCHEON})
            geo.write_text(json.dumps(sample()), encoding='utf-8')
            with patch('sys.argv', args):
                importer.main()
            report = json.loads(old_report.read_text(encoding='utf-8'))
            rows = json.loads(catalogue.read_text(encoding='utf-8'))
            self.assertIs(report['passed'], True)
            self.assertEqual(report['matched_areas_by_code'], EXPECTED)
            self.assertEqual(report['row_count'], len(rows))
            self.assertEqual([row for row in rows if row[0] == INCHEON], [[INCHEON, 37.945, 124.655]])
if __name__ == '__main__':
    unittest.main()
