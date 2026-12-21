import {mkdir,readFile,writeFile,rename,stat} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const cache=path.join(root,'data','generator-cache')
const headers={'User-Agent':'CampusForge/4 (https://github.com/Mythnocode/CampusForge)'}
export const key=s=>createHash('sha256').update(s).digest('hex').slice(0,20)
export const stats={hits:0,downloads:0}
export async function cached(id,load,days=14){
 const f=cache+'/'+key(id)+'.json'
 await mkdir(cache,{recursive:true})
 let saved
 try{
  saved=JSON.parse(await readFile(f,'utf8'))
  if(Date.now()-(await stat(f)).mtimeMs<days*86400000){stats.hits++;return saved}
 }catch{}
 let value
 try{value=await load()}catch(err){
  if(!saved)throw err
  stats.stale=true;return saved
 }
 const tmp=f+'.'+process.pid
 await writeFile(tmp,JSON.stringify(value));await rename(tmp,f)
 return value
}
async function download(url,ms=9000){
 stats.downloads++
 const r=await fetch(url,{headers,signal:AbortSignal.timeout(ms)})
 if(!r.ok)throw Error('地图服务 HTTP '+r.status)
 const b=await r.arrayBuffer()
 if(b.byteLength>24000000)throw Error('数据量过大')
 return new Uint8Array(b)
}
const json=async(url,ms)=>JSON.parse(new TextDecoder().decode(await download(url,ms)))
export const norm=s=>s.normalize('NFKC').replace(/[\s()·，,。-]/g,'').replace(/^西工程大(?=.+校区)/,'西安工程大学').toLowerCase()
export const area=r=>Math.abs(r.reduce((s,[x,y],i)=>{const [u,v]=r[(i+1)%r.length];return s+x*v-u*y},0))/2
export async function locate(name){
 const rows=await searchPlaces(name)
 const hits=rows.filter(o=>norm(o.name||'')===norm(name)&&['Polygon','MultiPolygon'].includes(o.geojson?.type))
 if(hits.length!==1)throw Error('无法唯一确认校界，未创建地图。可用 campus_generate 指定 boundary。候选：'+rows.slice(0,4).map(o=>o.display_name).join(' / '))
 const o=hits[0],g=o.geojson
 const rings=g.type==='Polygon'?[g.coordinates[0]]:g.coordinates.map(p=>p[0])
 return {ring:rings.sort((a,b)=>area(b)-area(a))[0],parts:rings.length,source:'https://www.openstreetmap.org/'+o.osm_type+'/'+o.osm_id}
}
export async function searchPlaces(name){
 const host=process.env.XPU_GEOCODER||'https://nominatim.openstreetmap.org/search'
 const query=host+'?format=jsonv2&polygon_geojson=1&limit=8&q='+encodeURIComponent(name)
 const rows=await cached(query,async()=>{
  const lock=cache+'/geocoder.time'
  const prev=await readFile(lock,'utf8').catch(()=>0)
  await new Promise(done=>setTimeout(done,Math.min(1100,Math.max(0,+prev+1100-Date.now()))))
  await writeFile(lock,String(Date.now()))
  const data=await json(query)
  if(!Array.isArray(data))throw Error('地名检索服务异常')
  return data
 })
 return rows
}
export function bounds(ring){
 const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1])
 return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]
}
async function tiles([w,s,e,n]){
 const {VectorTile}=await import('@mapbox/vector-tile')
 const Pbf=(await import('pbf')).default
 const catalog=await cached('ofm-v1',()=>json('https://tiles.openfreemap.org/planet'),1)
 const pattern=catalog.tiles[0]
 if(!pattern.startsWith('https://tiles.openfreemap.org/'))throw Error('无效矢量服务地址')
 const x=lon=>Math.floor((lon+180)/360*16384)
 const y=lat=>Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*8192)
 const work=[]
 for(let i=x(w);i<=x(e);i++)for(let j=y(n);j<=y(s);j++)work.push([i,j])
 if(work.length>12)throw Error('校区范围过大，请分区')
 const rows=[]
 async function worker(){
  while(work.length){
   const [a,b]=work.shift()
   const url=pattern.replace('{z}',14).replace('{x}',a).replace('{y}',b)
   const data=await cached('tile-v2'+url,async()=>{
    const layers=new VectorTile(new Pbf(await download(url))).layers
    const result=[]
    for(const layer of ['building','poi','transportation','water']){
     const l=layers[layer]
     for(let i=0;i<(l?.length||0);i++){
      const feature=l.feature(i)
      const {properties:p,geometry:g}=feature.toGeoJSON(a,b,14)
      const name=p['name:zh']||p.name
      if(layer==='poi'&&!name)continue
      const parts=g.type.startsWith('Multi')?g.coordinates:[g.coordinates]
      for(const part of parts){
       const points=feature.type===3?part[0]:feature.type===1?[part]:part
       const tags=layer==='building'?{building:'yes',height:p.render_height}:layer==='transportation'?{highway:p.subclass||p.class,access:p.access,bridge:p.brunnel}:layer==='poi'?{poi:p.class||'poi'}:{natural:'water'}
       result.push({id:feature.id,points,tags:{...tags,name}})
      }
     }
    }
    return result
   })
   rows.push(...data)
  }
 }
 await Promise.all([worker(),worker(),worker()])
 return rows.sort((a,b)=>(a.id||0)-(b.id||0)||b.points.length-a.points.length)
}
export async function features(ring,{fresh=false}={}){
 const [w,s,e,n]=bounds(ring)
 if(!(e>w&&n>s&&e-w<.06&&n-s<.06&&s>-82&&n<82&&w>=-180&&e<=180))throw Error('校界须为小范围 WGS84 校园多边形')
 const host=process.env.XPU_OVERPASS||'https://overpass.private.coffee/api/interpreter'
 const q='[out:json][timeout:12][bbox:'+[s,w,n,e].map(x=>x.toFixed(7)).join(',')+'];(way[building];way[highway];way[leisure];way[natural=water];node[barrier=gate];node[amenity][name];);out geom;'
 return cached('osm-v4'+host+q,async()=>{
  try{
   const data=await json(host+'?data='+encodeURIComponent(q),5000)
   if(data.remark||!data.elements?.some(f=>f.tags?.building))throw Error('无有效建筑')
   return {source:'OpenStreetMap / Overpass',rows:data.elements.map(o=>({id:o.id,tags:o.tags,points:(o.geometry||[o]).map(p=>[p.lon,p.lat])}))}
  }catch{
   return {source:'OpenFreeMap / OpenMapTiles',rows:await tiles([w,s,e,n])}
  }
 },fresh?0:14)
}
