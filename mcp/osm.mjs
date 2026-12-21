// OpenStreetMap data acquisition for the campus generator.
// Reuse cached XML extracts or a user-configured read-only mirror.
// Fallback: sources.features() (Overpass -> OpenFreeMap vector tiles), already cached.
import {cached} from './sources.mjs'
import {bounds as ringBounds} from './sources.mjs'

const UA = 'CampusForge/4 (https://github.com/Mythnocode/CampusForge)'

function attrs(text) {
  const out = {}
  for (const m of text.matchAll(/([a-zA-Z:_-]+)="([^"]*)"/g)) out[m[1]] = m[2]
  return out
}
export function parseOsmXml(xml) {
  const nodes = {}
  for (const m of xml.matchAll(/<node\b([^>]*)>/g)) {
    const a = attrs(m[1]); if (a.id && a.lat != null && a.lon != null) nodes[a.id] = [+a.lon, +a.lat]
  }
  const ways = []
  for (const m of xml.matchAll(/<way\b([^>]*)>([\s\S]*?)<\/way>/g)) {
    const a = attrs(m[1]), body = m[2], tags = {}
    for (const t of body.matchAll(/<tag\b([^>]*)\/>/g)) { const ta = attrs(t[1]); if (ta.k) tags[ta.k] = ta.v ?? '' }
    const refs = [...body.matchAll(/<nd\b[^>]*ref="(\d+)"/g)].map(x => x[1])
    ways.push({id: a.id, tags, refs})
  }
  const relations = []
  for (const m of xml.matchAll(/<relation\b([^>]*)>([\s\S]*?)<\/relation>/g)) {
    const a = attrs(m[1]), body = m[2], tags = {}, members = []
    for (const t of body.matchAll(/<tag\b([^>]*)\/>/g)) { const ta = attrs(t[1]); if (ta.k) tags[ta.k] = ta.v ?? '' }
    for (const t of body.matchAll(/<member\b([^>]*)\/>/g)) { const ma = attrs(t[1]); members.push({type: ma.type, ref: ma.ref, role: ma.role || ''}) }
    relations.push({id: a.id, tags, members})
  }
  return {nodes, ways, relations}
}

export async function fetchOsm(ring, {timeout = 25000, fresh = false} = {}) {
  const [w, s, e, n] = ringBounds(ring)
  const bbox = [w, s, e, n].map(v => v.toFixed(6)).join(',')
  if ((e - w) > 0.5 || (n - s) > 0.5) throw new Error('校区范围过大，无法直接从 OSM API 拉取')
  const key = 'osm-api-v1:' + bbox
  if (fresh) { try { const {rm} = await import('node:fs/promises'); await rm(new URL('../data/generator-cache/' + (await import('./sources.mjs')).key(key) + '.json', import.meta.url), {force: true}) } catch {} }
  return cached(key, async () => {
    if(!process.env.XPU_OSM_MIRROR)throw Error('未配置只读镜像')
    const r = await fetch(process.env.XPU_OSM_MIRROR+'?bbox=' + bbox, {headers: {'User-Agent': UA}, signal: AbortSignal.timeout(timeout)})
    const text = await r.text()
    if (!r.ok) throw new Error('OSM API HTTP ' + r.status + ' ' + text.slice(0, 120))
    const parsed = parseOsmXml(text)
    if (!Object.keys(parsed.nodes).length || !parsed.ways.length) throw new Error('OSM API 返回空数据')
    return {source: 'OpenStreetMap API 0.6', sourceUrl: 'https://www.openstreetmap.org/#' + Math.round((s + n) / 2 * 100) / 100 + '/' + Math.round((w + e) / 2 * 100) / 100 + '/17', ...parsed}
  }, 14)
}

export async function fallbackFeatures(ring,options) {
  const {features} = await import('./sources.mjs')
  const f = await features(ring,options)
  return {source: f.source || 'OpenStreetMap', rows: f.rows || []}
}
