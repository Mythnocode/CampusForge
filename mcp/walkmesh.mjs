// Rasterize the campus once. A weighted flood from the central walkable area
// favours mapped paths. Keep only branches serving entrances, then string-pull
// each chain with the same conservative obstacle mask.
import {bbox,pointInRing,dist,round} from './geom.mjs'
export function walkmesh(buildings,boundary,paths,waters=[],gates=[]){
 const box=bbox(boundary),step=Math.max(2,Math.ceil(Math.max(box.width,box.height)/650))
 const w=Math.ceil(box.width/step)+5,h=Math.ceil(box.height/step)+5,N=w*h
 const point=i=>[box.minX+(i%w-2)*step,box.minY+(Math.floor(i/w)-2)*step]
 const cell=([x,y])=>Math.round((x-box.minX)/step)+2+w*(Math.round((y-box.minY)/step)+2)
 const blocked=new Uint8Array(N),known=new Uint16Array(N)
 for(let i=0;i<N;i++)blocked[i]=+!pointInRing(point(i),boundary)
 function sample(a,b,mark){
  const n=Math.max(1,Math.ceil(dist(a,b)*4/step))
  for(let j=0;j<=n;j++){
   const i=cell([a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n])
   if(mark)mark(i)
   else if(blocked[i])return false
  }
  return true
 }
 function mask(r){
  const b=bbox(r)
  for(let i=cell([b.minX,b.minY]);i<=cell([b.minX,b.maxY]);i+=w)
   for(let j=i;j<=i+Math.ceil(b.width/step);j++)if(pointInRing(point(j),r))blocked[j]=1
  r.forEach((p,j)=>sample(p,r[(j+1)%r.length],i=>{blocked[i]=1}))
 }
 boundary.forEach((p,j)=>sample(p,boundary[(j+1)%boundary.length],i=>{blocked[i]=1}))
 for(const b of buildings)for(const r of b._rings||[])mask(r)
 for(const o of waters)mask(Array.from({length:24},(_,j)=>[o.east+Math.cos(j*Math.PI/12)*o.size/2,o.north+Math.sin(j*Math.PI/12)*o.size/2]))
 paths.forEach(({points},k)=>points.slice(1).forEach((p,j)=>sample(points[j],p,i=>{known[i]=k+1})))
 const adj=[1,-1,w,-w],seen=new Uint8Array(N)
 let largest=[]
 for(let i=0;i<N;i++)if(!blocked[i]&&!seen[i]){
  const q=[i];seen[i]=1
  for(let j=0;j<q.length;j++)for(const d of adj){
   const k=q[j]+d
   if(!seen[k]&&!blocked[k]){seen[k]=1;q.push(k)}
  }
  if(q.length>largest.length)largest=q
 }
 if(largest.length<10)throw Error('校界内可通行空间不足')
 const center=[box.cx,box.cy]
 let root=largest[0],best=Infinity
 for(const i of largest){
  const d=dist(center,point(i))+(known[i]?0:25)
  if(d<best){best=d;root=i}
 }
 // Dial's shortest path algorithm with small integer costs.
 const cost=new Int32Array(N).fill(2147483647),prev=new Int32Array(N).fill(-1)
 const buckets=[[root]];cost[root]=0
 for(let t=0;t<buckets.length;t++)for(const i of buckets[t]||[]){
  if(cost[i]!==t)continue
  for(const d of adj){
   const j=i+d
   if(blocked[j])continue
   const c=t+(known[j]?2:5)+(i-prev[i]===d?0:1)
   if(c<cost[j]){cost[j]=c;prev[j]=i;(buckets[c]??=[]).push(j)}
  }
 }
 const used=new Set([root]),ends=new Set([root]),children=new Uint8Array(N)
 let distant=0
 for(const b of [...buildings,...gates]){
  const p=[b.east,b.north],c=cell(p)
  let hit=-1,score=Infinity
  for(let r=0;r<Math.max(w,h)&&r*step<=score+step;r++){
   for(let x=-r;x<=r;x++)for(const k of [c+x-r*w,c+x+r*w,c-r+x*w,c+r+x*w]){
    if(!(cost[k]<2147483647)||ends.has(k))continue
    const s=dist(p,point(k))+(known[k]?0:step*2)
    if(s<score){hit=k;score=s}
   }
  }
  if(hit<0)throw Error('无法接入可通行路网')
  b.entrance=round(point(hit),3)
  if(dist(b.entrance,p)>Math.hypot(b.width||0,b.depth||0)/2+20)distant++
  ends.add(hit)
  while(!used.has(hit)){used.add(hit);hit=prev[hit];children[hit]++}
 }
 const roads=[]
 for(const start of used){
  if(start===root||children[start]===1&&!ends.has(start))continue
  const chain=[start]
  let j=prev[start]
  while(!ends.has(j)&&children[j]===1){chain.push(j);j=prev[j]}
  chain.push(j)
  const points=[round(point(start),3)]
  let length=0
  for(let a=0;a<chain.length-1;){
   let b=chain.length-1
   while(b>a+1&&!sample(point(chain[a]),point(chain[b])))b--
   const p=round(point(chain[b]),3)
   length+=dist(points.at(-1),p);points.push(p);a=b
  }
  const mapped=paths[known[chain[Math.floor(chain.length/2)]]-1]
  roads.push({points,length,width:Math.min(3,step),name:mapped?.name||'校内步道',estimated:true})
 }
 // Add short cross-links where branches would otherwise require a long detour.
 const junctions=[...used].filter(i=>ends.has(i)||children[i]>1)
 const paired=new Set()
 let budget=Math.min(90,Math.floor((1250-roads.reduce((s,r)=>s+r.points.length-1,0))/4))
 for(const i of junctions){
  if(budget<=0)break
  if(paired.has(i))continue
  const a=point(i)
  const candidates=junctions.map(j=>[j,dist(a,point(j))]).filter(([j,d])=>!paired.has(j)&&d>=step*2&&d<85).sort((l,r)=>l[1]-r[1])
  for(const [j,d] of candidates){
   const b=point(j)
   if(!sample(a,b))continue
   const ancestors=new Map()
   for(let u=i,k=0;u>=0;u=prev[u])ancestors.set(u,k++)
   let v=j,k=0
   while(!ancestors.has(v)){v=prev[v];k++}
   if((k+ancestors.get(v))*step<2.1*d+15)continue
   roads.push({points:[round(a,3),round(b,3)],length:d,width:Math.min(step,3),name:'校内连道',estimated:true})
   paired.add(i);paired.add(j);budget--;break
  }
 }
 return {roads,distant,step}
}