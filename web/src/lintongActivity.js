import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// https://zsb.xpu.edu.cn/info/1074/1231.htm – front as seen from the plaza.
// The rear volumes follow the existing site plan, not a measured survey.
export function activityCenter(wall='#c37050'){
 const root=new T.Group(),buckets=new Map()
 const cream='#ffebc6',dark='#38617b',cap='#879db8',vermilion='#bd493e'
 function place(c,g,x,y,z){
  if(!buckets.has(c))buckets.set(c,[])
  buckets.get(c).push(g.translate(-x,y,-z))
 }
 function box(c,x,y,z,w,h,d,r=0){
  place(c,new T.BoxGeometry(w,h,d).rotateY(r),x,y,z)
 }
 function drum(c,x,z,base,h,r,top=r){
  place(c,new T.CylinderGeometry(top,r,h,48),x,base+h/2,z)
 }
 // Rear auditorium and side wall.
 const shape=new T.Shape([[-26,15],[-26,-9],[-20,-25],[-6,-37],[4,-28],[15,-26],[26,-13],[26,3],[16,12]]
  .map(([x,z])=>new T.Vector2(-x,z)))
 for(const [color,y,h] of [[wall,0,10],[cap,10,.65]]){
  place(color,new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false}).rotateX(-Math.PI/2),0,y,0)
 }
 for(let i=0;i<6;i++)box(cream,-26.2,5,11-i*3.6,.5,10,.45)
 // Front curtain wall, angled towards the central pedestrian avenue.
 const angle=.27
 function along(c,x,y,z,w,h,d){
  box(c,x*Math.cos(angle)+z*Math.sin(angle),y,16-x*Math.sin(angle)+z*Math.cos(angle),w,h,d,angle)
 }
 along(dark,0,5.6,0,46,11.2,5)
 for(let k=0;k<9;k++)along(cream,0,1.1+k*1.22,2.59,46,.12,.26)
 for(let k=-10;k<=10;k++)along(cap,k*2,5.6,2.58,.08,11,.16)
 along(cream,0,11.36,0,47,.53,6.1)
 along(cream,-24,7,1,1,14,10)
 for(const x of [-20,2]){
  along(cream,x,3.75,4,8,.36,4)
  for(let k=-2;k<=2;k++)along(cream,x+k*1.3,1.8,2.85,.14,3.6,.17)
 }
 for(let i=0;i<8;i++)along('#c4ad98',1,.09+i*.18,9-i*.48,17,.18,.52)
 along('#c4ad98',1,.72,3.9,17,1.44,3.1)
 // Flared red and ivory drum, and the taller cylindrical sign tower.
 drum(vermilion,15,2,0,6,10,11)
 drum(cream,15,2,6,4.6,11,12.3)
 drum(dark,15,2,10.6,1,12.3,12.55)
 drum(cream,15,2,11.6,.85,12.55,13)
 drum(cap,15,2,12.45,.15,12.65)
 drum(wall,-12,22,0,17,6.7)
 drum(cap,-12,22,17,.28,6.78)
 box(dark,-8.1,8.2,27.38,1.13,14,.48,-.63)
 for(let i=0;i<10;i++)box(cream,-8.1,2+i*1.38,27.65,1.28,.1,.19,-.63)
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=1024
 const ctx=canvas.getContext('2d');ctx.font='bold 102px KaiTi, serif';ctx.fillStyle='#ffe198'
 Array.from('大学生活动中心').forEach((ch,i)=>ctx.fillText(ch,13,106+i*143))
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 const sign=new T.Mesh(new T.PlaneGeometry(1.58,12.64),new T.MeshBasicMaterial({map,alphaTest:.4}))
 sign.rotation.y=Math.PI;sign.position.set(12,9,-28.78);root.add(sign)
 for(const [color,geos] of buckets){
  const part=new T.Mesh(mergeGeometries(geos.map(g=>g.index?g.toNonIndexed():g)),new T.MeshStandardMaterial({color}))
  part.userData={glass:color===dark,wall:color===wall,outline:[wall,cap,vermilion].includes(color)}
  part.castShadow=part.receiveShadow=true
  root.add(part)
 }
 return root
}