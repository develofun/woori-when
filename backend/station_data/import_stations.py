"""Build an offline station catalogue from a downloaded public-standard CSV.
Never infer missing coordinates or fill gaps with demonstration data.
"""
from __future__ import annotations
import argparse
import csv
import hashlib
import io
import json
import math
import re
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
HERE = Path(__file__).resolve().parent
FIELDS = {
    'name': ('역사명', '역명'),
    'address': ('역사도로명주소', '도로명주소', '역사주소'),
    'lat': ('역사위도', '역위도', '위도'),
    'lng': ('역사경도', '역경도', '경도'),
    'line': ('노선명',),
    'date': ('데이터기준일자', '기준일자', '기준일'),
    'transfer': ('환승역구분',),
    'opened': ('역사시작일자', '개통일자'),
    'closed': ('역사종료일자', '폐역일자'),
}
def clean(text):
    return ' '.join(unicodedata.normalize('NFKC', text or '').split())
def area_from(address):
    # Reviewed shortened addresses in the 2026-06-30 workbook.
    if address in {'인창동 679-8 일원(구리도매시장)', '인창동 675-1 일원(구리역공원)',
                   '수택동 870-3 일원(장자2사거리)'}:
        return '경기도 구리시'
    if address.startswith('경기도 남양주 다산중앙로 '):
        return '경기도 남양주시'
    words = address.removeprefix('대한민국 ').split()
    if len(words) < 2:
        return None
    if words[0] in {'서울', '서울시', '서울특별시'} and words[1].endswith('구'):
        return f'서울특별시 {words[1]}'
    if words[0] in {'인천', '인천시', '인천광역시'} and words[1].endswith(('구', '군')):
        return f'인천광역시 {words[1]}'
    if words[0] in {'경기', '경기도'} and words[1].endswith(('시', '군')):
        district = f' {words[2]}' if len(words) > 2 and words[2].endswith('구') else ''
        return f'경기도 {words[1]}{district}'
    return None
def parse_date(text):
    text = text.replace('.', '-').replace('/', '-').rstrip('-')
    if re.fullmatch(r'\d{5}', text):
        return date(1899, 12, 30) + timedelta(days=int(text))
    if re.fullmatch(r'\d{8}', text):
        return date(int(text[:4]), int(text[4:6]), int(text[6:]))
    parts = text.split('-')
    if len(parts) == 3 and all(part.isdecimal() for part in parts):
        return date(*map(int, parts))
    raise ValueError(f'알 수 없는 날짜: {text}')
def station_name(text):
    short = re.sub(r'\s*\([^()]+\)\s*$', '', clean(text)).strip()
    return short + '역' if short and not short.endswith('역') else short
@dataclass(frozen=True, order=True)
class Record:
    area: str
    name: str
    line: str
    address: str
    lat: float
    lng: float
    day: date
    transfer: bool
    source_name: str
def from_csv(raw, as_of):
    try:
        document = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        document = raw.decode('cp949')
    reader = csv.DictReader(io.StringIO(document, newline=''))
    available = {clean(key).replace(' ', ''): key for key in reader.fieldnames or []}
    columns = {key: next((available[name] for name in names if name in available), None)
               for key, names in FIELDS.items()}
    if missing := [key for key in ('name', 'address', 'lat', 'lng', 'line', 'date') if not columns[key]]:
        raise ValueError(f'필수 열 누락: {missing}')
    rows, rejected, outside = set(), [], 0
    for line_no, row in enumerate(reader, 2):
        def get(key):
            return clean(row.get(columns[key]))
        address = get('address')
        area = area_from(address)
        if not area:
            if not address or re.match(r'^(대한민국 )?(서울|경기|인천)', address):
                rejected.append([line_no, get('name'), '주소에서 수도권 시군구 확인 불가'])
            else:
                outside += 1
            continue
        try:
            opened, closed = get('opened'), get('closed')
            # Zero/open-ended sentinels occur in export spreadsheets.
            no_date = {'', '-', '0', '00000000', '0000-00-00'}
            if (opened not in no_date and parse_date(opened) > as_of) or (
                closed not in no_date and parse_date(closed) <= as_of
            ):
                continue
            name, route = get('name'), get('line')
            short = station_name(name)
            if not short or not route:
                raise ValueError('역명 또는 노선 누락')
            lat, lng = float(get('lat')), float(get('lng'))
            south, north, west, east = {
                '서울특별시': (37.42, 37.71, 126.75, 127.19),
                '경기도': (36.8, 38.4, 125.9, 128.0),
                '인천광역시': (36.7, 38.2, 124.4, 127.1),
            }[area.split()[0]]
            if not (south <= lat <= north and west <= lng <= east):
                raise ValueError('소재 시·도 위경도 범위 밖')
            day = date.min if get('date') in {'', '1900-01-00'} else parse_date(get('date'))
            if day > as_of:
                raise ValueError('원본 기준일이 스냅숏 날짜 이후')
            rows.add(Record(area, short, route, address, lat, lng, day,
                            get('transfer').upper() in {'Y', '예', '환승역', '도시철도 환승역', '환승'}, name))
        except ValueError as exc:
            rejected.append([line_no, get('name'), str(exc)])
    return rows, rejected, outside
def compare_inventory(rows, raw):
    """Compare against an independently compiled list of active stations by line."""
    try:
        document = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        document = raw.decode('cp949')
    reader = csv.DictReader(io.StringIO(document, newline=''))
    if not {'소재지', '역명', '노선명'}.issubset(reader.fieldnames or []):
        raise ValueError('대조 목록에는 소재지, 역명, 노선명 열이 필요합니다.')
    expected = Counter()
    for row in reader:
        area = area_from(clean(row['소재지']))
        name = station_name(row['역명'])
        line = clean(row['노선명'])
        if not all((area, name, line)):
            raise ValueError(f'대조 목록 {reader.line_num}행의 소재지, 역명 또는 노선명이 유효하지 않습니다.')
        expected[area, name, line] += 1
    if not expected:
        raise ValueError('빈 대조 목록으로는 수록 범위를 확인할 수 없습니다.')
    observed = {(row.area, row.name, row.line) for row in rows}
    expected_keys = set(expected)
    return {
        'expected_key_count': len(expected),
        'missing': sorted(expected_keys - observed),
        'unexpected': sorted(observed - expected_keys),
        # These require explicit review; the three fields cannot identify physical stations uniquely.
        'repeated_expected_keys': sorted(key for key, count in expected.items() if count > 1),
    }
def km(a, b):
    lat1, lat2 = math.radians(a.lat), math.radians(b.lat)
    dlng = math.radians(b.lng - a.lng)
    h = math.sin((lat2-lat1)/2)**2 + math.cos(lat1)*math.cos(lat2)*math.sin(dlng/2)**2
    return 12742.0176 * math.asin(math.sqrt(min(1, h)))
def compatible(a, b):
    separation = km(a, b)
    if separation <= 0.03:
        return True
    return separation <= 0.4 and (a.address == b.address or (
        a.line != b.line and ((a.transfer and b.transfer) or (separation < 0.15 and (a.transfer or b.transfer)))
    ))
def build(rows):
    grouped = defaultdict(list)
    for row in sorted(rows):
        grouped[row.area, row.name].append(row)
    stations, details = {}, {}
    for (area, name), same_name in sorted(grouped.items()):
        clusters = []
        for row in same_name:
            group = next((group for group in clusters if all(compatible(row, other) for other in group)), None)
            if group is None:
                clusters.append([row])
            else:
                group.append(row)
        for cluster in clusters:
            lines = sorted({row.line for row in cluster})
            # Keep the source point nearest the other records, not an invented average.
            chosen = min(cluster, key=lambda r: (sum(km(r, other) for other in cluster), -r.day.toordinal(), r))
            qualifier = f' [{"·".join(lines)}]' if len(clusters) > 1 else ''
            label = f'{area}{qualifier} {name}'
            if label in stations:
                raise ValueError(f'동일 지역과 노선에서 좌표가 충돌합니다. 원본 대조 필요: {label}')
            stations[label] = [chosen.lat, chosen.lng]
            details[label] = {
                'lines': lines,
                'addresses': sorted({r.address for r in cluster}),
                'source_names': sorted({r.source_name for r in cluster}),
                'reference_dates': sorted({r.day.isoformat() for r in cluster if r.day != date.min}),
            }
    return [[label, *coords] for label, coords in sorted(stations.items())], details
def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True, allow_nan=False) + '\n', encoding='utf-8')
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('csv_file', type=Path)
    parser.add_argument('--source', required=True, help='원본 데이터 페이지 주소')
    parser.add_argument('--source-terms', help='확인한 원본의 재배포 조건 또는 이용 조건 페이지')
    parser.add_argument('--as-of', required=True, type=date.fromisoformat, help='스냅숏 날짜 YYYY-MM-DD')
    parser.add_argument('--output', type=Path, default=HERE)
    parser.add_argument('--allow-rejected', action='store_true', help='누락이 있는 부분 자료임을 보고서에 명시')
    parser.add_argument('--inventory', type=Path, help='별도로 확인한 운영기관 역 목록 CSV')
    parser.add_argument('--inventory-source', help='대조 목록을 만든 운영기관 자료 출처')
    args = parser.parse_args()
    if bool(args.inventory) != bool(args.inventory_source):
        parser.error('--inventory와 --inventory-source를 함께 지정하세요.')
    raw = args.csv_file.read_bytes()
    rows, rejected, outside = from_csv(raw, args.as_of)
    stations, details = build(rows)
    if not stations:
        parser.error('확인 가능한 서울·경기 역이 없습니다.')
    inventory = None
    if args.inventory:
        inventory_raw = args.inventory.read_bytes()
        try:
            inventory = compare_inventory(rows, inventory_raw)
        except ValueError as exc:
            parser.error(str(exc))
        inventory.update(source=args.inventory_source, input_sha256=hashlib.sha256(inventory_raw).hexdigest())
    mismatch = inventory is not None and any(inventory[key] for key in (
        'missing', 'unexpected', 'repeated_expected_keys',
    ))
    blocked = mismatch or (bool(rejected) and not args.allow_rejected)
    counts = Counter(' '.join(row[0].split()[:2]) for row in stations)
    args.output.mkdir(parents=True, exist_ok=True)
    write_json(args.output / 'stations-report.json', {
        'source': args.source, 'source_terms': args.source_terms,
        'input_sha256': hashlib.sha256(raw).hexdigest(),
        'as_of': args.as_of.isoformat(), 'coordinate_order': 'latitude, longitude (decimal degrees)',
        'published_station_count': 0 if blocked else len(stations),
        'valid_input_records': len(rows), 'outside_scope_records': outside,
        'area_counts': dict(counts), 'rejected_input_records': rejected,
        'record_details': details, 'inventory_comparison': inventory,
    })
    if mismatch:
        parser.error('대조 목록과 차이가 있습니다. stations-report.json을 확인하세요.')
    if rejected and not args.allow_rejected:
        parser.error('누락된 행이 있습니다. stations-report.json에서 확인 후 원본을 보완하세요.')
    write_json(args.output / 'stations.json', stations)
    write_json(args.output / 'details.json', {label: {'lines': info['lines']} for label, info in details.items()})
if __name__ == '__main__':
    main()
