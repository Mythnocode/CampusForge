import * as T from 'three'
import {model} from './lintongLife'

const metal='#b9cedb',cream='#fff0d6',step='#c2b4a8',ash='#8897ac',glass='#567e9c',ink='#465671',slab='#c4b7a9',brick='#cd8062'
const rect=(x,z,w,d)=>[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]]
function label(root,text,x,y,z,w,h,vertical=false,color='#ffebae'){
 const cv=document.createElement('canvas')
 cv.width=vertical?128:128*text.length;cv.height=vertical?128*text.length:128
 const c=cv.getContext('2d')
 c.font='bold 102px KaiTi, serif';c.fillStyle=color;c.textAlign='center';c.textBaseline='middle'
 Array.from(text).forEach((ch,i)=>c.fillText(ch,vertical?64:64+i*128,vertical?64+i*128:64))
 const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace
 const o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,alphaTest:.35}))
 o.position.set(x,y,z);o.rotation.y=Math.PI/2;root.add(o)
}

// The east gate photo shows a stepped stone pylon. The smaller gate uses
// the staff compound proposal, whose final construction is unverified.
function gate(b){
 const east=b.id===2,stone=b.color||(east?'#a9a5a1':'#dbd9ce')
 const {box,solid,root,finish,beam}=model(stone)
 const half=east?17.6:11.15
 if(east){
  for(const [z,h,w,x] of [[-13,7,1.6,0],[-11.4,8.9,1.6,0],[-9.5,7.55,2.3,.62],[-7.9,5.95,1.1,0]]){
   solid(stone,rect(x,z,2.15,w),0,h)
   for(let y=1;y<h;y++)box('#888587',x+1.085,y,z,.04,.045,w-.04)
  }
  label(root,'西安工程大学',1.73,4.42,-9.5,1.22,5.56,true)
  box(ink,-1.5,1.68,-4.75,2.8,3.36,4.7)
  box(cream,-1.5,3.46,-4.75,3.25,.24,5.15)
  box(glass,-.06,2,-4.75,.1,1.5,3.98)
  for(const z of [-6,-4.75,-3.5])box(cream,.03,2,z,.08,1.56,.08)
  solid(stone,rect(0,14,2.2,2.3),0,3.8)
  for(const s of [-1,1])box(stone,0,.83,s*15.9,1.35,1.66,3.4)
 }else{
  solid(stone,rect(0,-7,2.3,2.5),0,6.1)
  box(ink,1.2,4.9,-7,.11,1.05,2.15)
  solid(ink,rect(-.5,7,3.5,3.7),0,3.45)
  box(glass,1.3,2,7,.12,1.5,3.1)
  box('#665f60',0,4.13,0,4.5,1.12,17.8)
  box(ash,0,4.77,0,4.75,.16,18)
  for(let z=-8;z<=8;z+=1.6)box(ink,2.27,4.13,z,.12,1.09,.085)
  for(const s of [-1,1])box(stone,0,.8,s*9.7,1.7,1.6,2.9)
 }
 // Retracted barriers leave the navigation centreline open.
 for(const s of [-1,1]){
  const z0=s*(east?10:5.3)
  for(let i=0;i<6;i++){
   const z=z0-s*i*.44
   box(ash,.36,.81,z,.13,1.62,.1)
   for(const t of [0,1])beam(cream,[.36,.22+t*1.1,z],[.36,1.32-t*1.1,z-s*.44],.084)
  }
  box('#67935f',1.5,.64,s*(half-1.65),1.1,1.21,3.1)
  for(let k=0;k<3;k++)box('#cfa268',1.9,.46,s*(2+k*.95),.23,.92,.23)
 }
 return finish()
}

function residences(b){
 const wall=b.color||'#ded3b8'
 const {box,solid,finish}=model(wall)
 for(const [i,ring] of b.footprint.entries()){
  const points=ring.map(([x,n])=>[x,-n])
  solid(wall,points,0,19.55)
  solid(i%3===0?'#8592a7':'#a28e89',points,19.55,.4)
  const sign=T.ShapeUtils.isClockWise(ring.map(p=>new T.Vector2(...p)))?-1:1
  for(let j=0;j<ring.length;j++){
   const [x,n]=ring[j],[a,c]=ring[(j+1)%ring.length]
   const length=Math.hypot(a-x,c-n),dx=(a-x)/length,dy=(c-n)/length
   const part=(color,t,y,w,h,d,offset)=>box(color,x+dx*t+sign*dy*offset,y,-n-dy*t+sign*dx*offset,w,h,d,Math.atan2(dy,dx))
   part(cream,length/2,19.45,length+.14,.39,.6,.1)
   part(slab,length/2,.48,length,.95,.26,.02)
   if(length<18){
    for(let k=0;k<6;k++)part(glass,length*.62,1.84+k*3.21,1.12,1.52,.16,.14)
    continue
   }
   const units=Math.max(2,Math.round(length/14)),span=length/units
   for(let k=0;k<units;k++){
    const t=span*(k+.5)
    if(j===0)part(wall,t,20.4,4.2,1.3,3.85,-4)
    const stair=sign*dx<0
    if(stair){
     part('#c2b6a2',t,9.7,3.3,19.36,1.05,.47)
     part(ink,t,1.49,2.2,2.94,.23,1.08)
     part(cream,t,3.13,3.6,.3,2.4,1.34)
    }
    for(let f=0;f<6;f++){
     const y=1.86+3.2*f
     if(stair&&f)part(glass,t,y-1.18,1.42,1.46,.17,1.09)
     for(const s of [-1,1]){
      const u=t+s*span*.28
      if(!stair){
       part('#e7dfce',u,y-.17,span*.41,2.96,1.53,.69)
       part(cream,u,y-1.35,span*.43,.24,1.8,.8)
      }
      part(glass,u,y,span*(stair?.22:.36),stair?1.68:1.91,.17,stair?.13:1.51)
      part(cream,u,y,.1,1.91,.1,stair?.25:1.64)
     }
    }
   }
  }
 }
 return finish()
}

// Campus-service buildings retain their existing footprints. Finishes are estimates.
function service(b){
 const clinic=b.id===29,bath=b.id===18,boiler=[38,40].includes(b.id),plant=b.id===37
 const wall=b.color||(clinic?'#ffefdc':bath?'#dcd6be':boiler?'#c78469':'#d8c4ac')
 const {box,solid,root,finish}=model(wall)
 const h=b.height,ring=b.footprint[0],roof=clinic?'#659c9b':bath?'#799eba':slab
 const pts=ring.map(([x,n])=>[x,-n])
 solid(wall,pts,0,h-.48);solid(roof,pts,h-.48,.48)
 const sign=T.ShapeUtils.isClockWise(ring.map(p=>new T.Vector2(...p)))?-1:1
 for(let i=0;i<ring.length;i++){
  const [x,n]=ring[i],[a,c]=ring[(i+1)%ring.length]
  const l=Math.hypot(a-x,c-n)
  if(l<2)continue
  const dx=(a-x)/l,dy=(c-n)/l,angle=Math.atan2(dy,dx)
  const part=(color,t,y,w,d,depth,r)=>box(color,x+dx*t+sign*dy*r,y,-n-dy*t+sign*dx*r,w,d,depth,angle)
  const front=dy*sign>.85&&x>0,door=front&&l>10
  const floors=clinic?3:bath?2:1,pitch=h/floors,count=Math.floor(l/(b.id===34?6:4))
  part(cream,l/2,h-.51,l,.21,.6,.19)
  part(roof,l/2,.38,l,.74,.28,.07)
  for(let f=0;f<floors;f++){
   if(f)part(cream,l/2,f*pitch,l,.25,.38,.1)
   for(let j=0;j<count;j++){
    const t=(j+.5)*l/count
    if(door&&!f&&Math.abs(t-l/2)<5)continue
    if(b.id===34&&Math.abs(dy)>.9&&j%3===1){
     part(ash,t,1.74,4.4,3.45,.16,.17)
     for(let k=1;k<=6;k++)part(cream,t,k*.5,4.4,.065,.13,.29)
    }else{
     const y=f*pitch+pitch*(clinic?.51:.68)
     part(bath?metal:glass,t,y,2.36,clinic?1.9:1.18,.17,.14)
     part(cream,t,y,.11,clinic?1.9:1.18,.1,.27)
    }
   }
  }
  if(door){
   part(ink,l/2,1.67,6.4,3.3,.21,.15)
   for(let k=-2;k<=2;k++)part(cream,l/2+k*1.55,1.67,.12,3.33,.18,.33)
   part(roof,l/2,3.58,9,.62,3.2,1.42)
   if(clinic||bath)label(root,clinic?'校医院':'学生浴室',x+dx*l/2+3.06,3.58,-n-dy*l/2,3,.56,false,'#ffffff')
   for(let k=0;k<3;k++)part(step,l/2,.08+k*.16,8,.17,3-k*.48,1.5-k*.24)
  }
 }
 if(boiler||plant)for(const x of [-4,4]){
  box(ash,x,h+.31,0,3.6,.64,4.4)
  for(let k=0;k<6;k++)box(ink,x,h+.67,-1.7+k*.65,3,.09,.23)
 }
 return finish()
}

// Distinct schematic markers only. The available site map verifies the
// names and footprints, but no photographs established the original forms.
function sculpture(b){
 const {root,finish}=model(b.color||brick)
 function piece(geo,color,y){
  const o=new T.Mesh(geo,new T.MeshStandardMaterial({color}))
  o.position.y=y;o.castShadow=o.receiveShadow=true;root.add(o)
  return o
 }
 piece(new T.CylinderGeometry(3.45,3.65,.28,48),slab,.14)
 piece(new T.CylinderGeometry(2.94,3.17,.29,48),cream,.42)
 piece(new T.CylinderGeometry(2.3,2.42,.66,32),ink,.89)
 piece(new T.CylinderGeometry(2.43,2.43,.13,32),'#d6ad6c',1.28)
 const up=b.id===42
 for(const s of [-1,1]){
  const path=(up?[[.21,1.29,0],[1.58,2.95,.26],[1.67,4.64,.63],[.83,6.04,.42],[.38,7.88,.04]]:
   [[.41,1.3,-.16],[2.17,2.4,.15],[2.2,4.5,.68],[.95,6.06,.68],[-1.22,5.83,.29]])
   .map(([x,y,z])=>new T.Vector3(x*s,y,z*s))
  const curve=new T.CatmullRomCurve3(path)
  const tube=new T.TubeGeometry(curve,32,.4,6,false)
  const pos=tube.attributes.position
  for(let i=0;i<=32;i++){
   const t=i/32,point=curve.getPointAt(t)
   for(let k=0;k<=6;k++){
    const j=i*7+k,v=new T.Vector3().fromBufferAttribute(pos,j).sub(point)
    v.multiplyScalar(up?1.5-1.41*t:1.13-.77*t).add(point)
    pos.setXYZ(j,v.x,v.y,v.z)
   }
  }
  tube.computeVertexNormals()
  const arch=piece(tube,b.color||(up?'#c65d3e':'#538885'),0)
  arch.userData.wall=true
 }
 piece(new T.IcosahedronGeometry(up?.68:.85,2),'#f1bc66',up?5.4:3.92)
 return finish()
}

export function facility(b){
 if(b.id===42||b.id===43)return sculpture(b)
 if(b.id===2||b.id===3)return gate(b)
 if(b.id===41)return residences(b)
 return service(b)
}