// 격자로 나눈 장소 파일에서 후보를 찾는다. 필요한 동네의 파일만 내려받는다.
import { bestCenter, distanceKm, type Point } from './geo'
import { locationKey, type Location } from './locationSearch'
import { rankPlaces, resolveLegs, type LocationIndex, type Place } from './recommend'
import type { Person } from '../types'

export const CELL_LAT = 0.04, CELL_LNG = 0.05
export type PlaceIndex = { asOf: string; details: string[]; cells: string[] }
export type CellFile = { r: string[]; k: string[]; p: [string, number, number, number, number, string][] }
export type Candidate = Place & { kind: '음식점' | '카페' | '공원'; detail: string }
export type Loader = { index(): Promise<PlaceIndex>; cell(key: string): Promise<CellFile> }

const KINDS: Record<string, Candidate['kind']> = {
  식당: '음식점', 음식점: '음식점', 맛집: '음식점', 밥집: '음식점', 카페: '카페', 커피: '카페', 커피숍: '카페', 공원: '공원' }
const KOREAN = ['백반/한정식', '돼지고기 구이/찜', '국/탕/찌개류', '국수/칼국수', '해산물 구이/찜', '횟집', '닭/오리고기 구이/찜', '족발/보쌈',
  '곱창 전골/구이', '소고기 구이/찜', '냉면/밀면', '기타 한식 음식점', '전/부침개', '복 요리 전문']
const GROUPS: Record<string, string[]> = {
  한식: KOREAN, 중식: ['중국집', '마라탕/훠궈'], 중국집: ['중국집'],
  일식: ['일식 회/초밥', '일식 카레/돈가스/덮밥', '일식 면 요리', '기타 일식 음식점'],
  양식: ['경양식', '파스타/스테이크', '기타 서양식 음식점', '패밀리레스토랑'],
  고기: ['돼지고기 구이/찜', '소고기 구이/찜', '닭/오리고기 구이/찜'], 고깃집: ['돼지고기 구이/찜', '소고기 구이/찜'],
  술집: ['요리 주점', '생맥주 전문'], 호프: ['생맥주 전문'], 빵집: ['빵/도넛'], 베이커리: ['빵/도넛'],
}
type Area = { point: Point; radius: number; name: string | null }
type Query = { kinds: Set<string>; details: string[][]; texts: string[]; area: Area | null }

function findArea(token: string, locations: Location[], index: LocationIndex, center: Point): Area | null {
  let found = locations.filter(l => l.aliases.includes(token))
  // '홍대'처럼 역 이름 앞부분만 쓴 경우
  if (!found.length && token.length >= 2) found = locations.filter(l => l.kind === '역' && locationKey(l.name).startsWith(token))
  const ranked = found.map(l => ({ l, point: index[l.key] })).filter(x => x.point)
    .sort((a, b) => distanceKm(a.point, center) - distanceKm(b.point, center))
  if (!ranked.length) return null
  const { l, point } = ranked[0]
  const wide = l.kind === '구' ? 9 : l.kind === '시' || l.kind === '군' ? 22 : 0
  return { point, radius: wide || 1.5, name: wide ? l.name : null }
}
export function parseQuery(text: string, details: string[], locations: Location[], index: LocationIndex, center: Point): Query {
  const query: Query = { kinds: new Set(), details: [], texts: [], area: null }
  for (const token of text.trim().split(/\s+/).filter(Boolean).map(locationKey)) {
    if (Object.hasOwn(KINDS, token)) { query.kinds.add(KINDS[token]); continue }
    const group = Object.hasOwn(GROUPS, token) ? GROUPS[token] :
      token.length >= 2 ? details.filter(d => d !== '공원' && d !== '카페' && locationKey(d).includes(token)) : []
    if (group.length) { query.details.push(group); continue }
    const area: Area | null = findArea(token, locations, index, query.area?.point ?? center)
    if (area && (!query.area || area.radius <= query.area.radius)) query.area = area
    else if (!area) query.texts.push(token)
  }
  return query
}
function unpack(key: string, file: CellFile): Candidate[] {
  return file.p.map(([name, k, lat, lng, r, number], i) => {
    const detail = file.k[k]
    const kind = detail === '공원' || detail === '카페' ? detail : '음식점'
    return { id: `${key}-${i}`, name, kind, detail, category: kind === '음식점' ? `음식점 · ${detail}` : kind,
      address: number ? `${file.r[r]} ${number}` : file.r[r], lat, lng }
  })
}
function cellsAround([lat, lng]: Point, km: number) {
  const dy = km / 111, dx = km / 88, keys: string[] = []
  for (let y = Math.floor((lat - dy) / CELL_LAT); y <= Math.floor((lat + dy) / CELL_LAT); y++)
    for (let x = Math.floor((lng - dx) / CELL_LNG); x <= Math.floor((lng + dx) / CELL_LNG); x++) keys.push(`${y}_${x}`)
  return keys
}
export async function recommend(people: Person[], date: string, text: string, locations: Location[], index: LocationIndex, loader: Loader) {
  const resolved = resolveLegs(people.filter(p => p.dates.includes(date)), index)
  const { unresolved, points } = resolved
  if (!points.length) return { places: [], unresolved }
  const meta = await loader.index()
  const known = new Set(meta.cells)
  const center = bestCenter(points)
  const query = parseQuery(text, meta.details, locations, index, center)
  const matches = (p: Candidate) => {
    if (query.kinds.size && !query.kinds.has(p.kind)) return false
    if (!query.details.every(group => group.includes(p.detail))) return false
    if (query.area?.name && !p.address.includes(query.area.name)) return false
    const name = locationKey(p.name)
    return query.texts.every(t => name.includes(t))
  }
  const origin = query.area?.point ?? center
  // 후보가 3곳 이상 나올 때까지 범위를 넓힌다.
  for (const radius of query.area ? [query.area.radius, ...(query.area.name ? [] : [4])] : [3, 8, 18, 35]) {
    const keys = cellsAround(origin, radius).filter(k => known.has(k))
    const files = await Promise.all(keys.map(async k => unpack(k, await loader.cell(k))))
    const found = files.flat().map(p => ({ p, km: distanceKm(origin, [p.lat, p.lng]) }))
      .filter(({ p, km }) => km <= radius && matches(p)).sort((a, b) => a.km - b.km).map(({ p }) => p)
    if (found.length >= 3 || radius === (query.area ? (query.area.name ? query.area.radius : 4) : 35)) {
      return { places: rankPlaces(found, resolved), unresolved }
    }
  }
  return { places: [], unresolved }
}
const base = () => import.meta.env.BASE_URL + 'data/places/'
let indexLoad: Promise<PlaceIndex> | undefined
const cells = new Map<string, Promise<CellFile>>()
async function json<T>(url: string): Promise<T> {
  const response = await fetch(url)
  if (!response.ok) throw Error('장소 자료를 불러오지 못했어요.')
  return response.json()
}
export const webLoader: Loader = {
  index: () => indexLoad ??= json<PlaceIndex>(base() + 'index.json').catch(e => { indexLoad = undefined; throw e }),
  async cell(key) {
    const { asOf } = await webLoader.index()
    let load = cells.get(key)
    if (!load) {
      load = json<CellFile>(`${base()}${key}.json?v=${asOf}`)
      cells.set(key, load)
      load.catch(() => cells.delete(key))
    }
    return load
  },
}
