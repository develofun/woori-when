export type Point = readonly [number, number]
const rad = (deg: number) => deg * Math.PI / 180
export function distanceKm(a: Point, b: Point) {
  const lat1 = rad(a[0]), lat2 = rad(b[0])
  const h = Math.sin((lat2 - lat1) / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(rad(b[1] - a[1]) / 2) ** 2
  return 2 * 6371.0088 * Math.asin(Math.sqrt(Math.min(1, h)))
}
/** 모든 점까지의 거리 합이 가장 작은 지점 (Weiszfeld). 이 근처부터 후보를 찾는다. */
export function bestCenter(points: Point[]): Point {
  let lat = points.reduce((s, p) => s + p[0], 0) / points.length
  let lng = points.reduce((s, p) => s + p[1], 0) / points.length
  for (let i = 0; i < 60; i++) {
    let w = 0, y = 0, x = 0
    for (const p of points) {
      const k = 1 / Math.max(distanceKm([lat, lng], p), 0.01)
      w += k; y += p[0] * k; x += p[1] * k
    }
    lat = y / w; lng = x / w
  }
  return [lat, lng]
}
