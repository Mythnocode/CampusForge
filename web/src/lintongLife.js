import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const stone='#fff1d7',slate='#8194af',metal='#b9cedb',glass='#567e9c',step='#c2b4a8'
const unit=new T.BoxGeometry()
export function model(wall){
 const root=new T.Group(),batches=new Map(),solids=new Map()
 function box(c,x,y,z,w,h,d,angle=0){
  const matrix=new T.Matrix4()
  if(typeof angle==='number')matrix.makeRotationY(angle)
  else matrix.makeRotationFromQuaternion(angle)
  matrix.scale(new T.Vector3(w,h,d))
  matrix.setPosition(x,y,z)
  if(!batches.has(c))batches.set(c,[])
  batches.get(c).push(matrix)
 }
 function solid(c,ring,y,height){
  const shape=new T.Shape(ring.map(([x,z])=>new T.Vector2(x,-z)))
  const geo=new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,y,0)
  if(!solids.has(c))solids.set(c,[])
  solids.get(c).push(geo)
 }
 function attach(o,c,outline){
  o.userData={outline,wall:c===wall,glass:c===glass}
  o.receiveShadow=true;o.castShadow=outline
  root.add(o)
 }
 function finish(){
  for(const [c,gs] of solids){
   const geo=mergeGeometries(gs)
   gs.forEach(g=>g.dispose())
   attach(new T.Mesh(geo,new T.MeshStandardMaterial({color:c})),c,true)
  }
  for(const [c,ms] of batches){
   const part=new T.InstancedMesh(unit.clone(),new T.MeshStandardMaterial({color:c}),ms.length)
   ms.forEach((m,i)=>part.setMatrixAt(i,m))
   attach(part,c,false)
  }
  return root
 }
 function beam(c,a,b,width,depth=width){
  const v=new T.Vector3(...b).sub(new T.Vector3(...a))
  const length=v.length()
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize())
  box(c,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,width,length,depth,q)
 }
 return {box,solid,finish,beam,root}
}

// West elevation and end bays, XPU Construction Office views 1754 & 1755.
export function sportsHall(b){
 const brick=b.color||'#c17659',steel='#445878'
 const {box,solid,finish}=model(brick)
 const rect=(x,z,w,d)=>[[x-w,z-d],[x+w,z-d],[x+w,z+d],[x-w,z+d]]
 solid(step,rect(0,0,40,68),0,.56)
 solid(brick,rect(1,0,31,62),.56,15.6)
 solid(slate,rect(1,0,30.2,61.2),16.16,.24)
 // The long facade bows out over a recessed ground-floor colonnade.
 const bow=t=>[-33-4.5*(1-t*t),12+t*31]
 const arc=Array.from({length:25},(_,i)=>bow(i/12-1))
 solid(glass,[...arc,[-29,43],[-29,-19]],5.78,10.85)
 solid(metal,[...arc.map(([x,z])=>[x-1.3,z]),[31,43],[31,-19]],16.63,.37)
 for(const [x,z] of arc)box(steel,x-.34,11.1,z,1.05,10.85,.35)
 for(let i=0;i<6;i++)box(stone,5,17.13,-12+i*9.4,11,.26,1.25)
 for(const [z,d] of [[-40.5,41],[52.5,18]]){
  box(glass,-31.6,7.1,z,4.6,2.6,d)
  solid(brick,rect(-31.55,z,2.6,d/2),8.4,6.6)
  for(let i=-1;i<=1;i++)box(stone,-34.2,11+i*.8,z+i*d*.24,.16,.44,1.3)
 }
 for(const side of [-1,1]){
  const z=side*62
  box(glass,0,8.3,z,20,15.6,.52)
  for(let i=-4;i<=4;i++)box(steel,i*2.3,8.3,z+side*.32,.36,15.6,.5)
  for(const x of [-20,20]){
   box(stone,x,8.3,z,10,15.5,.62)
   box(steel,x,8.4,z+side*.35,.67,15.6,.24)
   box(brick,x,3,z+side*5,8,5.4,1.6)
  }
  box(brick,0,15.1,z,62,2.65,1.3)
  box(stone,0,5.5,z+side*3,79,.4,6.2)
  for(let x=-36;x<38;x+=5)box(stone,x,2.98,z+side*5.65,.68,5,.68)
  box(brick,-37,3,side*66,6,5.6,4)
  box(stone,-34.5,5.55,side*63,11,.45,8)
 }
 for(const side of [-1,1]){
  const x=side*39
  box(stone,x,5.6,0,1.2,.5,131)
  box(stone,x-side*3,5.6,12,6,.5,62)
  for(let i=-62;i<=62;i+=2){
   if(i< -19||i>43)box(stone,x-side*3,5.57,i,6,.38,.56)
   if(i%6===0&&Math.abs(i-12)>8)box(stone,x,2.98,i,.74,5,.78)
  }
  for(let k=-5;k<=5;k++)box(glass,side<0?-30.13:32.13,2.85,k*10,8.7,4.3,.35,Math.PI/2)
 }
 for(let k=0;k<4;k++)box(step,-40-k*.49,.48-k*.12,12,.55,.18,21)
 return finish()
}

// Use the edge nearest the existing entrance, even on concave residential wings.
function wallsOf(b){
 const walls=[]
 const yaw=b.yaw*Math.PI/180,ex=b.entrance[0]-b.east,ey=b.entrance[1]-b.north
 const east=ex*Math.cos(yaw)-ey*Math.sin(yaw),north=ex*Math.sin(yaw)+ey*Math.cos(yaw)
 for(const ring of b.footprint){
  const sign=T.ShapeUtils.isClockWise(ring.map(p=>new T.Vector2(...p)))?-1:1
  for(let i=0;i<ring.length;i++){
   const [x,y]=ring[i],[a,c]=ring[(i+1)%ring.length],length=Math.hypot(a-x,c-y)
   if(length<.5)continue
   const dx=(a-x)/length,dy=(c-y)/length,nx=sign*dy,ny=-sign*dx
   const center=length/2,margin=Math.min(center,5)
   const u=T.MathUtils.clamp((east-x)*dx+(north-y)*dy,margin,length-margin)
   const dist=Math.hypot(east-x-u*dx,north-y-u*dy)+(length<9?20:0)
   walls.push({x,y,dx,dy,nx,ny,length,u,dist})
  }
 }
 return walls.sort((a,b)=>a.dist-b.dist)
}

function numberPlate(root,number,edge,at,height){
 const cv=document.createElement('canvas');cv.width=cv.height=128
 const ctx=cv.getContext('2d')
 ctx.beginPath();ctx.moveTo(64,1);ctx.lineTo(127,64);ctx.lineTo(64,127);ctx.lineTo(1,64);ctx.closePath()
 ctx.fillStyle='#544536';ctx.fill()
 ctx.lineWidth=5;ctx.strokeStyle='#eac382';ctx.stroke()
 ctx.fillStyle='#ffedbb';ctx.textAlign='center';ctx.font='bold 67px serif';ctx.fillText(number,64,85)
 const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace
 const plate=new T.Mesh(new T.PlaneGeometry(1.26,1.26),new T.MeshBasicMaterial({map,alphaTest:.4}))
 const {x,y,dx,dy,nx,ny}=edge
 plate.position.set(x+dx*at+nx*.32,height,-y-dy*at-ny*.32)
 plate.rotation.y=Math.atan2(nx,-ny)
 root.add(plate)
}

// Dormitory entrance reference: guanlixy.xpu.edu.cn/info/1121/14699.htm.
// Dining hall is based on the construction office's design, not an as-built survey.
export function lifeBlock(b){
 const dorm=b.id>=20&&b.id<=28,food=b.id===19,workshop=b.id===13
 const brick=b.color||(dorm?'#e3a382':food?'#bf7451':workshop?'#ca8063':'#e0ac8c')
 const {box,solid,finish}=model(brick)
 const h=b.height,floors=dorm?6:food?3:workshop?5:b.id===16?5:6
 const level=h/floors,roof=dorm?'#db8e7b':slate
 const walls=wallsOf(b)
 const stairEdges=walls.filter(e=>e.length>36&&Math.abs(e.ny)>.94).sort((a,b)=>b.length-a.length).slice(0,2)
 for(const ring of b.footprint){
  const outline=ring.map(([x,y])=>[x,-y])
  solid(brick,outline,0,h-.45)
  solid(roof,outline,h-.45,.45)
 }
 for(const edge of walls){
  const {x,y,dx,dy,nx,ny,u,length:l}=edge,mid=l/2,angle=Math.atan2(dy,dx)
  const entry=edge===walls[0]
  const span=Math.min(l-1,dorm?6.2:food?l*.56:workshop?l*.59:11)
  const door=T.MathUtils.clamp(u,span/2+.45,l-span/2-.45)
  const part=(color,t,v,w,d,depth,offset)=>
   box(color,x+dx*t+nx*offset,v,-y-dy*t-ny*offset,w,d,depth,angle)
  part(stone,mid,h-.52,l+.09,.28,.56,.18)
  part(step,mid,.31,l,.61,.18,.04)
  if(dorm||food){
   part(dorm?'#c77a66':stone,mid,h+.13,l,.32,.3,-.14)
   if(stairEdges.includes(edge)){
    const t=l*(edge===stairEdges[0] ? .32 : .65)
    part(brick,t,h+.68,5.6,1.46,3.9,-4.8)
    part(stone,t,h+1.47,5.95,.2,4.19,-4.8)
    part(slate,t,h+.78,3.88,.51,.11,-2.8)
    if(dorm)for(const side of [-1,1]){
     part(metal,t+side*6,h+.32,4.6,.5,1.8,-4.7)
     part(slate,t+side*6,h+.61,4.6,.12,1.8,-4.7)
    }
   }
  }
  if(l<4)continue
  for(let f=1;f<floors;f++){
   part(stone,mid,f*level,l,dorm?.43:.14,.18,.074)
   if(food)part(stone,mid,f*level+.41,l,.075,.19,.08)
  }
  const count=Math.max(1,Math.floor(l/(food?6.5:workshop?3.8:3.55))),bay=l/count
  if(food&&l>18){
   for(const s of [-1,1]){
    const t=mid+s*(mid-2.25)
    part(brick,t,h*.525,4.5,h*1.05,1.14,.53)
    part(glass,t,h*.5,1.42,h*.86,.14,1.16)
    for(let k=1;k<10;k++)part(stone,t,h*k/10,1.43,.064,.13,1.26)
   }
   part(stone,mid,h+.84,l-4,.27,.31,.07)
   for(let j=1;j<count;j++)part(stone,bay*j,h+.33,.23,1.03,.28,.07)
  }
  for(let j=0;j<count;j++){
   const t=bay*(j+.5)
   if(food&&l>18&&(j===0||j===count-1))continue
   if(dorm&&l>=19&&j%6===1&&(!entry||Math.abs(t-door)>span/2+bay*.5)){
    part(stone,t,h*.49,bay*.88,h*.98,.31,.19)
    for(let k=1;k<floors;k++){
     part(glass,t,k*level,bay*.57,level*.59,.14,.42)
     part(metal,t,k*level,.093,level*.59,.12,.54)
    }
    continue
   }
   if(food){
    part(glass,t,level*1.93,1.91,level*1.65,.28,.25)
    part(slate,t,level*1.93,.12,level*1.65,.14,.47)
    for(let k=0;k<7;k++)part(metal,t,level*(1.21+k*.24),1.95,.09,.11,.45)
   }
   for(let f=0;f<(food?1:floors);f++){
    if(entry&&f===0&&Math.abs(t-door)<span/2+bay*.31)continue
    const v=(f+.515)*level,w=bay*(dorm?.58:food?.78:.75),d=level*(food?.72:.54)
    part(glass,t,v,w,d,.14,.14)
    part(stone,t,v-d/2,w+.17,.115,.38,.19)
    part(metal,t,v,.095,d,.076,.24)
    if(!dorm)part(metal,t,v+d*.21,w,.073,.085,.25)
    if(dorm&&j%4===2&&f>0){
     part(stone,t+w*.5+.36,v-.46,.62,.46,.41,.29)
     part(slate,t+w*.5+.36,v-.46,.38,.27,.1,.51)
    }
   }
  }
  if(workshop&&entry){
   part(brick,door,h*.61,span+2.3,h*.8,.81,.66)
   for(let row=1;row<5;row++){
    const cols=row===4?6:9
    for(let col=0;col<cols;col++){
     const t=door+span*((col+.5)/cols-.5)
     part(glass,t,level*(row+.47),span/cols*(row===4?.95:.62),level*.59,.18,1.13)
    }
   }
  }
  if(!entry||span<3)continue
  part(glass,door,level*.47,span,level*.87,.2,.14)
  for(let j=0;j<=4;j++)part(stone,door+span*(j/4-.5),level*.46,.16,level*.89,.24,.31)
  const top=level*.91
  part(dorm?metal:slate,door,top,span+1.3,.2,3,1.47)
  for(let k=0;k<=6;k++)part(stone,door+(span+1)*(k/6-.5),top-.16,.108,.14,3.1,1.52)
  if(!dorm)for(let k=0;k<=4;k++)part(stone,door+span*(k/4-.5),top/2,.43,top,.46,2.52)
  for(let i=0;i<5;i++)part(step,door,.076+i*.15,span+1,.16,4-i*.42,2-i*.21)
 }
 if(workshop)for(const [x,y] of [[-12,6],[11,-7]])box(brick,x,h+.84,y,6,1.68,5)
 const root=finish()
 if(dorm&&walls.length)numberPlate(root,b.id-19,walls[0],walls[0].u-3.61,level*.64)
 return root
}