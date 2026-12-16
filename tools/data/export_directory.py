"""위치 검색 목록을 앱이 읽는 public/data/directory.json으로 내보낸다.

실행: python3 -m tools.data.export_directory
"""
import json
from pathlib import Path
from .directory import build_directory
from .locations import NEIGHBORHOODS, STATIONS

OUT = Path(__file__).resolve().parents[2] / 'public/data/directory.json'


def build():
    _, index, options = build_directory(STATIONS, NEIGHBORHOODS)
    return {'locations': options, 'index': index}


if __name__ == '__main__':
    data = build()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(len(data['locations']), '개 위치,', OUT.stat().st_size // 1024, 'KB')
