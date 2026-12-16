import { distanceKm, type Point } from './geo'
import { routeMinutes } from './transit'
import { locationKey } from './locationSearch'
import type { Person } from '../types'

export type Place = { id: string; name: string; category: string; address: string; lat: number; lng: number }
export type Ranking<T> = T & { distance: number | null; minutes: number | null }
export type LocationIndex = Record<string, [number, number]>

export function resolveLegs(people: Pick<Person, 'name' | 'origin' | 'home'>[], index: LocationIndex) {
  const unresolved: string[] = []
  const legs = people.map(person => {
    const find = (label: string, text: string): Point | null => {
      const key = locationKey(text)
      if (Object.hasOwn(index, key)) return index[key]
      unresolved.push(`${person.name} · ${label}: ${text}`)
      return null
    }
    return [find('출발지', person.origin), find('귀가 위치', person.home)] as const
  })
  return { legs, unresolved, points: legs.flat().filter((p): p is Point => p !== null) }
}
/** 1순위 총 직선거리(0.1km 단위), 2순위 총 예상 시간. 위치를 하나라도 모르면 거리를 계산하지 않는다. */
export function rankPlaces<T extends Place>(places: T[], resolved: ReturnType<typeof resolveLegs>, limit = 3): Ranking<T>[] {
  if (resolved.unresolved.length) {
    return places.slice(0, limit).map(place => ({ ...place, distance: null, minutes: null }))
  }
  const legs = resolved.legs as (readonly [Point, Point])[]
  const measured = places.map(place => {
    const at: Point = [place.lat, place.lng]
    return { place, at, distance: Number(legs.reduce((sum, [a, b]) => sum + distanceKm(a, at) + distanceKm(at, b), 0).toFixed(1)) }
  }).sort((a, b) => a.distance - b.distance)
  const cutoff = measured[Math.min(limit, measured.length) - 1]?.distance ?? 0
  // 시간은 순위에 영향을 주는 동률 후보만 계산한다.
  return measured.filter(m => m.distance <= cutoff).map(m => {
    let minutes: number | null = 0
    for (const [a, b] of legs) for (const part of [routeMinutes(a, m.at), routeMinutes(m.at, b)])
      minutes = minutes === null || part === null ? null : minutes + part
    return { ...m, minutes }
  }).sort((a, b) => a.distance - b.distance || (a.minutes ?? Infinity) - (b.minutes ?? Infinity) ||
    (a.place.id < b.place.id ? -1 : 1) || 0)
    .slice(0, limit)
    .map(m => ({ ...m.place, distance: m.distance, minutes: m.minutes === null ? null : Math.round(m.minutes) }))
}
