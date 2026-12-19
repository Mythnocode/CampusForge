// One-way import from the original offline map. Run from the project root.
import fs from 'node:fs'
import vm from 'node:vm'
const html=fs.readFileSync('index.html','utf8')
const D=JSON.parse(html.split('const D=').at(-1).split(',T=THREE')[0])
const raw=html.slice(html.indexOf('const [lengths,access]'),html.indexOf('const planner='))
const {nodes,ports,graph,dijkstra}=vm.runInNewContext(raw+'\n;({nodes,ports,graph,dijkstra})',{roads:D.roads})
const places=[...D.sites,{name:'七星大道大树',cat:'地标'}]
const names=[...new Set(D.roads.map(r=>r.name))].filter(n=>!['校园支路','校门通道'].includes(n))
const edges=graph.flatMap((adj,i)=>adj.filter(e=>i<e.to).map(e=>[i,e.to,e.cost,e.name]))
const rows=[[nodes.length,edges.length,places.length,names.length],...nodes,...edges,
 ...places.map((p,i)=>[ports[i],p.name,p.cat]),...names.map(n=>[-1,n,'道路'])]
fs.writeFileSync('data/campus.tsv',rows.map(row=>row.join('\t')).join('\n')+'\n')
fs.writeFileSync('web/src/map.json',JSON.stringify(D))
console.log(rows[0],places.map(p=>p.name))
if(process.argv.includes('--reference')){
 const matrix=ports.map(a=>ports.map(b=>dijkstra(a,b)?.meters??-1))
 fs.writeFileSync('build/reference.txt',matrix.flat().join('\n'))
}
