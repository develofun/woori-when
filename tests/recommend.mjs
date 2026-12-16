// 기존 서버(Python) 계산 결과와 같은지, 실제 장소 자료로 검색이 되는지 확인한다.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { build } from 'vite'
const out = await build({ logLevel: 'error', configFile: false, build: { write: false, minify: false, target: 'esnext',
  lib: { entry: 'tests/entry.ts', formats: ['es'] } } })
const { resolveLegs, rankPlaces, recommend, makeLocationOptions, distanceKm } = await import(
  `data:text/javascript;base64,${Buffer.from(out[0].output[0].code).toString('base64')}`)
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const { locations: rows, index } = read('../public/data/directory.json')
const locations = makeLocationOptions(rows)

const golden = read('./recommend-golden.json')
for (const [n, c] of golden.entries()) {
  const resolved = resolveLegs(c.people, index)
  assert.deepEqual(resolved.unresolved, c.unresolved, `사례 ${n}`)
  const places = c.places.map(([id, lat, lng]) => ({ id, lat, lng })).sort((a, b) => a.id < b.id ? -1 : 1)
  const got = rankPlaces(places, resolved).map(p => [p.id, p.distance, p.minutes])
  assert.deepEqual(got, c.expected, `사례 ${n}`)
}
console.log(`추천 순위: 기존 계산과 ${golden.length}건 일치`)

const dir = new URL('../public/data/places/', import.meta.url)
const loader = { index: async () => read('../public/data/places/index.json'),
  cell: async key => JSON.parse(readFileSync(new URL(`${key}.json`, dir), 'utf8')) }
const person = (name, origin, home) => ({ id: name, name, origin, home, dates: ['2027-01-15'] })
const group = [person('가', '강남역', '경기도 성남시 분당구 판교역'), person('나', '경기도 수원시 팔달구 수원역', '사당역')]
const find = q => recommend(group, '2027-01-15', q, locations, index, loader)
const base = await find('')
assert.equal(base.unresolved.length, 0, base.unresolved.join())
assert.equal(base.places.length, 3)
for (const [q, check] of [
  ['카페', p => p.kind === '카페'], ['공원', p => p.kind === '공원'],
  ['성수 카페', p => p.kind === '카페' && distanceKm([37.5446, 127.056], [p.lat, p.lng]) < 1.6],
  ['홍대 술집', p => ['요리 주점', '생맥주 전문'].includes(p.detail) && distanceKm([37.5572, 126.9245], [p.lat, p.lng]) < 1.6],
  ['판교 초밥', p => p.detail === '일식 회/초밥' && p.address.includes('분당구')],
  ['국수', p => p.detail === '국수/칼국수'], ['의정부시 한식', p => p.address.includes('의정부시')],
  ['스타벅스', p => p.name.includes('스타벅스')],
]) {
  const { places } = await find(q)
  assert.equal(places.length, 3, q)
  assert.ok(places.every(check), `${q}: ${JSON.stringify(places)}`)
  console.log(`  ${q} → ${places.map(p => `${p.name}(${p.distance}km)`).join(', ')}`)
}
assert.equal((await find('없는가게이름zzz')).places.length, 0)
assert.ok(existsSync(dir))
console.log(`  기본 추천 → ${base.places.map(p => `${p.name}/${p.category}/${p.address}(${p.distance}km)`).join(', ')}`)
