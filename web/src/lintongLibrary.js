import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Study from https://zsb.xpu.edu.cn/info/1074/1230.htm and views 6, 7, 9.
// Coordinates below face the entrance, with positive depth toward the plaza.
export function lintongLibrary(wall='#eddec6'){
 const root=new T.Group(),parts=new Map()
 const trim='#fcf2db',glass='#86a7b4',frame='#e2d7bb',dark='#324d5c'
 function add(color,g,x,y,z){
  if(!parts.has(color))parts.set(color,[])
  parts.get(color).push(g.translate(-x,y,-z))
 }
 function box(c,x,y,z,w,h,d,angle=0){
  add(c,new T.BoxGeometry(w,h,d).rotateY(angle),x,y,z)
 }
 function disk(c,x,y,z,r,h,base=r){
  add(c,new T.CylinderGeometry(r,base,h,64).toNonIndexed(),x,y,z)
 }
 // Raised podium and two flights of broad granite steps.
 box('#b5a590',0,2.1,0,104,4.2,54)
 for(let i=0;i<38;i++){
  const lower=i<20,t=(i-20)/18
  const depth=22-i*.49
  box(i%2?'#b7ada3':'#bfb6ae',lower?0:5,(i+.5)*.21,40-depth/2-i*.49,lower?91:60-20*t,.21,depth)
  if(!lower){
   box('#928577',5,i*.21+.21,40-i*.49,7,.13,.56)
   for(let k=-3;k<=3;k++)box(frame,5+k,i*.21+.33,40-i*.49,.12,.26,.53)
  }
  if(!lower)for(const s of [-1,1])box(trim,5+s*(30-10*t),i*.21+.32,40-i*.49,.91,.47,.58)
 }
 box(wall,0,15,-1,78,29.5,39)
 box(trim,0,29.8,0,83,.75,42)
 box(wall,-25,30.9,1,10,2,11)
 box(wall,2,17,19,54,27,3)
 box(trim,2,30.5,18,57,.74,9)
 for(let j=-2;j<=2;j++){
  const x=2+j*7.3
  for(const [y,h] of [[10,4.6],[16.5,6.9],[27.55,4.1]]){
   box(glass,x,y,20.62,6.52,h,.18)
   for(let i=-1;i<=1;i++)box(frame,x+1.62*i,y,20.77,.08,h,.1)
   for(let i=1;i<h/1.45;i++)box(frame,x,y-h/2+i*1.45,20.79,6.52,.073,.09)
  }
  for(let k=0;k<4;k++)box(dark,x+(k-1.5)*1.25,22.65,20.62,.66,2.4,.16)
  if(Math.abs(j)<=1){
   box(dark,x,9.15,20.97,4,2.65,.3)
   for(let k=-1;k<=1;k++)box(trim,x+k,9.15,21.15,.082,2.65,.16)
  }
 }
 for(let row=0;row<5;row++)for(let m=0;m<3;m++)for(let i=0;i<6;i++)
  box('#816d5e',23+i*.78,10+row*4.1+m*.83,20.58,.5,.56,.18)
 box('#618594',2,12.75,22.2,38,.27,4)
 for(let i=-8;i<=8;i++)box(frame,2+i*2.28,12.48,22.3,.12,.23,4.3)
 // Tapered round reading room with stacked horizontal sunshades.
 disk('#ad9e88',-32,2.2,21,15.33,4.4)
 disk('#466776',-32,13.25,21,17.3,17.9,15.3)
 for(let i=0;i<=15;i++)disk(frame,-32,4.4+i*1.18,21,15.56+i*.136,.095)
 for(let i=0;i<48;i++){
  const a=i*Math.PI/24
  const g=new T.BoxGeometry(.092,17.9,.1).rotateX(.111).rotateY(a)
  add('#a6b6b3',g, -32-16.4*Math.sin(a),13.25,21-16.4*Math.cos(a))
 }
 disk(trim,-32,22.35,21,17.65,.8)
 disk(glass,-32,24.4,21,12.6,3.4)
 disk(trim,-32,26.3,21,14,.64)
 for(let i=0;i<44;i++){
  const a=i*Math.PI/22
  box(frame,-32+12.65*Math.sin(a),24.4,21+12.65*Math.cos(a),.1,3.4,.1)
 }
 // Recessed side wings.
 for(const side of [-1,1]){
  box(wall,44*side,9,3,14,18,34)
  box(wall,44*side,13,-12,13,23.6,15)
  for(let j=0;j<5;j++)box(dark,50.6*side,21.35,-17+j*2.6,.22,3.2,1.45)
  box(trim,44*side,24.86,-12,13.6,.48,15.2)
  box(trim,44*side,18.2,3,15,.56,35)
  for(let i=0;i<8;i++)for(let f=0;f<3;f++)
   box(dark,51.08*side,6.6+f*4.2,16-i*3.9,.23,2.8,2)
 }
 // East wing, between the curved south facade and the round reading room.
 // The side entrance is user-confirmed. Its precise bay and trim are estimates.
 const eastDoor=2.35
 const east=(color,out,y,along,w,h,d)=>box(color,-52-out,y,eastDoor+along,d,h,w)
 east('#564e49',.08,2.29,0,9.6,3.82,.2)
 east('#233c4a',.22,2.18,0,8.94,3.29,.15)
 for(const s of [-1,1]){
  east(trim,.37,2.31,s*4.76,.49,3.95,.63)
  east(glass,.32,2.14,s*3.56,1.48,2.96,.12)
  for(const j of [-1,1])east('#f2c783',.47,1.95,s*1.30+j*.14,.075,.82,.09)
 }
 for(let i=-2;i<=2;i++)east(frame,.35,1.93,i*1.3,.095,2.82,.13)
 east(frame,.36,3.31,0,8.93,.12,.15)
 east('#668698',1.54,4.29,0,11.7,.22,3.62)
 east(trim,3.36,4.28,0,11.82,.22,.18)
 for(const s of [-1,1]){
  east(frame,2.87,2.31,s*5.23,.2,3.94,.21)
  east('#917461',1.86,.56,s*6.51,1.94,1.12,3.64)
  east('#789458',1.86,1.39,s*6.51,1.8,.59,3.51)
 }
 for(let i=0;i<3;i++){
  const depth=4.52-i*.47
  east(i%2?'#b7ada3':'#d1c5b6',depth/2,.09+i*.18,0,11.28,.18,depth)
 }
 box(wall,40,9,22,19,11,8)
 for(let i=0;i<6;i++)for(let j=0;j<2;j++)box(dark,32+i*1.22,6.4+j*4,26.1,.59,2.9,.22)
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128
 const ctx=canvas.getContext('2d');ctx.font='bold 98px KaiTi, serif';ctx.fillStyle='#886531';ctx.fillText('图 书 馆',30,100)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 const sign=new T.Mesh(new T.PlaneGeometry(10,2.5),new T.MeshBasicMaterial({map,alphaTest:.4}))
 sign.rotation.y=Math.PI;sign.position.set(-44,11.6,-26.16);root.add(sign)
 // South curtain wall, constructed as chords of a continuous arc.
 for(let i=-17;i<=17;i++){
  const a=i*.058
  function panel(c,y,w,h,r){box(c,60*Math.sin(a)+r*Math.sin(a),y,18-(60+r)*Math.cos(a),w,h,.26,-a)}
  // Leave the central bay open below the canopy. The full-height mullion
  // through the middle would otherwise obscure the doors in night mode.
  const bottom=Math.abs(i)<=1?6:.6
  panel(i%4?'#557885':'#648795',(24.5+bottom)/2,3.56,24.5-bottom,0)
  if(bottom<1)panel('#ad9e88',.31,3.56,.62,.02)
  if(i%3!==0)panel(frame,(24.5+bottom)/2,.09,24.5-bottom,.18)
  for(let k=0;k<13;k++){
   const y=2+k*1.83
   if(y>bottom)panel(frame,y,3.55,k%3===2?.21:.085,.25)
  }
  panel(trim,25,3.8,1.2,1)
 }
 // South entrance, https://zsb.xpu.edu.cn/info/1074/1230_9.htm
 for(let i=-6;i<=5;i++){
  const a=(i+.5)*3*.058
  disk(trim,60.37*Math.sin(a),12.275,18-60.37*Math.cos(a),.39,24.55)
 }
 const bronze='#534d46',door='#203946'
 box(door,0,3.28,-41.53,10.52,5.56,.32)
 for(const s of [-1,1])box(bronze,s*5.08,3.25,-41.81,.32,5.5,.78)
 for(let i=-3;i<=3;i++)box(frame,i*1.36,2.25,-41.78,.1,3.25,.15)
 for(const y of [.77,3.85,5.67])box(frame,0,y,-41.8,9.83,.13,.17)
 for(const x of [-2.72,0,2.72])for(const s of [-1,1])
  box('#d9b773',x+s*.18,2.28,-41.94,.073,.87,.1)
 box('#443f3f',0,4.76,-41.86,9.76,1.36,.16)
 box('#647c88',0,6,-42.6,33,.26,5.5)
 box(frame,0,6.13,-45.36,33.18,.24,.22)
 for(const x of [-15.6,-5.2,5.2,15.6]){
  box(trim,x,5.82,-42.65,.23,.21,5.62)
  const z=-18+Math.sqrt(60.37**2-x*x),run=45.24-z
  add(bronze,new T.BoxGeometry(.1,Math.hypot(run,3),.1).rotateX(-Math.atan2(run,3)),x,7.72,-(z+45.24)/2)
 }
 for(let k=0;k<4;k++){
  const d=6.25-k*.46
  box(k%2?'#b7ada3':'#cec4b6',0,.085+k*.17,-40.6-d/2,30,.17,d)
 }
 for(const s of [-1,1]){
  box('#917461',s*16.5,.65,-43.24,3.1,1.3,5.7)
  box('#6c934e',s*16.5,1.58,-43.24,2.96,.7,5.56)
 }
 box('#c5bda9',0,24.76,-15,99,.45,6)
 const rear=new T.Shape()
 rear.absarc(0,18,61,-Math.PI/2-1,-Math.PI/2+1,false)
 rear.closePath()
 add('#b6b8b4',new T.ShapeGeometry(rear).toNonIndexed().rotateX(-Math.PI/2),0,25,0)
 for(const [color,geoms] of parts){
  const geometry=mergeGeometries(geoms.map(g=>g.index?g.toNonIndexed():g))
  const part=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.76}))
  part.userData={wall:color===wall,glass:[glass,dark,'#466776','#557885','#648795'].includes(color),
   outline:[wall,'#b5a590','#ad9e88','#b6b8b4'].includes(color)}
  part.castShadow=part.receiveShadow=true;root.add(part)
 }
 return root
}