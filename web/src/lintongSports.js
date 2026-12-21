import * as T from 'three'
import {model} from './lintongLife'

const ink='#48566d',white='#fff6dc',steel='#596b85',cream='#e4dbc7',blue='#468ab5',red='#ce6756'
const rectangle=(x,z,w,d)=>[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]]

// One texture per type; all copies of a court share materials and geometry.
function surface(root,w,d,paint){
 const cv=document.createElement('canvas')
 cv.width=w>90?1024:512;cv.height=w>90?2048:1024
 const c=cv.getContext('2d')
 c.scale(cv.width/w,cv.height/d);c.translate(w/2,d/2)
 c.strokeStyle=white;c.lineWidth=.145
 const fill=(color,x,z,width,depth)=>{c.fillStyle=color;c.fillRect(x-width/2,z-depth/2,width,depth)}
 const arc=(x,z,r,a=0,b=2*Math.PI)=>{c.beginPath();c.arc(x,z,r,a,b);c.stroke()}
 paint(c,fill,arc)
 const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const ground=new T.Mesh(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map,roughness:.95}))
 ground.position.y=.12;ground.receiveShadow=true;root.add(ground)
}

function field(east,w,d){
 const {box,beam,solid,root,finish}=model('#bf8269')
 const L=d/2-41
 surface(root,w,d,(c,fill,arc)=>{
  fill('#98c587',0,0,w,d)
  for(let i=0;i<=8;i++){
   const r=w/2-1-i*1.24
   c.beginPath();c.roundRect(-r,-d/2+1+i*1.24,2*r,d-2-i*2.48,r)
   c.fillStyle=i===8?'#90c88a':'#d97969';c.fill();c.stroke()
  }
  for(let i=0;i<12;i++)fill(i%2?'#80b884':'#71b294',0,-L+(i+.5)*L/6,65,L/6)
  c.lineWidth=.32;c.strokeRect(-32.5,-L,65,2*L)
  fill(white,0,0,65,.29);arc(0,0,9.15)
  for(const s of [-1,1]){
   c.strokeRect(-20,s*L,40,-s*16.5);c.strokeRect(-9.15,s*L,18.3,-s*5.5)
   fill(white,s*(w/2-6),8,10,.23)
   for(let i=0;i<8;i++)fill(white,s*(w/2-1.57-i*1.24),11+i*1.6,1,.15)
  }
 })
 for(const s of [-1,1]){
  const z=s*L
  box(white,0,2.61,z,7.48,.16,.16)
  for(const x of [-3.66,3.66]){
   box(white,x,1.36,z,.16,2.54,.16)
   beam(white,[x,2.61,z],[x,.15,z+2*s],.11)
  }
  for(let i=-5;i<=5;i++)beam('#e8ece1',[i*.65,2.58,z],[i*.65,.16,z+2*s],.042)
  for(const end of [-1,1]){
   const x=s*(w/2-4),tz=end*(d/2-18)
   box(steel,x,10,tz,.43,20,.43)
   box(steel,x,19.6,tz,.65,3.45,6.5)
   for(let row=0;row<3;row++)for(let col=-2;col<=2;col++)
    box('#fff2bc',x-s*.42,18.59+row,tz+col*1.17,.32,.81,1.02)
  }
 }
 // East stadium: covered grandstand on the west, stepped open stand opposite.
 // West stadium: low brick grandstand with a short blue canopy on the east.
 const side=east?-1:1,edge=w/2
 const span=east?116:99
 for(let j=0;j<(east?11:6);j++){
  const x=side*(edge+1+j*.83)
  for(const k of [-1,1]){
   const gap=east?22:13,run=span/2-gap
   box(cream,x,.55+j*.29,k*(gap+run/2),.88,1.1+j*.58,run)
   box(east?'#719ab9':'#b5cdda',x,1.32+j*.58,k*(gap+run/2),.62,.46,run)
  }
  if(east)box('#ccbba7',-x,.44+j*.31,0,.86,.88+j*.62,107)
 }
 const depth=east?44:26,height=east?6:3.8
 solid(east?cream:'#bb7760',rectangle(side*(edge+5.9),0,10,depth),0,height)
 for(let i=-2;i<=2;i++)box(steel,side*(edge+.8),height*.43,i*depth/5, .25,height*.72,3.1)
 for(let j=0;j<7;j++)box(cream,side*(edge+1.3+j*1.39),height+j*.28,0,1.41,.55+j*.56,depth)
 const top=east?14:9
 for(const z of [-depth/2,0,depth/2]){
  box(steel,side*(edge+9),top/2,z,.58,top,.58)
  beam(steel,[side*(edge+9),top-4,z],[side*(edge-1),top-.34,z],.35)
 }
 if(east){
  for(let i=0;i<14;i++){
   const roof=k=>[side*(edge+12-k*1.3),top+1.8*Math.sin(k*Math.PI/14),0]
   const a=roof(i),b=roof(i+1)
   beam('#b3c3ce',a,b,.48,depth+5)
   for(const z of [-23,-11,0,11,23])beam(steel,[a[0],a[1]-.34,z],[b[0],b[1]-.34,z],.36)
  }
 }else{
  box(blue,side*(edge+4.5),top,0,15,.65,depth+4)
  box('#34759d',side*(edge-3),top-.19,0,.36,1.04,depth+4)
 }
 const group=finish()
 for(const mesh of group.children){
  if(mesh.material.color.getHex()===0xfff2bc)mesh.userData.floodlights=true
  if(mesh.material.map)mesh.userData.pitch=true
 }
 return group
}

function court(id,w,d){
 const {root,box,beam,finish}=model('#599f97')
 const pool=id===36,hoops=id===33,volley=id===31
 surface(root,w,d,(c,fill,arc)=>{
  fill(pool?'#eddfc3':hoops?'#d87564':'#5faaa1',0,0,w,d)
  if(pool){
   fill('#57c6d4',0,0,w-2,d-2)
   for(let i=0;i<8;i++){
    const x=(i-3.5)*(w-2)/8
    fill('#278aa7',x,0,.18,d-6)
    for(const s of [-1,1])fill('#278aa7',x,s*(d/2-3),1.5,.2)
   }
  }else if(hoops||volley){
   const x=hoops?w/2-.55:4.5,z=hoops?d/2-.45:9
   if(volley)fill('#eb9875',0,0,9,18)
   c.strokeRect(-x,-z,x*2,z*2);fill(white,0,0,x*2,.16)
   if(hoops)arc(0,0,1.75)
   for(const s of [-1,1]){
    if(volley)fill(white,0,s*3,9,.15)
    else{
     fill('#589c98',0,s*(z-2.4),4.9,4.8)
     c.strokeRect(-2.45,s*z,4.9,-s*4.8);arc(0,s*(z-4.8),1.76)
     arc(0,s*(z-1.1),6.28,s>0?Math.PI:0,s>0?2*Math.PI:Math.PI)
    }
   }
  }
 })
 if(pool){
  for(let i=1;i<8;i++)for(let j=0;j<10;j++)
   box(j%2?white:blue,(i-4)*(w-2)/8,.22,(j-4.5)*(d-2)/10,.15,.15,(d-2)/10)
  for(let k=0;k<8;k++){
   const x=(k-3.5)*(w-2)/8
   box(cream,x,.46,-d/2+.71,.79,.7,.82)
   box(blue,x,.85,-d/2+.71,.92,.13,.95)
  }
 }else if(hoops)for(const s of [-1,1]){
  const z=s*(d/2-1.2)
  box('#33736a',0,1.56,s*(d/2-.21),.25,3,.25)
  beam(steel,[0,2.2,s*(d/2-.2)],[0,3.53,z],.19)
  box(white,0,3.59,z,1.89,1.17,.13)
  const rim=new T.Mesh(new T.TorusGeometry(.27,.052,5,16),new T.MeshStandardMaterial({color:red}))
  rim.rotation.x=Math.PI/2;rim.position.set(0,3.16,z-s*.34);root.add(rim)
 }else if(volley){
  for(const x of [-5,5])box(steel,x,1.5,0,.16,2.8,.16)
  box(white,0,2.56,0,10,.095,.08)
  for(let i=0;i<4;i++)box(ink,0,1.64+i*.25,0,10,.044,.055)
  for(let i=-10;i<=10;i++)box(ink,i*.45,2.08,0,.048,.94,.05)
 }else for(const x of [-3.2,3.2])for(const z of [-6,0,6]){
  box('#416793',x,.92,z,1.57,.14,2.78)
  box(white,x,1,z,.034,.03,2.76)
  box(steel,x,1.08,z,1.74,.24,.05)
  for(const s of [-1,1])box(cream,x,.52,z+.81*s,1.25,.8,.24)
 }
 return finish()
}

export function sportsSite(b){
 const site=new T.Group(),stadium=b.id===30||b.id===35
 let template
 for(const ring of b.footprint){
  const [a,p,,q]=ring
  const w=Math.hypot(a[0]-p[0],a[1]-p[1]),d=Math.hypot(a[0]-q[0],a[1]-q[1])
  const fieldModel=template?template.clone():stadium?field(b.id===30,w,d):court(b.id,w,d)
  template=fieldModel
  // Preserve the slight skew of the surveyed ground polygons.
  fieldModel.matrix.set((a[0]-p[0])/w,0,(a[0]-q[0])/d,(p[0]+q[0])/2,
    0,1,0,0,(p[1]-a[1])/w,0,(q[1]-a[1])/d,-(p[1]+q[1])/2,0,0,0,1)
  fieldModel.matrixAutoUpdate=false
  site.add(fieldModel)
 }
 site.userData.playingSurface=true
 return site
}