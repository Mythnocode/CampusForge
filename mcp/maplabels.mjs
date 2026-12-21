// Reference campus-map image registration + label matching.
// Uses Windows built-in OCR (via PowerShell) to read the map legend and numbered building blobs,
// then fits an affine transform from image pixels to campus metres and names nearby OSM buildings.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
const execAsync=promisify(execFile)
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {bbox as ptsBbox, nearestOnSegment} from './geom.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const CACHE = path.join(ROOT, 'data', 'generator-cache')

const FIXES = [
  [/櫻/g, '楼'], [/埸/g, '场'], [/炀/g, '场'], [/妒/g, '炉'], [/鍋/g, '锅'], [/籃/g, '篮'], [/總/g, '寓'],
  [/實/g, '实'], [/即0厂/g, '印刷厂'], [/校即[^厂]*厂/g, '校印刷厂'], [/实[^基]*基地/g, '实习基地'],
  [/羽.*昧.*场/g, '羽毛球场'], [/珠运动/g, '排球运动'], [/乒乓.*场/g, '乒乓球场'], [/學/g, '学'],
  [/生公$/g, '生公寓'], [/号掌生/g, '号学生'], [/招\s*所/g, '招待所'],
]
function cleanName(s) {
  let v = String(s || '').replace(/\s+/g, '').replace(/^[、.,，．]+/, '').replace(/[、，,。]+$/, '')
  for (const [re, to] of FIXES) v = v.replace(re, to)
  return v
}
export function parseLegend(lines) {
  const legend = {}
  for (const line of lines || []) {
    const s = String(line.text || '').replace(/\s+/g, '')
    let m = s.match(/^(\d{1,2})[、.,，．:：]?(.+)$/)
    if (!m) continue
    let num = +m[1], name = cleanName(m[2])
    if (!name) continue
    // OCR sometimes misreads 1 as 7 etc; keep first occurrence only if name looks valid
    if (!legend[num] || (legend[num].length < name.length && name.length <= 16)) legend[num] = name
  }
  return legend
}

/** Run Windows OCR + yellow-blob detection on a campus map image. Cached by file hash. */
export async function ocrMap(imagePath) {
  const abs = path.resolve(ROOT, imagePath)
  if (!fs.existsSync(abs)) throw new Error('参考地图文件不存在：' + imagePath)
  const buf = fs.readFileSync(abs)
  const key = createHash('sha256').update(buf).digest('hex').slice(0, 20)
  fs.mkdirSync(CACHE, {recursive: true})
  const cacheFile = path.join(CACHE, 'mapocr-' + key + '.json')
  try { const saved = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); return saved } catch {}
  const outDir = path.join(os.tmpdir(), 'campusforge-ocr-' + key)
  fs.mkdirSync(outDir, {recursive: true})
  const {stdout:out} = await execAsync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(HERE, 'mapocr.ps1'), '-Path', abs, '-OutDir', outDir], {windowsHide:true,encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 90000})
  const data = JSON.parse(out)
  data.legend = parseLegend(data.legendLines || data.lines)
  data.blobs = (data.blobs || []).map(b => ({...b, numbers: (String(b.text || '').match(/\d{1,2}/g) || []).map(Number).filter(n => n >= 1 && n <= 99)}))
  fs.writeFileSync(cacheFile, JSON.stringify(data))
  return data
}

function solve3(M, v) {
  // Gaussian elimination for 3x3
  const a = M.map((row, i) => [...row, v[i]])
  for (let i = 0; i < 3; i++) {
    let p = i
    for (let r = i + 1; r < 3; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r
    if (Math.abs(a[p][i]) < 1e-12) return null
    ;[a[i], a[p]] = [a[p], a[i]]
    for (let r = 0; r < 3; r++) if (r !== i) { const f = a[r][i] / a[i][i]; for (let c = i; c < 4; c++) a[r][c] -= f * a[i][c] }
  }
  return [a[0][3] / a[0][0], a[1][3] / a[1][1], a[2][3] / a[2][2]]
}
export function fitAffine(pairs) {
  // maps pixel (x,y) -> local (e,n); pairs = [{x,y,e,n}]
  if (pairs.length < 3) return null
  const normal = (vals) => {
    const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], v = [0, 0, 0]
    for (let i = 0; i < pairs.length; i++) {
      const row = [pairs[i].x, pairs[i].y, 1], w = vals[i]
      for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) M[r][c] += row[r] * row[c]; v[r] += row[r] * w }
    }
    return {M, v}
  }
  const {M: Me, v: ve} = normal(pairs.map(p => p.e)), {M: Mn, v: vn} = normal(pairs.map(p => p.n))
  const ce = solve3(Me, ve), cn = solve3(Mn, vn)
  if (!ce || !cn) return null
  return {e: ce, n: cn, apply(x, y) { return [ce[0] * x + ce[1] * y + ce[2], cn[0] * x + cn[1] * y + cn[2]] }}
}

/** Register image pixels to local metres using building blob centroids vs OSM building centroids. */
export function registerBlobs(blobs, buildings) {
  // drop slivers / tiny blobs / blobs contained in a larger blob
  const valid = blobs.filter(b => b.area >= 450 && (b.maxX - b.minX) >= 8 && (b.maxY - b.minY) >= 8)
  const filtered = valid.filter(b => !valid.some(o => o.id !== b.id && o.area > b.area * 1.15 && o.minX <= b.minX + 2 && o.maxX >= b.maxX - 2 && o.minY <= b.minY + 2 && o.maxY >= b.maxY - 2))
  if (!filtered.length || !buildings.length) return null
  const bb = ptsBbox(filtered.flatMap(b => [[b.minX, b.minY], [b.maxX, b.maxY]]))
  const eb = ptsBbox(buildings.flatMap(b => [[b.east - b.width / 2, b.north - b.depth / 2], [b.east + b.width / 2, b.north + b.depth / 2]]))
  // initial bbox fit: pixel y grows southwards, north grows upwards
  let tr = {
    e: [(eb.maxX - eb.minX) / Math.max(1, bb.maxX - bb.minX), 0, eb.minX - bb.minX * (eb.maxX - eb.minX) / Math.max(1, bb.maxX - bb.minX)],
    n: [0, -(eb.maxY - eb.minY) / Math.max(1, bb.maxY - bb.minY), eb.maxY + bb.minY * (eb.maxY - eb.minY) / Math.max(1, bb.maxY - bb.minY)],
    apply(x, y) { return [this.e[0] * x + this.e[1] * y + this.e[2], this.n[0] * x + this.n[1] * y + this.n[2]] },
  }
  const nearest = (p, pool = buildings) => {
    let best = null
    for (const b of pool) { const d = Math.hypot(b.east - p[0], b.north - p[1]); if (!best || d < best.d) best = {d, b} }
    return best
  }
  let residual = null, used = 0
  for (let iter = 0; iter < 6; iter++) {
    const pairs = []
    for (const bl of filtered) {
      const p = tr.apply(bl.cx, bl.cy), hit = nearest(p)
      if (hit && hit.d < 45) pairs.push({x: bl.cx, y: bl.cy, e: hit.b.east, n: hit.b.north, d: hit.d})
    }
    if (pairs.length < 4) break
    const fit = fitAffine(pairs)
    if (!fit) break
    const res = pairs.map(p => Math.hypot(fit.apply(p.x, p.y)[0] - p.e, fit.apply(p.x, p.y)[1] - p.n)).sort((a, b) => a - b)
    residual = res[Math.floor(res.length / 2)]; used = pairs.length
    tr = fit
  }
  return {transform: tr, used, residual, blobs: filtered, apply: (x, y) => tr.apply(x, y)}
}

/** Name buildings from OCR legend + blob numbers. Returns {named, matches, legend}. */
export function matchLabels(map, buildings) {
  const legend = map.legend || {}
  const reg = registerBlobs(map.blobs || [], buildings)
  if (!reg) return {named: 0, legend: Object.keys(legend).length, reason: '无法配准参考图（缺少可用建筑轮廓或图块）'}
  if(reg.used<4||!Number.isFinite(reg.residual)||reg.residual>18)return {named:0,legend:Object.keys(legend).length,reason:'图像配准误差过大，保留原有名称'}
  const matches = []
  for (const bl of reg.blobs) {
    const nums = (bl.numbers || []).filter(n => legend[n])
    if (!nums.length) continue
    const p = reg.apply(bl.cx, bl.cy)
    const candidates = buildings.map(b => ({b, d: Math.hypot(b.east - p[0], b.north - p[1])})).filter(x => x.d < 35).sort((a, b) => a.d - b.d)
    if (!candidates.length) continue
    let ci = 0
    for (const num of [...new Set(nums)]) {
      // choose the nearest building not yet named from this blob; for a blob with N numbers pick N nearest
      const pick = candidates[ci++] || candidates[0]
      if (!pick || pick.b._ocrNamed || (pick.b.name&&!/^附属建筑|^未命名/.test(pick.b.name))) continue
      pick.b.name = legend[num]; pick.b._ocrNamed = true; pick.b._labelSource = 'reference-map'
      matches.push({blob: bl.id, num, name: legend[num], buildingId: pick.b.osmId || pick.b.id, d: +pick.d.toFixed(1)})
    }
  }
  return {named: matches.length, matches, legend: Object.keys(legend).length, residual: reg.residual, used: reg.used, transform: reg.transform}
}
