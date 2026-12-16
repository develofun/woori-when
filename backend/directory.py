"""Shared coordinate resolver for both participant fields; no database migration."""
import json
import re
import unicodedata
from collections import defaultdict
from pathlib import Path


def normalize(text):
    return re.sub(r'\s+', '', unicodedata.normalize('NFKC', text).casefold())


def read_rows(path):
    return json.loads((Path(__file__).parent / path).read_text(encoding='utf-8'))


def build_directory(legacy_stations, legacy_areas):
    areas = read_rows('area_data/areas.json')
    stations = read_rows('station_data/stations.json')
    metadata_path = Path(__file__).parent / 'station_data/details.json'
    metadata = json.loads(metadata_path.read_text(encoding='utf-8')) if metadata_path.exists() else {}
    records = {}
    for label, lat, lng in areas + stations:
        if label in records or not (36.8 <= lat <= 38.5 and 124.4 <= lng <= 128.1):
            raise ValueError(f'중복 위치 또는 수도권 범위 밖 좌표: {label}')
        records[label] = (lat, lng)
    for label, coords in legacy_areas.items():
        records.setdefault('서울특별시 ' + label, coords)
    station_labels = {label for label, *_ in stations}
    seoul_names = {label.rsplit(' ', 1)[-1] for label in station_labels if label.startswith('서울')}
    for label, coords in legacy_stations.items():
        if label not in seoul_names:
            records[label] = coords
            station_labels.add(label)
    aliases = defaultdict(set)
    options = []
    for label, coords in sorted(records.items()):
        parts = label.split()
        leaf = parts[-1]
        kind = ('역' if label in station_labels else '마을' if leaf.endswith('마을')
                else next((s for s in ('시', '군', '구', '읍', '면', '리') if leaf.endswith(s)), '동'))
        info = metadata.get(label, {})
        keys = {' '.join(parts[i:]) for i in range(len(parts))}
        if kind == '역':
            keys.add(leaf.removesuffix('역'))
            keys.update(info.get('aliases', []))
        keys.add(label.replace('서울특별시 ', '서울 ').replace('경기도 ', '경기 ').replace('인천광역시 ', '인천 '))
        for key in keys:
            if key:
                aliases[normalize(key)].add(label)
        options.append({'full': label, 'area': ' '.join(parts[:-1]), 'name': leaf, 'kind': kind,
                        'aliases': sorted(keys), 'located': True, 'lines': info.get('lines', [])})
    index = {key: records[next(iter(labels))] for key, labels in aliases.items() if len(labels) == 1}
    # Preserve qualified selections even if another record happens to have that alias.
    index.update({normalize(label): point for label, point in records.items()})
    # Unqualified persisted sample values predate the extended catalogue.
    for label, coords in legacy_areas.items():
        index[normalize(label)] = coords
    for label, coords in legacy_stations.items():
        index[normalize(label)] = coords
        index[normalize(label.removesuffix('역'))] = coords
    return records, index, options
