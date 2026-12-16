"""서울·경기 음식점·카페·공원을 격자 파일(public/data/places/)로 만든다.

- 음식점·카페: 소상공인시장진흥공단 상가(상권)정보 ZIP (https://www.data.go.kr/data/15083033/fileData.do)
- 공원: OpenStreetMap 한국 추출본 (https://download.geofabrik.de/asia/south-korea.html)

실행 (분기마다, 공원용으로 pip install osmium 필요):
  python3 -m tools.data.build_places 상가정보.zip south-korea-latest.osm.pbf --as-of 2026-09-30

격자 파일: {"r": [주소 앞부분], "k": [업종], "p": [[이름, 업종번호, 위도, 경도, 주소번호, 건물번호], ...]}
"""
import argparse
import csv
import io
import json
import math
import re
import shutil
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'public/data/places'
CELL_LAT, CELL_LNG = 0.04, 0.05
BOX = (36.85, 38.35, 126.30, 127.90)
# 모임 장소로 맞지 않는 업종
SKIP = {'구내식당', '일반 유흥 주점', '무도 유흥 주점', '떡/한과'}
SMALL_PARK = re.compile(r'어린이|소공원|쌈지|놀이터|유아|마을마당|완충|경관녹지|^녹지|^공원$|^근린공원$')


def cell(lat, lng):
    return f'{math.floor(lat / CELL_LAT + 1e-9)}_{math.floor(lng / CELL_LNG + 1e-9)}'


def zip_name(info):
    if info.flag_bits & 0x800:
        return info.filename
    raw = info.filename.encode('cp437')
    for encoding in ('utf-8', 'cp949'):
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    return info.filename


def stores(path):
    """(시도, 읍면동까지의 주소, 업종, 이름, 위도, 경도, 도로 주소, 건물번호)"""
    with zipfile.ZipFile(path) as archive:
        for info in archive.infolist():
            name = zip_name(info)
            if not name.endswith('.csv') or not re.search(r'_(서울|경기|인천)_', name):
                continue
            with archive.open(info) as raw:
                for row in csv.DictReader(io.TextIOWrapper(raw, encoding='utf-8-sig')):
                    if row['상권업종대분류명'] != '음식':
                        continue
                    lat, lng = float(row['위도']), float(row['경도'])
                    if not (BOX[0] < lat < BOX[1] and BOX[2] < lng < BOX[3]):
                        continue
                    title, branch = row['상호명'].strip(), row['지점명'].strip()
                    if branch and branch not in title:
                        title += ' ' + branch
                    number = row['건물본번지'] + ('-' + row['건물부번지'] if row['건물부번지'] not in ('', '0') else '')
                    area = f"{row['시도명']} {row['시군구명']} {row['행정동명']}"
                    yield row['시도명'], area, row['상권업종소분류명'], title, lat, lng, row['도로명'], number


def parks(path):
    import osmium
    reader = osmium.FileProcessor(path).with_locations().with_filter(osmium.filter.KeyFilter('leisure'))
    for item in reader:
        name = item.tags.get('name')
        if item.tags.get('leisure') != 'park' or not name or SMALL_PARK.search(name):
            continue
        if item.is_node():
            points = [(item.location.lat, item.location.lon)]
        elif item.is_way():
            points = [(n.location.lat, n.location.lon) for n in item.nodes if n.location.valid()]
        else:
            continue
        if points:
            yield name, sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points)


def short(address):
    return address.replace('서울특별시', '서울').replace('경기도', '경기')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('stores')
    parser.add_argument('osm')
    parser.add_argument('--as-of', required=True)
    args = parser.parse_args()
    cells = defaultdict(list)
    near = defaultdict(list)
    seen, counts = set(), Counter()
    for province, area, detail, name, lat, lng, road, number in stores(args.stores):
        near[cell(lat, lng)].append((lat, lng, area))
        if province == '인천광역시' or detail in SKIP or not name:
            continue
        key = (name, road, number)
        if key in seen:
            continue
        seen.add(key)
        counts['카페' if detail == '카페' else '음식점'] += 1
        cells[cell(lat, lng)].append((name, detail, lat, lng, short(road), number))
    for name, lat, lng in parks(args.osm):
        row, col = map(int, cell(lat, lng).split('_'))
        around = [s for dy in (-1, 0, 1) for dx in (-1, 0, 1) for s in near.get(f'{row + dy}_{col + dx}', ())]
        if not around:
            continue
        # 공원 주소는 가장 가까운 상가의 행정동으로 적는다 (인천·다른 시도 공원도 이때 걸러진다).
        area = min(around, key=lambda s: ((s[0] - lat) * 111) ** 2 + ((s[1] - lng) * 88) ** 2)[2]
        key = (name, area)
        if area.startswith('인천') or key in seen:
            continue
        seen.add(key)
        counts['공원'] += 1
        cells[cell(lat, lng)].append((name, '공원', lat, lng, short(area) + ' 부근', ''))
    if min(counts[k] for k in ('음식점', '카페', '공원')) < 1000:
        raise SystemExit(f'자료가 비정상적으로 적어 교체하지 않음: {counts}')
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir(parents=True)
    for key, rows in cells.items():
        rows.sort()
        roads = sorted({r[4] for r in rows})
        kinds = sorted({r[1] for r in rows})
        road_at, kind_at = ({v: i for i, v in enumerate(values)} for values in (roads, kinds))
        packed = [[r[0], kind_at[r[1]], round(r[2], 5), round(r[3], 5), road_at[r[4]], r[5]] for r in rows]
        (OUT / f'{key}.json').write_text(
            json.dumps({'r': roads, 'k': kinds, 'p': packed}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    details = sorted({r[1] for rows in cells.values() for r in rows})
    (OUT / 'index.json').write_text(json.dumps({
        'asOf': args.as_of, 'counts': counts, 'details': details, 'cells': sorted(cells)}, ensure_ascii=False), encoding='utf-8')
    print(dict(counts), len(cells), '개 격자')


if __name__ == '__main__':
    main()
