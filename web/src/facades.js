import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import {currentHall,laboratory,library,elevation} from './jinhua'
const legacy=typeof location!=='undefined'&&new URLSearchParams(location.search).get('legacy')==='1'
// The 2013 university archive view predates the renovation. The original
// seven-storey block, penthouse and four-storey wings are documented here:
// https://www.xpu.edu.cn/info/1142/20798.htm
const hall={floors:7,pitch:3.7,glass:'#53616a',trim:'#bd8669',wall:'#f3dfb5',
 style:'piers',source:'https://xiaoyouhui.xpu.edu.cn/info/1043/1370.htm'}
export function photoStyle(b){
 if(!b||b.asset)return null
 if(b.facade)return b.facade
 if(b.osm?.includes('way/1265322882')&&b.footprint?.length===3)return legacy?hall:currentHall
 if(!legacy&&b.osm?.includes('way/1265323206'))return laboratory
 if(!legacy&&b.osm?.includes('way/1265323990'))return library
 return null
}
export const isHall=b=>[hall,currentHall].includes(photoStyle(b))

// Build repeated window bays and relief as one geometry per material.
export function detailedFacade(root,ring,h,style,floors,main){
 const buckets=new Map()
 function box(color,x,y,z,w,d,t,angle=0){
  const g=new T.BoxGeometry(w,d,t).rotateY(angle).translate(x,y,z)
  if(!buckets.has(color))buckets.set(color,[])
  buckets.get(color).push(g)
 }
 const sign=T.ShapeUtils.isClockWise(ring.map(p=>new T.Vector2(...p)))?-1:1
 const storey=h/floors
 let budget=1200
 for(let i=0;i<ring.length;i++){
  const [x,y]=ring[i],[a,b]=ring[(i+1)%ring.length],len=Math.hypot(a-x,b-y)
  if(len<.01)continue
  const dx=(a-x)/len,dy=(b-y)/len,angle=Math.atan2(dy,dx)
  const nx=sign*dy,ny=-sign*dx
  const count=Math.min(80,Math.floor(len/style.pitch+.18))
  const bay=len/count
  const piece=(color,u,v,w,d,t,offset)=>box(color,x+dx*u+nx*offset,v,-y-dy*u-ny*offset,w,d,t,angle)
  if([currentHall,laboratory,library].includes(style)){
   elevation(piece,len,h,style,floors,main,ny)
   continue
  }
  piece(style.trim,len/2,h-.17,len,.34,.42,.13)
  piece('#ad9984',len/2,.35,len,.7,.16,.065)
  if(!count)continue
  const entrance=main&&ny>.8&&len>16&&len<26
  for(let j=0;j<count&&budget>0;j++){
   const u=bay*(j+.5)
   if(style.style==='piers')piece(style.trim,bay*j,h/2,.32,h-.25,.35,.13)
   for(let f=0;f<floors&&budget-->0;f++){
    if(entrance&&f===0&&Math.abs(u-len/2)<9)continue
    const mid=(f+.52)*storey
    const width=bay*(style.style==='ribbon'?.96:.72)
    const height=storey*(style.style==='ribbon'?.69:.55)
    piece(style.glass,u,mid,width,height,.09,.065)
    if(count<38&&floors<12){
     piece('#aaa79d',u,mid,.055,height,.05,.14)
     piece('#aaa79d',u,mid+height*.19,width,.058,.05,.14)
     piece('#e8d9be',u,mid-height/2,width+.15,.095,.22,.12)
    }
   }
  }
  if(entrance){
   const mid=len/2
   for(let k=2;k<floors;k++)piece('#e7bf9e',mid,storey*k,len,.26,.28,.2)
   piece('#394e57',mid,storey*.51,16,storey,.2,.19)
   piece(style.trim,mid,storey*1.16,19,.48,3.1,1.46)
   for(let p=-8;p<=8;p+=4)piece('#ead9c2',mid+p,storey*.56,.44,storey*1.12,.5,2.36)
   for(let j=0;j<6;j++)piece('#9f463a',mid,.1+j*.19,14,.2,5.4-j*.55,(5.4-j*.55)/2)
   for(const s of [-1,1])piece('#eee2cd',mid+s*9,h/2,.6,h,.55,.21)
  }
 }
 if(main){
  const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1])
  const mid=(Math.min(...xs)+Math.max(...xs))/2,z=-(Math.min(...ys)+Math.max(...ys))/2
  box(style.wall,mid,h+storey/2,z,21,storey,11)
  box(style.trim,mid,h+storey,z,21.8,.35,11.8)
  for(const s of [-1,1])for(let j=-2;j<=2;j++)box(style.glass,mid+j*3.85,h+storey/2,z+s*5.54,3,storey*.55,.1)
 }
 for(const [color,parts] of buckets){
  const geo=mergeGeometries(parts)
  parts.forEach(g=>g.dispose())
  const o=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.8}))
  root.add(o)
 }
}