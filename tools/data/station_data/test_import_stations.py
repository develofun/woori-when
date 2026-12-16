import csv
import io
import unittest
from datetime import date
from .import_stations import build, compare_inventory, from_csv
# Synthetic input checks conversion behavior only; these rows are not published.
AS_OF = date(2026, 6, 1)
HEADER = ['역사명', '역사도로명주소', '역사위도', '역사경도', '노선명', '데이터기준일자', '환승역구분', '역사시작일자']
def source(*rows, encoding='utf-8-sig'):
    text = io.StringIO(newline='')
    csv.writer(text).writerows([HEADER, *rows])
    return text.getvalue().encode(encoding)
def station(name, address, lat, lng, line='가선', transfer='N', opened=''):
    return [name, address, lat, lng, line, '2026-05-01', transfer, opened]
class StationImportTests(unittest.TestCase):
    def test_same_name_separate_places_are_not_merged(self):
        rows, rejected, _ = from_csv(source(
            station('테스트', '서울특별시 마포구 예시길 1', 37.55, 126.92),
            station('테스트역', '경기도 성남시 분당구 예시길 2', 37.40, 127.11),
            station('테스트', '서울특별시 마포구 예시길 3', 37.57, 126.91, line='나선'),
            encoding='cp949',
        ), AS_OF)
        places, _ = build(rows)
        self.assertEqual(rejected, [])
        self.assertEqual([row[0] for row in places], [
            '경기도 성남시 분당구 테스트역', '서울특별시 마포구 [가선] 테스트역', '서울특별시 마포구 [나선] 테스트역',
        ])
    def test_transfer_selects_a_source_coordinate_and_retains_lines(self):
        rows, rejected, _ = from_csv(source(
            station('시험', '서울특별시 마포구 예시길 1', 37.5500, 126.92, transfer='Y'),
            station('시험(별칭)', '서울특별시 마포구 예시길 2', 37.5505, 126.92, line='나선', transfer='Y'),
        ), AS_OF)
        places, details = build(rows)
        self.assertEqual(rejected, [])
        self.assertEqual(len(places), 1)
        self.assertIn(places[0][1:], [[37.5500, 126.92], [37.5505, 126.92]])
        self.assertEqual(details[places[0][0]]['lines'], ['가선', '나선'])
        self.assertEqual(details[places[0][0]]['reference_dates'], ['2026-05-01'])
    def test_missing_or_invalid_coordinates_are_not_guessed(self):
        rows, rejected, outside = from_csv(source(
            station('누락', '경기도 양평군 예시길 1', '', 127.6),
            station('반전', '서울특별시 마포구 예시길 1', 126.9, 37.5),
            station('예정', '서울특별시 마포구 예시길 2', 37.55, 126.92, opened='2026-07-01'),
            station('외부', '부산광역시 부산진구 예시길 1', 35.15, 129.06),
            station('주소 없음', '', 37.55, 126.92),
        ), AS_OF)
        self.assertEqual(rows, set())
        self.assertEqual([row[1] for row in rejected], ['누락', '반전', '주소 없음'])
        self.assertEqual(outside, 1)
    def test_compare_inventory_keeps_same_name_separate_by_area_and_line(self):
        rows, _, _ = from_csv(source(
            station('시험', '서울특별시 마포구 예시길 1', 37.55, 126.92),
            station('시험', '경기도 성남시 분당구 예시길 2', 37.40, 127.11),
        ), AS_OF)
        comparison = compare_inventory(rows, (
            '소재지,역명,노선명\n'
            '서울 마포구,시험역,가선\n'
            '서울 마포구,시험역,가선\n'
            '경기 성남시 분당구,시험역,나선\n'
        ).encode('utf-8-sig'))
        self.assertEqual(comparison['expected_key_count'], 2)
        self.assertEqual(comparison['missing'], [('경기도 성남시 분당구', '시험역', '나선')])
        self.assertEqual(comparison['unexpected'], [('경기도 성남시 분당구', '시험역', '가선')])
        self.assertEqual(comparison['repeated_expected_keys'], [('서울특별시 마포구', '시험역', '가선')])

    def test_compare_inventory_rejects_empty_reference(self):
        with self.assertRaisesRegex(ValueError, '빈 대조 목록'):
            compare_inventory([], '소재지,역명,노선명\n'.encode())
