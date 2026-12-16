// 간략화한 서울 지하철망으로 이동 시간을 추정한다. 실제 운행 시간이 아니다.
// 가정: 열차 30km/h·우회 12%, 도보 4.5km/h·우회 25%, 첫 대기 4분, 환승 6분
import { distanceKm, type Point } from './geo'
const POINTS: Record<string, Point> = {
  강남역: [37.4981, 127.0276], 성수역: [37.5446, 127.0560], 여의도역: [37.5216, 126.9242], 홍대입구역: [37.5572, 126.9245],
  잠실역: [37.5133, 127.1001], 왕십리역: [37.5615, 127.0378], 공덕역: [37.5440, 126.9516], 신촌역: [37.5551, 126.9368],
  서울역: [37.5547, 126.9707], 사당역: [37.4765, 126.9816], 건대입구역: [37.5404, 127.0692], 광화문역: [37.5715, 126.9769],
  종각역: [37.5702, 126.9830], 을지로입구역: [37.5660, 126.9827], 합정역: [37.5496, 126.9140], 신도림역: [37.5089, 126.8912],
  선릉역: [37.5045, 127.0490], 서울숲역: [37.5436, 127.0447], 혜화역: [37.5822, 127.0019], 고속터미널역: [37.5049, 127.0049],
  시청역: [37.5657, 126.9771], 종로3가역: [37.5704, 126.9919], 을지로3가역: [37.5663, 126.9917], 삼성역: [37.5088, 127.0630],
  교대역: [37.4934, 127.0140], 당산역: [37.5349, 126.9026], 충정로역: [37.5598, 126.9641], 압구정역: [37.5271, 127.0285],
  옥수역: [37.5407, 127.0173], 충무로역: [37.5614, 126.9941], 이촌역: [37.5223, 126.9747], 삼각지역: [37.5348, 126.9727],
  압구정로데오역: [37.5274, 127.0406],
}
const LINES = [
  '서울역 시청역 종각역 종로3가역',
  '시청역 을지로입구역 을지로3가역 왕십리역 성수역 건대입구역 잠실역 삼성역 선릉역 강남역 교대역 사당역 신도림역 당산역 합정역 홍대입구역 신촌역 충정로역 시청역',
  '교대역 고속터미널역 압구정역 옥수역 충무로역 을지로3가역 종로3가역',
  '사당역 이촌역 서울역 충무로역 혜화역',
  '여의도역 공덕역 충정로역 광화문역 종로3가역 왕십리역',
  '합정역 공덕역 삼각지역',
  '당산역 여의도역 고속터미널역',
  '왕십리역 서울숲역 압구정로데오역 선릉역',
  '서울역 공덕역 홍대입구역',
]
type Edge = { to: string; line: number; cost: number }
const graph = new Map<string, Edge[]>()
LINES.forEach((names, line) => {
  const stops = names.split(' ')
  for (let i = 1; i < stops.length; i++) {
    const [a, b] = [stops[i - 1], stops[i]]
    const cost = distanceKm(POINTS[a], POINTS[b]) * 1.12 / 30 * 60
    for (const [from, to] of [[a, b], [b, a]]) graph.set(from, [...(graph.get(from) ?? []), { to, line, cost }])
  }
})
const railCache = new Map<string, Map<string, number>>()
function railFrom(start: string) {
  const cached = railCache.get(start)
  if (cached) return cached
  const best = new Map([[`${start}|-1`, 0]])
  const result = new Map([[start, 0]])
  const queue: [number, string, number][] = [[0, start, -1]]
  while (queue.length) {
    queue.sort((a, b) => b[0] - a[0])
    const [cost, node, prev] = queue.pop()!
    if (cost > best.get(`${node}|${prev}`)!) continue
    for (const { to, line, cost: edge } of graph.get(node) ?? []) {
      const total = cost + (prev === line ? 0 : prev === -1 ? 4 : 6) + edge
      if (total < (best.get(`${to}|${line}`) ?? Infinity)) {
        best.set(`${to}|${line}`, total)
        result.set(to, Math.min(total, result.get(to) ?? Infinity))
        queue.push([total, to, line])
      }
    }
  }
  railCache.set(start, result)
  return result
}
const walk = (km: number) => km * 1.25 / 4.5 * 60
function access(point: Point) {
  return [...graph.keys()].map(name => ({ name, km: distanceKm(point, POINTS[name]) }))
    .sort((a, b) => a.km - b.km).slice(0, 3).filter(s => s.km <= 2.5).map(s => ({ name: s.name, min: walk(s.km) }))
}
/** 예상 이동 시간(분). 추정할 수 없으면 null */
export function routeMinutes(start: Point, end: Point): number | null {
  const km = distanceKm(start, end)
  let best = km <= 1.5 ? walk(km) : Infinity
  const exits = access(end)
  for (const a of access(start)) for (const b of exits)
    best = Math.min(best, a.min + (railFrom(a.name).get(b.name) ?? Infinity) + b.min)
  return best === Infinity ? null : best
}
