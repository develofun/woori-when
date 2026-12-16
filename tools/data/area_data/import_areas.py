"""Validate an administrative-dong GeoJSON against an independent code inventory."""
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
from datetime import date
from pathlib import Path
from tempfile import NamedTemporaryFile
HERE = Path(__file__).resolve().parent
SEOUL = ('종로구 중구 용산구 성동구 광진구 동대문구 중랑구 성북구 강북구 도봉구 노원구 은평구 서대문구 '
         '마포구 양천구 강서구 구로구 금천구 영등포구 동작구 관악구 서초구 강남구 송파구 강동구').split()
GYEONGGI = ('수원시 성남시 의정부시 안양시 부천시 광명시 평택시 동두천시 안산시 고양시 과천시 구리시 남양주시 '
            '오산시 시흥시 군포시 의왕시 하남시 용인시 파주시 이천시 안성시 김포시 화성시 광주시 양주시 '
            '포천시 여주시 연천군 가평군 양평군').split()
EXPECTED = {f'서울특별시 {n}' for n in SEOUL} | {f'경기도 {n}' for n in GYEONGGI}
PROVINCES = {'11': '서울특별시', '28': '인천광역시', '41': '경기도'}
# Coarse sanity bounds only (min longitude, min latitude, max longitude, max latitude).
# West Sea islands, including Ongjin, must not use Gyeonggi's longitude floor.
BOUNDS = {'서울특별시': (126.7, 37.35, 127.3, 37.75),
          '인천광역시': (124.0, 36.7, 127.1, 38.2),
          '경기도': (125.5, 36.8, 128.0, 38.4)}
NAME_KEYS = ('adm_nm', 'ADM_NM', 'name', 'NAME', '행정동명')
# KOSTAT SGIS's adm_cd does not share the same code system.
CODE_KEYS = ('adm_cd2', 'ADM_CD2', '행정기관코드')
def clean(text):
    return ' '.join(unicodedata.normalize('NFKC', str(text or '')).split())
def split_name(raw):
    """Split a full name, keeping the inventory's same-date district name."""
    words = clean(raw).split()
    if len(words) < 3 or words[0] not in BOUNDS:
        return None
    province, *middle, leaf = words
    if not leaf.endswith(('동', '읍', '면')):
        return None
    if province == '경기도':
        if len(middle) == 1 and (match := re.fullmatch(r'(.+?[시군])(.+구)', middle[0])):
            middle = [match[1], match[2]]
        if len(middle) not in (1, 2) or not middle[0].endswith(('시', '군')):
            return None
        if len(middle) == 2 and not middle[1].endswith('구'):
            return None
    elif len(middle) != 1 or not middle[0].endswith(('구', '군')):
        return None
    return f'{province} {middle[0]}', ' '.join(middle[1:]), leaf
def named_area(raw, code):
    parts = split_name(raw)
    if not parts:
        raise ValueError('시·군·구와 행정동·읍·면을 포함한 전체명 필요')
    if not re.fullmatch(r'[0-9]{10}', code) or not code.endswith('00') or code.endswith('00000'):
        raise ValueError('읍·면·동 단위 10자리 행정기관코드 필요')
    if parts[0].split()[0] != PROVINCES.get(code[:2]):
        raise ValueError('행정기관코드와 전체명의 시·도 불일치')
    return parts
def label_for(parts):
    return ' '.join(word for word in parts if word)
def name_key(label):
    return ''.join(label.split()).casefold()
def read_inventory(raw):
    try:
        text = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        text = raw.decode('cp949')
    reader = csv.DictReader(io.StringIO(text, newline=''))
    columns = reader.fieldnames or []
    if columns.count('행정기관코드') != 1 or columns.count('전체명') != 1:
        raise ValueError('대조 CSV에 행정기관코드, 전체명 열이 필요합니다.')
    expected, seen, parent_by_prefix, prefix_by_parent = {}, set(), {}, {}
    for row in reader:
        code, name = clean(row['행정기관코드']), clean(row['전체명'])
        try:
            parts = named_area(name, code)
            label = label_for(parts)
            key = name_key(label)
            if code in expected or key in seen:
                raise ValueError('행정기관코드 또는 전체명 중복')
            parent, prefix = label_for(parts[:2]), code[:5]
            if parent_by_prefix.get(prefix, parent) != parent or prefix_by_parent.get(parent, prefix) != prefix:
                raise ValueError('시·군·구 관할명과 행정기관코드 앞 5자리가 일대일로 대응하지 않습니다.')
        except ValueError as error:
            raise ValueError(f'대조 CSV {reader.line_num}행: {error}') from error
        expected[code] = label
        seen.add(key)
        parent_by_prefix[prefix] = parent
        prefix_by_parent[parent] = prefix
    if not expected:
        raise ValueError('공식 대조 목록이 비어 있습니다.')
    return expected
def edges(ring):
    return zip(ring, ring[1:])
def ring_stats(ring):
    # Translate to a local origin to prevent cancellation on tiny islands.
    x0, y0 = ring[0]
    a = cx = cy = 0.0
    for (x1, y1), (x2, y2) in edges([(x-x0, y-y0) for x, y in ring]):
        cross = x1 * y2 - x2 * y1
        a += cross
        cx += (x1 + x2) * cross
        cy += (y1 + y2) * cross
    return (abs(a) / 2, (x0 + cx / (3*a), y0 + cy / (3*a))) if a else (0.0, None)
def ring_relation(point, ring):
    """Return 1 inside, 0 outside, -1 on a boundary."""
    x, y = point
    hit = False
    for (x1, y1), (x2, y2) in edges(ring):
        if min(x1, x2) <= x <= max(x1, x2) and min(y1, y2) <= y <= max(y1, y2):
            if math.isclose((x-x1)*(y2-y1), (y-y1)*(x2-x1), abs_tol=1e-17, rel_tol=0):
                return -1
        if (y1 > y) != (y2 > y) and x < x1 + (y-y1)*(x2-x1)/(y2-y1):
            hit = not hit
    return int(hit)
def interior(poly, centre):
    def rounded_inside(point):
        p = tuple(round(v, 6) for v in point)
        return p if ring_relation(p, poly[0]) == 1 and all(ring_relation(p, hole) == 0 for hole in poly[1:]) else None
    if point := rounded_inside(centre):
        return point
    levels = sorted({y for ring in poly for _, y in ring})
    # Midpoints between vertex levels avoid intersections exactly on a vertex.
    bands = sorted(zip(levels, levels[1:]), key=lambda pair: pair[1]-pair[0], reverse=True)
    for low, high in bands:
        y = (low + high) / 2
        crossings = sorted(x1 + (y-y1)*(x2-x1)/(y2-y1) for ring in poly
                           for (x1, y1), (x2, y2) in edges(ring) if (y1 > y) != (y2 > y))
        spans = sorted(zip(crossings[::2], crossings[1::2]), key=lambda pair: pair[1]-pair[0], reverse=True)
        for left, right in spans:
            if right > left and (point := rounded_inside(((left + right) / 2, y))):
                return point
    return None
def representative(geometry, province):
    """Return checked (lon, lat, weight) from the source polygons, never a guess."""
    if not isinstance(geometry, dict) or geometry.get('type') not in ('Polygon', 'MultiPolygon'):
        raise ValueError('Polygon 또는 MultiPolygon 경계 필요')
    coords = geometry.get('coordinates')
    polygons = [coords] if geometry['type'] == 'Polygon' else coords
    min_x, min_y, max_x, max_y = BOUNDS[province]
    candidates = []
    if not isinstance(polygons, list) or not polygons:
        raise ValueError('경계 좌표 결측')
    for polygon in polygons:
        if not isinstance(polygon, list) or not polygon:
            raise ValueError('폴리곤 좌표 결측')
        rings = []
        for ring in polygon:
            if not isinstance(ring, list) or len(ring) < 4:
                raise ValueError('닫힌 경계 링 필요')
            points = []
            for pair in ring:
                if not isinstance(pair, list) or len(pair) < 2 or any(type(v) not in (int, float) for v in pair[:2]):
                    raise ValueError('숫자 위경도 결측')
                x, y = pair[:2]
                if not (min_x <= x <= max_x and min_y <= y <= max_y):
                    raise ValueError('시·도 위경도 범위 밖: 좌표 순서와 좌표계 확인')
                points.append((x, y))
            if points[0] != points[-1]:
                raise ValueError('열린 경계 링')
            rings.append(points)
        stats = [ring_stats(ring) for ring in rings]
        area = stats[0][0] - sum(weight for weight, _ in stats[1:])
        if area <= 0 or any(centroid is None for _, centroid in stats):
            raise ValueError('면적이 유효하지 않은 경계')
        cx, cy = (sum(sign * weight * centroid[axis] for sign, (weight, centroid) in
                      zip([1] + [-1] * (len(stats)-1), stats)) / area for axis in range(2))
        candidates.append((area, (cx, cy), rings))
    for _, centre, rings in sorted(candidates, key=lambda candidate: -candidate[0]):
        if point := interior(rings, centre):
            return point[0], point[1], sum(candidate[0] for candidate in candidates)
    raise ValueError('반올림 후에도 경계 내부에 있는 대표점 산출 불가')
def convert(document, expected):
    """Return candidate rows and a report; only the caller can publish passing rows."""
    if not isinstance(document, dict) or document.get('type') != 'FeatureCollection' or not isinstance(document.get('features'), list):
        raise ValueError('GeoJSON FeatureCollection 필요')
    rows, rejected, weights = {}, [], defaultdict(list)
    selected, seen_codes, seen_labels = {}, set(), set()
    for no, feature in enumerate(document['features']):
        if not isinstance(feature, dict) or not isinstance(feature.get('properties'), dict):
            rejected.append([no, '', '', '경계 피처 속성 결측'])
            continue
        props = feature['properties']
        name = next((clean(props[key]) for key in NAME_KEYS if props.get(key)), '')
        code = next((clean(props[key]) for key in CODE_KEYS if props.get(key)), '')
        if (not name or name.split()[0] not in BOUNDS) and code[:2] not in PROVINCES:
            continue
        try:
            parts = named_area(name, code)
            label = label_for(parts)
            key = name_key(label)
            duplicate = code in seen_codes or key in seen_labels
            seen_codes.add(code)
            seen_labels.add(key)
            if duplicate:
                raise ValueError('경계 자료 행정기관코드 또는 전체명 중복')
            if code not in expected:
                raise ValueError('공식 목록에 없는 행정기관코드')
            if expected[code] != label:
                raise ValueError(f'공식 목록의 관할 또는 행정동명과 불일치: {expected[code]}')
            top, district, _ = parts
            lng, lat, area = representative(feature.get('geometry'), top.split()[0])
        except ValueError as error:
            rejected.append([no, code, name, str(error)])
            continue
        selected[code] = label
        rows[label] = [lat, lng]
        weights[top].append((lat, lng, area))
        if district:
            weights[f'{top} {district}'].append((lat, lng, area))
    for name, items in weights.items():
        total = sum(area for _, _, area in items)
        rows[name] = [round(sum(item[axis] * item[2] for item in items) / total, 6) for axis in (0, 1)]
    counts = Counter(label.split()[0] for label in selected.values())
    report = {
        'row_count': len(rows), 'matched_code_count': len(selected),
        'inventory_code_count': len(expected), 'matched_dong_counts': dict(counts),
        'missing_provinces': sorted(set(PROVINCES.values()) - set(counts)),
        'missing_districts': sorted(EXPECTED - set(weights)),
        'missing_codes': {code: expected[code] for code in sorted(expected.keys() - selected.keys())},
        'rejected': rejected,
        'matched_areas_by_code': dict(sorted(selected.items())),
    }
    report['passed'] = not any(report[key] for key in ('missing_provinces', 'missing_districts', 'missing_codes', 'rejected'))
    return [[name, *point] for name, point in sorted(rows.items())], report
def write_json(path, data, indent):
    content = json.dumps(data, ensure_ascii=False, allow_nan=False, indent=indent) + '\n'
    with NamedTemporaryFile(mode='w', dir=path.parent, encoding='utf-8', delete=False) as out:
        tmp = Path(out.name)
        out.write(content)
    try:
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('geojson', type=Path)
    parser.add_argument('--source', required=True, help='WGS84 경계 원본 URL')
    parser.add_argument('--source-terms', required=True, help='확인한 경계 및 코드 자료 재배포 조건 URL')
    parser.add_argument('--inventory', required=True, type=Path, help='독립적으로 확보한 공식 행정기관코드 CSV')
    parser.add_argument('--inventory-source', required=True, help='공식 행정기관코드 원본 URL')
    parser.add_argument('--as-of', required=True, type=date.fromisoformat, help='경계 및 코드 공통 기준일 YYYY-MM-DD')
    parser.add_argument('--output', type=Path, default=HERE)
    args = parser.parse_args()
    raw, inventory_raw = args.geojson.read_bytes(), args.inventory.read_bytes()
    try:
        rows, report = convert(json.loads(raw.decode('utf-8-sig')), read_inventory(inventory_raw))
    except ValueError as error:
        parser.error(str(error))
    report.update(source=args.source, source_terms=args.source_terms, input_sha256=hashlib.sha256(raw).hexdigest(),
                  inventory_source=args.inventory_source, inventory_sha256=hashlib.sha256(inventory_raw).hexdigest(),
                  as_of=args.as_of.isoformat(), coordinate_order='latitude, longitude (WGS84)',
                  method='interior-checked polygon point (centroid or scan line); district = area-weighted mean')
    args.output.mkdir(parents=True, exist_ok=True)
    if not report['passed']:
        write_json(args.output / 'areas-validation-failed.json', report, indent=2)
        parser.error('검증 실패. areas-validation-failed.json을 확인하세요. 기존 목록은 유지합니다.')
    write_json(args.output / 'areas.json', rows, indent=0)
    write_json(args.output / 'areas-report.json', report, indent=2)
if __name__ == '__main__':
    main()
