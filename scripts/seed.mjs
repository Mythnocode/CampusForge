// Refit the drawing to the paired WGS84 road vertices. This is an approximate
// registration, not a survey. Never overwrite a live SQLite database here.
import fs from 'node:fs'
const read=p=>JSON.parse(fs.readFileSync(p))
const map=read('web/src/map.json')
const features=read('临潼校区.geojson').features.filter(f=>f.geometry.type==='LineString')
const origin=[109.181,34.366]
const lat=origin[1]*Math.PI/180
const units=[111320*Math.cos(lat),111132-560*Math.cos(2*lat)]
const pairs=map.roads.flatMap(({p},i)=>p.map(([x,z],j)=>{
 const [lon,lat]=features[i].geometry.coordinates[j]
 return [x,z,1,(lon-origin[0])*units[0],(lat-origin[1])*units[1]]
}))
const matrix=[0,1,2].map(i=>[0,1,2,3,4].map(j=>pairs.reduce((s,r)=>s+r[i]*r[j],0)))
for(let i=0;i<3;i++){
 matrix[i]=matrix[i].map(n=>n/matrix[i][i])
 for(let j=0;j<3;j++)if(i!==j)matrix[j]=matrix[j].map((n,k)=>n-matrix[j][i]*matrix[i][k])
}
const affine=[3,4].map(i=>matrix.map(r=>r[i]))
const local=([x,z])=>affine.map(([a,b,c])=>+(a*x+b*z+c).toFixed(6))
console.log(affine,'rms',Math.sqrt(pairs.reduce((s,r)=>s+local(r).reduce((a,v,i)=>a+(v-r[i+3])**2,0),0)/pairs.length))
const rows=fs.readFileSync('data/campus.tsv','utf8').trim().split(/\r?\n/).map(r=>r.split('\t'))
const [n,e]=rows.shift().map(Number)
const nodes=rows.splice(0,n).map(local)
const roads=rows.splice(0,e).map(([a,b,c,name],i)=>({id:i+1,name,a:nodes[a],b:nodes[b],meters:+c,width:map.roads.find(r=>r.name===name)?.w||5}))
const buildings=[...map.sites,{id:44,name:'七星大道大树',cat:'地标',h:22.6,p:[[[473,572],[484,572],[484,584],[473,584]]]}].map(({id,name,cat,h,p},i)=>{
 const points=p.flat(),axes=[0,1].map(i=>points.map(pt=>pt[i])),min=axes.map(a=>Math.min(...a)),max=axes.map(a=>Math.max(...a))
 const [east,north]=local(min.map((v,j)=>(v+max[j])/2))
 return {id,name,category:cat,east,north,width:Math.max(1,(max[0]-min[0])*Math.abs(affine[0][0])),depth:Math.max(1,(max[1]-min[1])*affine[1][1]),height:h||.1,yaw:0,base:id,entrance:nodes[rows[i][0]],footprint:p.map(poly=>poly.map(point=>local(point).map((v,j)=>+(v-[east,north][j]).toFixed(6))))}
})
fs.writeFileSync('data/lintong.json',JSON.stringify({id:'lintong',name:'西安工程大学临潼校区',origin,affine,boundary:map.border.map(local),buildings,roads,decor:[],environment:{},nextBuilding:45,nextRoad:356,nextDecor:1}))
