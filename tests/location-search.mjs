// Exercise the very same matcher that renders both comboboxes, without a server or live database.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import ts from 'typescript'
const source = readFileSync(new URL('../src/lib/locationSearch.ts', import.meta.url), 'utf8')
const js = ts.transpile(source, { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext })
const { makeLocationOptions, searchLocations, matchLocation, locationDisplayName, locationInputText,
  isAmbiguousLocation, resolveLocationInput, locationSuggestions } = await import(
  `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
)
const rows = JSON.parse(execFileSync('python3', ['-c',
  'from backend.catalog import LOCATION_OPTIONS; import json; print(json.dumps(LOCATION_OPTIONS,ensure_ascii=False))'
], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }))
const locations = makeLocationOptions(rows)
assert.equal(new Set(locations.map(p => p.key)).size, locations.length)
for (const p of locations) {
  assert.equal(matchLocation(p.full, locations).match, p, p.full)
  assert.equal(searchLocations(p.full, locations)[0], p, p.full)
  assert.ok(searchLocations(p.name, locations).includes(p), p.name)
  if (p.area) {
    const qualified = `${p.area.split(' ')[0].slice(0, 2)} ${p.name}`
    assert.ok(searchLocations(qualified, locations).includes(p), qualified)
  }
}
for (const [name, area] of [['회기역', '서울특별시 동대문구'], ['판교역', '경기도 성남시 분당구']]) {
  const full = `${area} ${name}`
  for (const query of [name, name.slice(0, -1), `${area} ${name}`]) {
    const [first] = searchLocations(query, locations)
    assert.equal(first?.full, full, query)
    assert.equal(matchLocation(query, locations).match, first, query)
    assert.equal(locationDisplayName(first), name)
    assert.equal(resolveLocationInput({ value: query, mode: 'query' }, locations), full)
    const selected = { value: first.full, mode: 'saved' }
    assert.equal(locationInputText(selected, matchLocation(selected.value, locations).match), name)
    assert.equal(resolveLocationInput(selected, locations), full)
  }
}
// A short display label is not a coordinate lookup key when different entries share it.
const guri = searchLocations('구리역', locations).filter(p => p.name === '구리역')
assert.ok(guri.length > 1)
assert.ok(isAmbiguousLocation({ value: '구리역', mode: 'query' }, locations))
const guriSuggestions = locationSuggestions('구리역', locations).filter(({ place }) => place.name === '구리역')
assert.equal(guriSuggestions.length, 1)
assert.ok(guriSuggestions[0].needsQualifier)
for (const place of guri) {
  const selected = { value: place.full, mode: 'saved' }
  assert.equal(locationInputText(selected, place), '구리역')
  assert.equal(resolveLocationInput(selected, locations), place.full)
  assert.equal(resolveLocationInput(selected, []), place.full)
  const [qualified] = locationSuggestions(`${place.lines[0]} 구리역`, locations)
  assert.equal(qualified.place, place)
  assert.equal(qualified.needsQualifier, false)
}
for (const name of ['수원역', '안양역', '부천역', '인천시청역']) {
  const [first] = searchLocations(name, locations)
  assert.equal(first?.name, name, name)
  assert.ok(searchLocations(name.slice(0, -1), locations).includes(first), name)
}
assert.ok(searchLocations('성남 분당 정자동', locations).some(p => p.area.includes('분당구')))
assert.ok(!matchLocation('신사동', locations).match)
assert.ok(matchLocation('신사동', locations).aliases.length >= 2)
for (const place of matchLocation('신사동', locations).aliases) {
  assert.equal(locationInputText({ value: place.full, mode: 'saved' }, place), place.full)
}
assert.equal(resolveLocationInput({ value: '기존 임의 입력 ', mode: 'saved' }, []), '기존 임의 입력 ')
console.log(`자동완성 ${locations.length}개: 정식명·지역 한정 검색·선택값 확인`)
