// Small planar geometry helpers for campus generation (local metres, [east, north]).
export const EPS = 1e-9

export function bbox(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const [x, y] of points) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y }
  return {minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2}
}
export function ringArea(ring) {
  let a = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]
  return a / 2
}
export function polygonCentroid(ring) {
  let a = 0, cx = 0, cy = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]
    a += f; cx += (ring[j][0] + ring[i][0]) * f; cy += (ring[j][1] + ring[i][1]) * f
  }
  if (Math.abs(a) < 1e-9) { const b = bbox(ring); return [b.cx, b.cy] }
  return [cx / (3 * a), cy / (3 * a)]
}
export function pointInRing(pt, ring) {
  let inside = false
  const [x, y] = pt
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside
  }
  return inside
}
export function pointInRings(pt, rings) { return rings.some(r => pointInRing(pt, r)) }
export function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]) }
export function round(p, digits = 2) { const f = 10 ** digits; return [Math.round(p[0] * f) / f, Math.round(p[1] * f) / f] }

export function segIntersect(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]]
  const den = r[0] * s[1] - r[1] * s[0]
  const qp = [c[0] - a[0], c[1] - a[1]]
  if (Math.abs(den) < 1e-12) return null
  const t = (qp[0] * s[1] - qp[1] * s[0]) / den
  const u = (qp[0] * r[1] - qp[1] * r[0]) / den
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null
  return {t, u, point: [a[0] + r[0] * t, a[1] + r[1] * t]}
}
export function nearestOnSegment(p, a, b) {
  const vx = b[0] - a[0], vy = b[1] - a[1]
  const l2 = vx * vx + vy * vy
  let t = l2 < 1e-12 ? 0 : ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2
  t = Math.max(0, Math.min(1, t))
  const q = [a[0] + vx * t, a[1] + vy * t]
  return {point: q, t, dist: Math.hypot(p[0] - q[0], p[1] - q[1])}
}
// Clip a polyline to a polygon ring; returns array of polylines fully inside.
export function clipLineToRing(points, ring) {
  if (points.length < 2) return []
  const cuts = [0, 1]
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1]
    for (let j = 0; j < ring.length; j++) {
      const hit = segIntersect(a, b, ring[j], ring[(j + 1) % ring.length])
      if (hit && hit.t > 1e-7 && hit.t < 1 - 1e-7) cuts.push(i + hit.t)
    }
  }
  cuts.sort((a, b) => a - b)
  const out = []
  let cur = []
  for (let k = 0; k < cuts.length - 1; k++) {
    if (cuts[k + 1] - cuts[k] < 1e-7) continue
    const mid = (cuts[k] + cuts[k + 1]) / 2, i = Math.floor(mid), t = mid - i
    const p = [points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t]
    if (!pointInRing(p, ring)) { if (cur.length > 1) out.push(cur); cur = []; continue }
    const a = cuts[k], b = cuts[k + 1]
    const at = i0 => { const ii = Math.min(points.length - 2, Math.floor(i0)), tt = i0 - ii; return [points[ii][0] + (points[ii + 1][0] - points[ii][0]) * tt, points[ii][1] + (points[ii + 1][1] - points[ii][1]) * tt] }
    const pa = at(a), pb = at(b)
    if (!cur.length) cur.push(pa)
    cur.push(pb)
    if (Math.abs(b - Math.round(b)) > 1e-7) { out.push(cur); cur = [] }
  }
  if (cur.length > 1) out.push(cur)
  return out
}
// Nearest point on a set of segments.
export function nearestOnSegments(p, segments) {
  let best = null
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i]
    const r = nearestOnSegment(p, s[0], s[1])
    if (!best || r.dist < best.dist) best = {...r, index: i}
  }
  return best
}
// Ray from inside point toward target: first boundary intersection along the segment.
export function perimeterPoint(ring, from, target) {
  let best = null
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length]
    const hit = segIntersect(from, target, a, b)
    if (hit && (best === null || hit.t < best.t)) best = hit
  }
  if (!best) return from
  const t = Math.max(0.02, best.t)
  return [from[0] + (target[0] - from[0]) * t, from[1] + (target[1] - from[1]) * t]
}
// Ramer-Douglas-Peucker simplification (keeps shape, reduces points).
export function simplify(points, tol = 0.8) {
  if (points.length <= 2) return points.slice()
  const keep = new Uint8Array(points.length); keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]
  while (stack.length) {
    const [i, j] = stack.pop()
    let md = -1, mi = -1
    for (let k = i + 1; k < j; k++) { const d = nearestOnSegment(points[k], points[i], points[j]).dist; if (d > md) { md = d; mi = k } }
    if (md > tol) { keep[mi] = 1; stack.push([i, mi], [mi, j]) }
  }
  return points.filter((_, i) => keep[i])
}
// Ensure polygon ring is closed for GeoJSON (first == last) and has enough vertices.
export function closedRing(ring) {
  if (!ring.length) return ring
  const a = ring[0], b = ring[ring.length - 1]
  return a[0] === b[0] && a[1] === b[1] ? ring : [...ring, a]
}
