"""Kakao Local API venue search for Seoul/Gyeonggi food, cafe and park candidates.
The REST key is read from the server environment on every call. There is no
built-in sample list: a missing key or a provider failure is reported back to
the caller instead of being replaced with invented venues.
"""
from __future__ import annotations
import json
import os
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
CATEGORY_URL = 'https://dapi.kakao.com/v2/local/search/category.json'
KEYWORD_URL = 'https://dapi.kakao.com/v2/local/search/keyword.json'
KEY_ENV = 'KAKAO_REST_API_KEY'
PAGE_SIZE = 15
MAX_RADIUS_M = 20000
DEFAULT_TIMEOUT = 5.0
PARK_TERM = '공원'
CATEGORY_GROUPS = (('FD6', '음식점'), ('CE7', '카페'))
GROUP_KINDS = dict(CATEGORY_GROUPS)
# Loose sanity ranges: they only filter obvious mislabelled coordinates.
PROVINCES = {'서울': (37.42, 37.71, 126.75, 127.19), '경기': (36.80, 38.40, 125.90, 128.00)}
KINDS = ('음식점', '카페', PARK_TERM)
class ProviderError(Exception):
    """The provider could not be reached or returned an unusable payload."""
def clean(value):
    if not isinstance(value, str):
        return ''
    return ' '.join(unicodedata.normalize('NFKC', value).split())
def api_key():
    return clean(os.environ.get(KEY_ENV))
def _call(url, params, key, timeout=DEFAULT_TIMEOUT):
    """Returns the `documents` list; raises ProviderError for anything unusable."""
    query = urllib.parse.urlencode(params)
    request = urllib.request.Request(f'{url}?{query}',
                                     headers={'Authorization': f'KakaoAK {key}'})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            payload = json.loads(response.read().decode('utf-8'))
    except urllib.error.HTTPError as error:
        raise ProviderError(f'HTTP {error.code}') from None
    except (urllib.error.URLError, OSError, ValueError, UnicodeDecodeError) as error:
        raise ProviderError(type(error).__name__) from None
    documents = payload.get('documents') if isinstance(payload, dict) else None
    if not isinstance(documents, list):
        raise ProviderError('documents 목록이 없는 응답')
    return documents
def province_of(address):
    first = address.split()[0] if address else ''
    return {'서울': '서울', '서울특별시': '서울', '경기': '경기', '경기도': '경기'}.get(first)
def inside(province, lat, lng):
    south, north, west, east = PROVINCES[province]
    return south <= lat <= north and west <= lng <= east
def venue(document):
    """Normalise one provider document, or None when it is unusable.
    The provider's own category fields decide the kind: FD6 is 음식점, CE7 is
    카페, and parks must have a park category (not just 공원 in the name).
    """
    if not isinstance(document, dict):
        return None
    try:
        lat, lng = float(document.get('y')), float(document.get('x'))
    except (TypeError, ValueError):
        return None
    place_id, name = clean(document.get('id')), clean(document.get('place_name'))
    address = clean(document.get('road_address_name')) or clean(document.get('address_name'))
    province = province_of(address)
    if not place_id or not name or province is None or not inside(province, lat, lng):
        return None
    detail = clean(document.get('category_name'))
    kind = GROUP_KINDS.get(clean(document.get('category_group_code')))
    if kind is None and detail.split('>')[-1].strip().endswith(PARK_TERM):
        kind = PARK_TERM
    if kind not in KINDS:
        return None
    url = clean(document.get('place_url'))
    if not place_id.isascii() or not place_id.isdecimal() or url not in {
        f'{scheme}://place.map.kakao.com/{place_id}' for scheme in ('http', 'https')
    }:
        return None
    return {
        'id': place_id,
        'name': name,
        'category': kind,
        'category_detail': detail,
        'address': address,
        'lat': lat,
        'lng': lng,
        'url': f'https://place.map.kakao.com/{place_id}',
    }
def spatial(center, radius):
    if not center:
        return {}
    lat, lng = center
    return {'x': f'{lng:.6f}', 'y': f'{lat:.6f}',
            'radius': int(min(MAX_RADIUS_M, max(1, radius or 0)))}
def requests_for(center, radius, query):
    """Browse near the group; explicit area searches may extend beyond the group's radius."""
    query = clean(query)
    rect = {'rect': '125.90,36.80,128.00,38.40'}
    where = spatial(center, radius) if center else rect
    aliases = {'식당': 'FD6', '음식점': 'FD6', '카페': 'CE7'}
    if query and query not in {*aliases, PARK_TERM}:
        words = query.split()
        code = next((aliases[w] for w in words if w in aliases), None)
        if code or PARK_TERM in words:
            params = {'query': query, 'size': PAGE_SIZE, **rect}
            if code:
                params['category_group_code'] = code
            return [(KEYWORD_URL, params)]
        # Region or venue name: search each supported kind, not the nearest unrelated businesses.
        return [(KEYWORD_URL, {'query': f'{query} {kind}', 'size': PAGE_SIZE, **rect,
                              **({'category_group_code': group} if group else {})})
                for group, kind in (*CATEGORY_GROUPS, (None, PARK_TERM))]
    sort = 'distance' if center else 'accuracy'
    calls = [(CATEGORY_URL, {'category_group_code': code, 'size': PAGE_SIZE, 'sort': sort, **where})
             for code, _ in CATEGORY_GROUPS if not query or aliases.get(query) == code]
    if not query or query == PARK_TERM:
        calls.append((KEYWORD_URL, {'query': PARK_TERM, 'size': PAGE_SIZE, 'sort': sort, **where}))
    return calls
def search(center=None, radius=MAX_RADIUS_M, query='', key=None, timeout=DEFAULT_TIMEOUT):
    """Search venues around center (lat, lng).
    Returns {'status': 'ok'|'missing_key'|'provider_error', 'places': [...]}.
    'ok' with an empty list means the provider answered but nothing qualified.
    """
    key = api_key() if key is None else clean(key)
    if not key:
        return {'status': 'missing_key', 'places': []}
    found, seen = [], set()
    try:
        for url, params in requests_for(center, radius, query):
            for document in _call(url, params, key, timeout):
                place = venue(document)
                if place is None or place['id'] in seen:
                    continue
                expected = GROUP_KINDS.get(params.get('category_group_code'), PARK_TERM)
                if place['category'] != expected:
                    continue
                seen.add(place['id'])
                found.append(place)
    except ProviderError:
        return {'status': 'provider_error', 'places': []}
    return {'status': 'ok', 'places': found}
