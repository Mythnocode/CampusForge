import * as T from 'three'
import {nextTick} from 'vue'
import D from './map.json'
import originalMap from '../../data/lintong.json'
import {rpc,drawing,params} from './api'
import {build,decoration} from './geometry'
export function init(state,places,world){
const project=drawing(world)
const records=new Map(world.buildings.map(b=>[b.id,b]))
const overrides=new Map()
const hidden=new Set()
for(const b of originalMap.buildings){
 const updated=records.get(b.id)
 if(!updated||updated.asset){hidden.add(b.id);continue}
 if(['east','north','width','depth','height','yaw','color'].some(k=>b[k]!==updated[k]&&!(Math.abs(b[k]-updated[k])<1e-7))||
    JSON.stringify(b.footprint)!==JSON.stringify(updated.footprint))overrides.set(b.id,updated)
}
const [ox,oz]=project([0,0]),[xx,xz]=project([1,0]),[zx,zz]=project([0,-1])
const frame=new T.Matrix4().set(xx-ox,0,zx-ox,ox, 0,1,0,0, xz-oz,0,zz-oz,oz, 0,0,0,1)
// Apply the same local-metre edit to the legacy mesh, its instanced
// architectural details, and the corresponding paint on the ground.
const transforms=new Map()
for(const [id,b] of overrides){
 const base=originalMap.buildings[id-1]
 const local=new T.Matrix4().makeTranslation(b.east,0,-b.north)
  .multiply(new T.Matrix4().makeRotationY(-b.yaw*Math.PI/180))
  .scale(new T.Vector3(b.width/base.width,b.height/base.height,b.depth/base.depth))
  .multiply(new T.Matrix4().makeTranslation(-base.east,0,base.north))
 transforms.set(id,frame.clone().multiply(local).multiply(frame.clone().invert()))
}
if(world.editedRoads)D.roads=world.roads.map(r=>({name:r.name,w:r.width,p:[project(r.a),project(r.b)]}))
if(JSON.stringify(world.boundary)!==JSON.stringify(originalMap.boundary))D.border=world.boundary.map(project)
for(const a of D.sites){
 const b=records.get(a.id)
 if(b){a.name=b.name;a.cat=b.category}
 a.hidden=hidden.has(a.id)
}
function geometry(a){
 const b=overrides.get(a.id)
 if(!b)return a.p
 const base=originalMap.buildings[a.id-1],r=b.yaw*Math.PI/180
 return b.footprint.map(poly=>poly.map(([u,v])=>{
   u*=b.width/base.width;v*=b.depth/base.depth
   return project([b.east+u*Math.cos(r)+v*Math.sin(r),b.north-u*Math.sin(r)+v*Math.cos(r)])
 }))
}
const $=s=>document.querySelector(s),sites=D.sites,roads=D.roads
let cam;const scene=new T.Scene,portrait=new T.PerspectiveCamera(42,1,.4,3200),atlas=new T.OrthographicCamera(-1,1,1,-1,1,5000),renderer=new T.WebGLRenderer({canvas:$('canvas'),antialias:true,alpha:true});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
const sun=new T.DirectionalLight(0xffedcf,1.87),sky=new T.HemisphereLight(0xfff7ff,0xd4d4f4,2.13);
sun.position.set(-120,940,1400);sun.target.position.set(480,0,770);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-700,right:700,top:700,bottom:-700,near:10,far:2400});sun.shadow.bias=-.00016;sun.shadow.normalBias=.44;scene.add(sun,sun.target,sky);
let seed=451,rand=()=>((seed=seed*16807%2147483647)/2147483647)
function mesh(g,m,cast=true){let o=new T.Mesh(g,m);o.castShadow=cast;o.receiveShadow=true;scene.add(o);return o}

// Three discrete lighting bands, with fine ink lines around architectural edges.
const ramp=new T.DataTexture(new Uint8Array([20,20,20,20,20,122,122,244]),8,1,T.RedFormat)
ramp.minFilter=ramp.magFilter=T.NearestFilter;ramp.needsUpdate=true
function mat(color){return new T.MeshToonMaterial({color,gradientMap:ramp})}
const strokes=[]
function ink(g,y){
 const edges=new T.EdgesGeometry(g,24),pos=edges.attributes.position
 for(let i=0;i<pos.count;i++)strokes.push(pos.getX(i),pos.getY(i)+y,pos.getZ(i))
 edges.dispose()
}

function solid(p,h,y,m){let s=new T.Shape(p.map(([x,z])=>new T.Vector2(x,-z))),g=new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:false});g.rotateX(-Math.PI/2);if(m.isMeshToonMaterial){ink(g,y);m.polygonOffset=true;m.polygonOffsetFactor=1;m.polygonOffsetUnits=1}let o=mesh(g,m);o.position.y=y;return o}
const tile=document.createElement('canvas'),c=tile.getContext('2d');tile.width=3000;tile.height=4200;c.scale(3,3)
function path(p){c.beginPath();p.forEach(([x,y])=>c.lineTo(x,y))}
function fill(p,col){path(p);c.closePath();c.fillStyle=col;c.fill()}
function line(p,w,col){path(p);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
function rect(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function oval(x,y,w,h,col){c.beginPath();c.ellipse(x,y,w,h,0,0,7);c.fillStyle=col;c.fill()}
const plinth=[solid(D.border,15,-16,mat(0x91abb5)),solid(D.border,2,-3,mat(0xf8e7c4))]
fill(D.border,'#b5d98e');c.save();c.clip()
for(let i=0;i<24000;i++)oval(rand()*940,rand()*1300,rand()*6,rand()*5,rand()>.5?'#a7cf8644':'#f0efaa44')
rect(392,819,168,124,'#e6dec9');rect(429,940,100,310,'#e8dfc7');rect(143,714,100,146,'#dbd9c2');rect(140,861,120,48,'#eee4ce');rect(455,438,48,380,'#e0e0c5');rect(472,464,14,42,'#8cb152')
c.lineJoin=c.lineCap='round'
for(let k of [0,1])for(let r of roads)line(r.p,r.w+(k?0:3),k?r.w>=8?'#abaebf':'#f5edd9':'#f8efd9')
c.setLineDash([3,5]);for(let r of roads)if(r.w>=10)line(r.p,.55,'#f6edd6');c.setLineDash([])
for(let y of [977,1039,1081]){rect(457,y,44,y===977?52:y===1039?34:41,'#74d5e8');for(let i=0;i<65;i++)rect(457+rand()*39,y+rand()*(y===1039?33:39),4,.5,'#b8e9e9')}
for(let [x,y] of [[468,990],[489,1016],[479,1055],[490,1098],[467,1112]])fill([[x-5,y],[x-1,y-1],[x,y-5],[x+1,y-1],[x+5,y],[x+1,y+1],[x,y+5],[x-1,y+1]],'#fffef3')
function stadium(x,y,w,h){
 c.save();c.translate(x,y);c.scale(w/114,h/174)
 function ring(d,col){c.beginPath();c.roundRect(d,d,114-2*d,174-2*d,57-d);c.fillStyle=col;c.fill()}
 ring(-3,'#f6e9cd');ring(0,'#ea8b7d');for(let i=1;i<12;i+=1.8){ring(i,'#f6b294');ring(i+.42,'#dc7769')}ring(12,'#9cd78e')
 for(let i=0;i<12;i++)rect(20,34+8.8*i,74,8.8,i%2?'#78bf98':'#8acda2')
 c.strokeStyle='#f5f8df';c.lineWidth=.8;c.strokeRect(20,34,74,106);c.strokeRect(20,87,74,.1);c.strokeRect(37,34,40,17);c.strokeRect(37,123,40,17);c.beginPath();c.arc(57,87,10,0,7);c.stroke();c.restore()
}
function paintStadium(id,...args){
 if(hidden.has(id))return
 const m=transforms.get(id)?.elements
 if(m){c.save();c.transform(m[0],m[2],m[8],m[10],m[12],m[14])}
 stadium(...args)
 if(m)c.restore()
}
paintStadium(30,168,505,115,175);paintStadium(35,548,279,111,154)
for(let a of sites)if(!a.hidden)for(let p of geometry(a)){
 if(a.id>=31&&a.id<=33||a.id===36){let [x,y]=p[0],w=p[2][0]-x,h=p[2][1]-y;fill(p,a.id===33?'#d78056':'#4fa6ae');c.strokeStyle='white';c.lineWidth=.55;c.strokeRect(x+1,y+1,w-2,h-2);c.strokeRect(x+1,y+h/2,w-2,.1);if(a.id===36)for(let j=4;j<w;j+=4)c.strokeRect(x+j,y+1,.1,h-2)}
 if(a.h&&a.id>3){c.lineWidth=5;c.strokeStyle='#dddbc4';path(p);c.closePath();c.stroke();fill(p,'#c4bca0')}
}
// North entrance court: stone paving, inset medallion and border.
rect(431,1159,96,68,'#d6d0c9')
for(let x=432;x<528;x+=2.4)rect(x,1159,.17,68,'#b6b1b2')
for(let z=1160;z<1227;z+=2.4)rect(431,z,96,.17,'#b6b1b2')
for(const [radius,tint] of [[15,'#98766a'],[14.5,'#d3b7a5'],[13.4,'#a17e72'],[13,'#e7d1bf'],[8,'#dcbca4']])oval(479.5,1181,radius,radius,tint)
const pixels=c.getImageData(0,0,3000,4200).data,texture=new T.CanvasTexture(tile);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
let ground=mesh(new T.PlaneGeometry(1000,1400),new T.MeshToonMaterial({gradientMap:ramp,map:texture,alphaTest:.45}),false);ground.rotation.x=-Math.PI/2;ground.position.set(500,0,700)
c.restore()
const batches={},dummy=new T.Object3D,winMat=mat('#6495bb')
let detailId=0
function inst(t,x,y,z,w,h,d,col,r=0){
 if(!hidden.has(detailId))(batches[t]??=[]).push([x,y,z,w,h,d,col,r,transforms.get(detailId)])
}
function box(...a){inst('box',...a)}
for(let i=0;i<4700;i++){
 let x=140+rand()*750,z=272+rand()*1010,i0=(Math.floor(z*3)*3000+Math.floor(x*3))*4
 if((x>158&&x<294&&z>496&&z<689)||(x>538&&x<670&&z>270&&z<440))continue
 if(![-4,0,4].every(dx=>[-4,0,4].every(dz=>{let j=i0+12*(dx+dz*3000);return pixels[j+1]>pixels[j]+14&&pixels[j+2]<165&&pixels[j+3]>245&&pixels[j]>145})))continue
 let r=3.2+rand()*3.8,h=4+rand()*4
 box(x,h/2,z,.95,h,.95,'#886644')
 canopy(x,h,z,r,rand()<.14)
}

function canopy(x,h,z,r,pink){
 const col=pink?(rand()<.5?'#ffb3bf':'#ffd1d9'):['#78b989','#a2cf74','#66b394','#92c776','#65a78b'][Math.floor(rand()*5)]
 inst('leaf',x,h,z,r,r*1.07,r,col)
 for(let i=0;i<3;i++){
  const t=2.094*i+x
  inst('leaf',x+r*.65*Math.sin(t),h-r*.18,z+r*.65*Math.cos(t),r*.72,r*.74,r*.72,col)
 }
}
for(let x of [432,525])for(let z=977;z<1140;z+=14){
 if(Math.abs(z-1013)<8||Math.abs(z-1077)<7)continue
 box(x,4,z,1.35,8,1.35,'#855971');canopy(x,9,z,6,true)
}
// The off-campus street is a visual backdrop only, excluded from picking and routing.
const street=new T.Group()
scene.add(street)
const paving=document.createElement('canvas');paving.width=paving.height=2048
const pc=paving.getContext('2d');pc.scale(16,16)
for(let i=0;i<64;i++)for(let j=0;j<64;j++){
 pc.fillStyle=['#bfbabe','#c3bfc0','#c5c1c3','#c6c3c4'][(i*31+j*17+i*j)%4]
 pc.fillRect(i*2,j*2,2,2);pc.strokeStyle='#958d93';pc.lineWidth=.035;pc.strokeRect(i*2,j*2,2,2)
}
function disk(r,color){pc.beginPath();pc.arc(64,33,r,0,Math.PI*2);pc.fillStyle=color;pc.fill()}
disk(15,'#8e665d');disk(14.6,'#dbc3b0');disk(13.3,'#8e665d');disk(13,'#d4b6a2')
for(let i=0;i<48;i++){
 const angle=i*Math.PI/24
 pc.beginPath();pc.moveTo(64,33);pc.lineTo(64+15*Math.sin(angle),33+15*Math.cos(angle));pc.stroke()
}
disk(8.7,'#976f63');disk(8.5,'#dec4b1');disk(3.6,'#bf9786')
for(const z of [79,80,81]){pc.fillStyle='#9e9796';pc.fillRect(0,z,128,.25)}
const stone=new T.CanvasTexture(paving);stone.colorSpace=T.SRGBColorSpace;stone.anisotropy=8
const apron=new T.Mesh(new T.PlaneGeometry(750,300),mat('#9e9caa'))
apron.rotation.x=-Math.PI/2;apron.position.set(480,-.2,1370);street.add(apron)
const plaza=new T.Mesh(new T.PlaneGeometry(128,128),new T.MeshToonMaterial({map:stone,gradientMap:ramp}))
plaza.rotation.x=-Math.PI/2;plaza.position.set(479.5,.04,1212);plaza.receiveShadow=true;street.add(plaza)
const blocks=[],crowns=[]
function city(x,y,z,w,h,d,tone){blocks.push([x,y,z,w,h,d,tone])}
city(480,-.32,1390,820,.5,420,'#99a294')
city(480,.05,1246,820,.09,23,'#777d88')
for(const z of [1234,1258])city(480,.16,z,820,.27,.5,'#e1d5c2')
for(let x=240;x<730;x+=7)city(x,.101,1246,3.5,.01,.13,'#f7d995')
for(let x=250;x<735;x+=8.2){
 const size=4.8+Math.sin(x*3.2)*1.9
 city(x,3,1267,.55,6,.55,'#65454b')
 crowns.push([x,5+size*.7,1267,size*1.3,size,size,'#518172'],[x+3,4+size*.5,1264,size,size*.81,size,'#839b68'])
 city(x,1,1261,9.1,2,2,'#4f7755')
}
for(let i=0;i<14;i++){
 const x=401+i*12.4
 city(x,3.5,1259,.17,7,.17,'#4e4552')
 city(x,6.88,1259,.62,.91,.62,'#ffd27f')
 city(x,7.39,1259,.8,.12,.8,'#574652')
}
for(let i=-6;i<=6;i++){
 const x=481+i*35,floors=i===0||i===1||i===-1?10:7+(i+6)%4,h=floors*3.3,z=1322+(i%3)*5
 city(x,h/2,z,34.6,h,17,'#ebe2cc')
 city(x-6,h+1.65,z,6,3.3,6,'#e8dfcf')
 for(let j=0;j<floors;j++){
  for(let k=-3;k<=3;k++){
   const u=x+k*4.67,y=j*3.3+1.65
   city(u,y,z-8.61,3.82,2,.25,(i+j+k)%3?'#728496':'#98aab1')
   city(u,y,z-8.8,.12,2,.11,'#e8e1df')
   city(u,y-.98,z-8.84,4,.17,.45,'#fff9ef')
  }
 }
 for(let k of [-10,0,10])city(x+k,h/2,z-8.95,.4,h,.34,'#d6c4b7')
}
for(const group of [blocks,crowns]){
 const building=new T.InstancedMesh(group===blocks?new T.BoxGeometry:new T.IcosahedronGeometry(1,1),mat(0xffffff),group.length)
 group.forEach(([x,y,z,w,h,d,col],i)=>{building.setMatrixAt(i,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z));building.setColorAt(i,new T.Color(col))})
 street.add(building)
}

function gateZoom(){
 const base=Math.min(innerWidth/(innerWidth<700?1070:1340),innerHeight/(innerWidth<700?1380:1025))
 return Math.min(17,innerWidth/(106*base))
}
let gateSurface
const gateBulbs=new T.MeshBasicMaterial({color:0xffedbd})
function northGate(hit){
 // Local coordinates: positive Z faces the street. The two arch feet span 75 map units.
 const X=479.5,Z=1202.5,V=(x,y,z)=>new T.Vector3(X+x,y,Z+z)
 const silver='#ecf1f5',steel='#626e85',trim='#a7b7ca'
 const segments=[],lights=[]
 function strut(a,b,r,col,lit=false){
  const p=V(...a),q=V(...b),dir=q.clone().sub(p)
  ;(lit?lights:segments).push([p.lerp(q,.5),new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.clone().normalize()),new T.Vector3(r,dir.length(),r),col])
 }
 function block(x,y,z,w,h,d,col,ry=0){box(X+x,y,Z+z,w,h,d,col,ry)}
 const skin=[],colors=[]
 function panel(a,b,c,d,col){
  const tint=new T.Color(col)
  for(const pt of [a,b,d,b,c,d]){skin.push(...V(...pt).toArray());colors.push(tint.r,tint.g,tint.b)}
 }
 // Slender steel crown between the two flared, panel-clad abutments.
 function arc(t,top,side){
  const u=Math.abs(t),x=38*t+(top?1:-1)*t*(.9+1.06*u*u)
  return [x,(top?16.4:15.05)*(1-u*u),side*(1.46+1.12*u*u)]
 }
 for(let j=-24;j<24;j++){
  const l=j/24,r=(j+1)/24,central=Math.abs(j+.5)<15
  const a=arc(l,0,1),b=arc(r,0,1),c=arc(r,1,1),d=arc(l,1,1)
  const e=arc(l,0,-1),f=arc(r,0,-1),g=arc(r,1,-1),h=arc(l,1,-1)
  panel(a,b,c,d,central?['#839aac','#9cb2ca','#91a6bd','#98acbf'][(j+24)%4]:j%2?'#ecf1f9':'#f5f6fa')
  panel(d,c,g,h,central?'#aabdd1':silver)
  panel(a,b,f,e,central?'#78859b':'#b4bfce')
  if(!central)panel(e,f,g,h,j%2?'#f4f2ed':'#e7e9ed')
  else{
   strut(e,h,.067,steel);strut(e,g,.047,trim);strut(h,f,.046,steel)
   strut(e,c,.038,steel);strut(h,b,.035,trim)
   strut(a,c,.025,'#c4d4df')
   strut([a[0],a[1]-.05,a[2]],[b[0],b[1]-.05,b[2]],.038,'#ffffff',true)
  }
  for(const [p,q] of [[a,b],[c,d],[e,f],[g,h]])strut(p,q,.058,steel)
  strut(a,d,.032,'#65758a');strut(h,d,.028,steel);strut(a,e,.025,steel)
  if(!central)strut(e,h,.032,steel)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(skin,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals()
 const cladding=mat(0xffffff);cladding.emissive.set(0x434349);gateSurface=cladding;cladding.vertexColors=true;cladding.side=T.DoubleSide
 hit(mesh(geo,cladding))
 // Granite inscription wall, recessed base and gold lettering.
 block(0,.24,5.1,17.7,.48,2.15,'#343b4c')
 block(0,1.91,5.05,16.8,2.95,1.34,'#61464a')
 block(0,3.39,5.05,16.95,.11,1.43,'#997471')
 block(0,.55,5.82,16.9,.09,.22,'#e8cca1')
 const board=document.createElement('canvas');board.width=2048;board.height=360
 const b=board.getContext('2d')
 b.fillStyle='#63484b';b.fillRect(0,0,2048,360)
 for(let k=0;k<5000;k++){b.fillStyle=k%2?'#efc1a822':'#170f2022';b.fillRect((k*709.27)%2048,(k*k*.573)%360,3,1)}
 b.shadowOffsetX=5;b.shadowOffsetY=6;b.shadowBlur=5;b.shadowColor='#281a24'
 b.textAlign='center';b.fillStyle='#ffe1a2';b.font='bold 224px KaiTi,STKaiti,serif'
 Array.from('西安工程大学').forEach((ch,i)=>b.fillText(ch,264+304*i,229))
 b.font='bold 64px Georgia,serif';b.fillText('XI’AN  POLYTECHNIC  UNIVERSITY',1024,325)
 const letters=new T.CanvasTexture(board);letters.colorSpace=T.SRGBColorSpace;letters.anisotropy=8
 const sign=mesh(new T.PlaneGeometry(16.78,2.93),new T.MeshBasicMaterial({map:letters}),false)
 sign.position.copy(V(0,1.91,5.728));hit(sign)
 const bulbs=[]
 for(const side of [-1,1]){
  for(let i=0;i<10;i++){
   const x=side*(40.8+i*2.2)
   block(x,.3,1,2.2,.6,4.1,'#5c5363')
   inst('leaf',X+x,1.22,Z+1,1.73,1.17+(i%3)*.3,1.88,'#66b394')
  }
  block(side*37.7,.22,0,5.1,.44,5.8,'#535566')
  // Windowed guard kiosks and retractable gate rails.
  const booth=side*31.8
  block(booth,1.5,0,4.2,3,3.6,'#754f51')
  block(booth,1.85,0,4.27,1.52,3.69,'#7095a9')
  block(booth,3.12,0,4.85,.26,4.22,'#493e4b')
  for(let dx of [-2,-.7,.7,2])for(let dz of [-1.88,1.88])block(booth+dx,1.8,dz,.088,1.7,.12,silver)
  for(let j=0;j<12;j++){
   let x=side*(29.5-j*.53)
   strut([x,.12,0],[x-side*.65,1.32,0],.046,trim)
   strut([x,1.32,0],[x-side*.65,.12,0],.046,silver)
  }
  for(const z of [-5.4,-28.4]){
   const x=side*18.4
   block(x,.28,z,.6,.56,.6,'#76798a')
   strut([x,.44,z],[x,5.7,z],.115,silver)
   for(let j=0;j<5;j++){
    const t=Math.PI*j/2,dx=j===4?0:Math.sin(t),dz=j===4?0:Math.cos(t),y=j===4?7.1:6.42
    const end=[x+dx*1.02,y,z+dz*1.02]
    strut([x,5.22,z],[x+dx*.4,5.96,z+dz*.4],.102,silver)
    strut([x+dx*.4,5.96,z+dz*.4],end,.082,silver)
    strut(end,[end[0],y+.15,end[2]],.145,steel)
    bulbs.push(V(end[0],y+.49,end[2]))
   }
  }
  for(let j=0;j<7;j++){
   const k=.26+j*.143,u=side*Math.sin(k)*18,z=-21+Math.cos(k)*14
   block(u,.23,z,2.65,.45,2.24,'#635867',side*k)
   block(u,.76,z,2.62,.75,2.14,'#557e59',side*k)
  }
  for(let j=0;j<3;j++){
   block(side*(10+j*2.7),.25,5,2.75,.5,1.55,'#514957')
   block(side*(10+j*2.7),.78,5,2.74,.69,1.41,'#527457')
  }
  for(let j=0;j<5;j++){
   const z=11+j*2.9
   block(side*20,.54,z,.17,1.08,.17,steel);block(side*20,.92,z,.18,.12,.18,'#ffdf9e')
  }
 }
 const post=new T.InstancedMesh(new T.SphereGeometry(1,10,8),gateBulbs,bulbs.length)
 bulbs.forEach((p,i)=>post.setMatrixAt(i,new T.Matrix4().makeScale(.2,.43,.2).setPosition(p)))
 scene.add(post)
 for(const arr of [segments,lights]){
  const o=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,7),arr===lights?gateBulbs:mat(0xffffff),arr.length)
  arr.forEach(([p,q,s,col],i)=>{o.setMatrixAt(i,new T.Matrix4().compose(p,q,s));o.setColorAt(i,new T.Color(col))})
  o.castShadow=false;o.receiveShadow=true;scene.add(o)
 }
}

const hits=[]
for(let a of sites){
 if(a.hidden)continue
 const b=overrides.get(a.id)
 if(b&&a.id!==1){a.p=geometry(a);if(a.h)a.h=b.height}
 let all=a.p.flat(),xs=all.map(p=>p[0]),zs=all.map(p=>p[1]);a.x=(Math.min(...xs)+Math.max(...xs))/2;a.z=(Math.min(...zs)+Math.max(...zs))/2
 for(let p of a.p){
 let h=a.h,id=a.id
 function hit(o){o.userData.a=a;hits.push(o)}
 if(!h){let o=solid(p,.1,.05,new T.MeshBasicMaterial({visible:false}));hit(o);continue}
 if(id===1){
 const offset=scene.children.length
 detailId=1;northGate(hit);detailId=0;a.h=16.4
 if(b){
  const [nx,nz]=project([b.east,b.north])
  const m=transforms.get(1)
  for(const o of scene.children.slice(offset))o.applyMatrix4(m)
  a.x=nx;a.z=nz
 }
 continue
}
 if(id<4){let [x,z]=p[0],w=p[2][0]-x,d=p[2][1]-z;hit(solid(p,2,h,mat('#bc6245')));for(let k of [.06,.28,.72,.94])box(x+w*(id===1?k:.5),h/2,z+d*(id===1?.5:k),4,h,4,'#eee0c1');continue}
 if(id>=42){hit(solid(p,1,0,mat('#f3e6d1')));inst('gem',a.x,6,a.z,3,6,3,'#b65d34');continue}
 let dorm=a.cat==='住宿',roof=id===4?'#659bbb':dorm?'#ea9986':id===15?'#93b5c0':id<=13?'#849fc5':'#b6b3bd'
 hit(solid(p,h,0,mat(b?.color||(dorm?'#ffd4b4':'#fff1d9'))));hit(solid(p,1.3,h,mat(roof)))
 if(h<10)continue
 // A narrow parapet and a reflected strip of skylight.
 if(id!==4&&id!==6&&id!==15&&id!==14){
  let [x,z]=p[0],w=p[1][0]-x
  if(w>30){box(x+w*.51,h+1.6,z+6,w*.55,.7,4,'#b9d3e3')
   for(let j=0;j<3;j++)box(x+5+j*5,h+2,z+6,3,1.7,3,'#fff1d6')}
 }
 for(let j=0;j<p.length;j++){
 let [x,z]=p[j],[xx,zz]=p[(j+1)%p.length],dx=xx-x,dz=zz-z,l=Math.hypot(dx,dz),r=-Math.atan2(dz,dx)
 if(!l)continue
 box(x+dx/2,h,z+dz/2,l+1,1.3,1.4,'#fff6e6',r)
 for(let y=2.8;y<h-1;y+=3.8)inst('glass',x+dx/2,y,z+dz/2,Math.max(.4,l-.8),id===4?2.9:2,.42,0xffffff,r)
 if(l>9)for(let y=3.55;y<h-1;y+=3.8)box(x+dx/2,y,z+dz/2,l-.9,.36,.5,'#bbecff',r)
 for(let k=1;k<l;k+=id===4?6:4)box(x+dx*k/l,h/2,z+dz*k/l,1,h,.85,dorm?'#efc3a4':'#ffeed4',r)
 }
 }
}
detailId=15
for(let j=0;j<19;j++){
 let u=j/18*Math.PI;box(151+j*4.6,18.6+Math.sin(u)*8,789,4.8,1.6+Math.sin(u)*16,124,j%3?'#dae1da':'#b1c6ca')
}
detailId=5
for(let j=0;j<8;j++)box(290+j*6,22,959,3,1.8,10,'#a3bfca')
detailId=4
for(let i=0;i<3;i++)inst('dome',480,31+i*1.25,876,33-i*3,1.7,19-i*2,i===2?'#b1e3ef':'#f9f0dd')
for(let i=-3;i<=3;i++)box(480+i*6,35.18,876,.65,.52,27*Math.sqrt(1-i*i/15),'#fff5dc')
detailId=30
for(let i=0;i<4;i++){box(161-i,3+i*1.6,594,2,6+i*3,123,'#eed9b9');for(const [z,len] of [[566.5,56],[623,37]])box(289+i,2+i,z,2,4+i*2,len,'#efdfc9')}
// 骊风体育场看台中央入口
box(291,14,590,14,1.8,105,'#adc9d0')
box(295,14.95,600,12,.5,10,'#087f79')
box(296,4,600,2,1,12,'#087f79')
for(const z of [595,605])box(296,2,z,1,4,1,'#f9f0dc')
detailId=35
box(541,6,351,10,12,99,'#c3d7d7')
detailId=0

// Photo-based evergreen on the central pedestrian strip. Separate seed keeps all other trees fixed.
const landmark={id:44,name:'七星大道大树',cat:'地标',x:478.5,z:578,h:22.6}
function buildEvergreen(a){
 const X=a.x,Z=a.z,pi=Math.PI
 let seed=3937
 const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
 function pick(o){o.userData.a=a;hits.push(o);return o}
 function cylinder(r1,r2,h,y,col,n=48){
  const o=mesh(new T.CylinderGeometry(r1,r2,h,n),mat(col))
  o.position.set(X,y,Z);return o
 }
 pick(cylinder(8.45,8.55,.84,.42,'#837d83',64))
 cylinder(8.5,8.5,.115,.88,'#dbd3c4',64)
 const bed=cylinder(8.02,8.02,.085,.94,'#7e995c',64)
 for(let i=0;i<64;i++){
  const t=i*pi/32
  box(X+8.51*Math.sin(t),.405,Z+8.51*Math.cos(t),.029,.8,.1,'#686369',t)
 }
 const limbs=[],tips=[],tints=[],ice=[],iceTint=[]
 function rod(p,q,r,b,col){
  const delta=q.clone().sub(p)
  limbs.push([p.clone().lerp(q,.5),new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize()),new T.Vector3(r,delta.length()+.015,r),b,col])
 }
 function pt(ang,d,y,side=0){return new T.Vector3(X+d*Math.cos(ang)-side*Math.sin(ang),y,Z+d*Math.sin(ang)+side*Math.cos(ang))}
 function tri(v1,v2,v3,tint,snow=false){
  const arr=snow?ice:tips,cols=snow?iceTint:tints
  for(const v of [v1,v2,v3]){arr.push(v.x,v.y,v.z);cols.push(tint.r,tint.g,tint.b)}
 }
 const shades=['#196453','#285f51','#29755c','#377d68','#3f846b','#539373'].map(c=>new T.Color(c))
 const snowColor=new T.Color('#ffffff')
 // Narrow folded sprays along each limb, with fine pendulous tips.
 function spray(base,angle,len,w,bend,tint,frost){
  const offset=(u,v,y)=>base.clone().add(new T.Vector3(Math.cos(angle)*u-Math.sin(angle)*v,y,Math.sin(angle)*u+Math.cos(angle)*v))
  const spine=offset(len*.6,0,bend*.5+.19*w),end=offset(len,0,bend-.26*w)
  const dark=tint.clone().multiplyScalar(.66)
  for(const sign of [-1,1]){
   const flank=offset(len*.37,w*sign,-w*.28+bend*.22),edge=offset(len*.79,w*sign*.58,bend*.58-w*.44)
   tri(base,spine,flank,tint);tri(flank,spine,edge,dark);tri(spine,end,edge,tint)
   const tip=offset(len*(.8+.21*rnd()),sign*w*(.65+.45*rnd()),bend-w*(.55+.57*rnd()))
   tri(flank,spine,tip,tint)
   if(frost){
    const up=new T.Vector3(0,.09,0)
    tri(base.clone().add(up),spine.clone().add(up),flank.clone().lerp(spine,.28).add(up),snowColor,true)
    tri(spine.clone().add(up),end.clone().add(up),edge.clone().lerp(spine,.5).add(up),snowColor,true)
   }
  }
 }
 pick(cylinder(.074,.55,21.15,11.52,'#694b41',12))
 const ties=Array.from({length:17},()=>[])
 for(let i=0;i<17;i++){
  const u=i/17,y=3.1+i*1.12,radius=7.8*Math.pow(1-u,.78),count=9-Math.floor(4*u)
  for(let j=0;j<count;j++){
   const theta=j*2*pi/count+i*2.4+rnd()*.34
   const len=radius*(.73+.35*rnd()),h=y+rnd()*.59,bow=(rnd()-.55)*1.28+u*.36
   function limb(f){return pt(theta,len*f,h+bow*f-.21*Math.sin(f*pi)+.15*f*f,.18*Math.sin(f*5+i))}
   ties[i].push(limb(1.015))
   for(let k=0;k<3;k++)rod(limb(k/3),limb((k+1)/3),(.111-.037*k)*(1-.55*u),0,'#77564a')
   const steps=Math.ceil(4+len*1.32)
   for(let k=0;k<steps;k++){
    const f=.1+.88*k/steps
    for(const sign of [-1,1]){
     const angle=theta+sign*(.58+rnd()*.84)
     const size=(.65+.62*rnd())*(1-.53*u)*(1.62-.85*f)
     const col=shades[Math.floor(rnd()*4)+(f>.72?2:0)]
     const start=limb(f);start.y+=.1
     spray(start,angle,size,size*.4,(rnd()-.64)*size*.53,col,rnd()>.4)
     const off=start.clone().add(new T.Vector3(Math.cos(angle)*size*.52,-.08,Math.sin(angle)*size*.52))
     spray(off,angle-.63*sign,size*.71,size*.22,-size*.32,col,rnd()>.79)
    }
   }
   spray(limb(.85),theta,.3+len*.23,.33*(1-.6*u),.15,shades[4],true)
  }
 }
 for(let i=0;i<26;i++)spray(pt(0,0,20.6+i*.077),i*2.4,1.12-i*.035,.28-i*.008,.07,shades[i%5],i%2===0)
 function crown(arr,cols){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(arr,3))
  g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.computeVertexNormals()
  const m=mat(0xffffff);m.vertexColors=true;m.side=T.DoubleSide
  return mesh(g,m)
 }
 const branchMat=mat(0xffffff)
 const tree=pick(crown(tips,tints)),snow=crown(ice,iceTint)
 snow.castShadow=false;snow.material.emissive.set(0x777e8a)
 for(let i=0;i<13;i++){
  const t=2*pi*i/13
  for(let j=0;j<3;j++){
   const p=pt(t,5.9+rnd(),1.05,rnd()*.64)
   inst('leaf',p.x,p.y,p.z,.65,.53+rnd()*.42,.64,'#66b394')
  }
 }
 for(const sign of [-1,1]){
  const x=X+6.5*sign,z=Z+2
  const p=(dx,y,dz=0)=>new T.Vector3(x+dx*sign,y,z+dz)
  rod(p(1,0),p(1,9.35),.092,1,'#e4e7e5')
  rod(p(1,0),p(1,2.6),.147,1,'#325784')
  rod(p(1,8.1),p(3.1,8.75),.062,1,'#b2b7be')
  rod(p(1,7.7),p(2.25,8.49),.037,1,'#b2b7be')
  blockLamp(p(3.06,8.77),1.15,.15,.38,'#636f7c',.16*sign)
  blockLamp(p(3.06,8.68),1.06,.065,.34,gateBulbs,.16*sign)
  blockLamp(p(1,9.43),1.47,.09,1.13,'#364d67',0,.29)
  for(let k=-1;k<=1;k++)blockLamp(p(1+.38*k,9.493),.019,.015,1.13,'#a0b7c7',0,.29)
 }
 function blockLamp(p,w,h,d,col,tilt=0,slope=0){
  const lamp=mesh(new T.BoxGeometry(w,h,d),col.isMaterial?col:mat(col))
  lamp.position.copy(p);lamp.rotation.z=tilt;lamp.rotation.x=slope
 }
 rod(pt(0,0,1,4.2),pt(0,0,4.1,4.2),.055,1,'#e1e3e1')
 const globe=mesh(new T.SphereGeometry(.24,12,8),gateBulbs);globe.position.copy(pt(0,0,4.1,4.2))
 const rods=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,7),branchMat,limbs.length)
 limbs.forEach(([p,q,s,b,col],i)=>{rods.setMatrixAt(i,new T.Matrix4().compose(p,q,s));rods.setColorAt(i,new T.Color(col))})
 rods.castShadow=true;scene.add(rods)
 // Winter decorations follow the actual branch tips; no other tree uses this group.
 const holiday=new T.Group()
 holiday.name='七星大道大树 · 圣诞装饰'
 scene.add(holiday)
 const balls=[],caps=[],wire=[],bulbList=[],halos=[],glints=[]
 const add=(geo,material,entries)=>{
  const obj=new T.InstancedMesh(geo,material,entries.length)
  entries.forEach(([point,size,tone],i)=>{
   obj.setMatrixAt(i,new T.Matrix4().makeScale(size,size,size).setPosition(point))
   obj.setColorAt(i,new T.Color(tone))
  })
  holiday.add(obj)
  return obj
 }
 const down=(p,h)=>new T.Vector3(p.x,p.y-h,p.z)
 const palette=[0xffcd67,0xfff9c7,0xff947b,0xffeba5,0x81e5ff,0xffeda0]
 for(const i of [1,4,7,10,13,15]){
  const row=ties[i]
  row.forEach((p,j)=>{
   const q=row[(j+1)%row.length],span=p.distanceTo(q),n=Math.max(4,Math.ceil(span/.72))
   const middle=p.clone().lerp(q,.5)
   const out=middle.clone().sub(new T.Vector3(X,middle.y,Z)).normalize()
   const at=t=>down(p.clone().lerp(q,t).addScaledVector(out,.13*span*Math.sin(pi*t)),Math.min(.95,span*.19)*4*t*(1-t))
   for(let k=0;k<n;k++){
    const start=at(k/n),end=at((k+1)/n)
    wire.push(start,end)
    const color=palette[(k+j*2+i)%6]
    bulbList.push([start,.079+(.022*(k%3)),color])
    halos.push([start,1.18,color])
   }
  })
 }
 for(const i of [0,2,3,5,6,8,9,11,12,14,16]){
  ties[i].forEach((p,j)=>{
   if((i+j)%3===0||i>12&&j%2===0)return
   const r=(.28+.115*rnd())*(1-i*.018),center=down(p,r+.24+.18*rnd())
   const col=[0xd81738,0xffb723,0xdc1032,0x21b9b6,0xf53242,0xf8bd34,0xf6ead2][(j*3+i)%7]
   balls.push([center,r,col])
   const top=down(center,-r)
   wire.push(p,top);caps.push([top,r,0xffce63])
   glints.push([center.clone().add(new T.Vector3(-.35,.47,.79).multiplyScalar(r)),r*.17,0xfffbe3])
  })
 }
 const baubles=add(new T.SphereGeometry(1,16,10),new T.MeshPhongMaterial({shininess:56,specular:0xffeacb}),balls)
 const gold=new T.MeshBasicMaterial()
 add(new T.CylinderGeometry(.26,.31,.32,8),gold,caps)
 add(new T.SphereGeometry(1,8,6),gold,glints)
 add(new T.SphereGeometry(1,8,6),gold,bulbList)
 const cord=new T.LineSegments(new T.BufferGeometry().setFromPoints(wire),new T.LineBasicMaterial({color:0xb5874e}))
 holiday.add(cord)
 // Faceted five-point topper with a matching reverse side.
 const starPos=new T.Vector3(X,23.48,Z),starVerts=[],starColors=[]
 const point=k=>{const t=k*pi/5,r=k%2?.63:1.46;return new T.Vector3(r*Math.sin(t),r*Math.cos(t),0)}
 for(const side of [1,-1])for(let j=0;j<10;j++){
  const tone=new T.Color([0xffc041,0xffed99,0xffa527,0xffdb66,0xffb839,0xfff6b0,0xffab26,0xffe587,0xffbc41,0xfff3ae][j])
  starVerts.push(0,0,side*.49,...point(j).toArray(),...point(j+1).toArray())
  starColors.push(1,.98,.66,...tone.toArray(),...tone.toArray())
 }
 const starGeo=new T.BufferGeometry()
 starGeo.setAttribute('position',new T.Float32BufferAttribute(starVerts,3))
 starGeo.setAttribute('color',new T.Float32BufferAttribute(starColors,3))
 const star=new T.Mesh(starGeo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}))
 star.position.copy(starPos);holiday.add(star)
 const stem=new T.Mesh(new T.CylinderGeometry(.055,.09,1.6,8),new T.MeshBasicMaterial({color:0xe9a62c}))
 stem.position.set(X,22.65,Z);holiday.add(stem)
 halos.push([starPos,7.8,0xffb02e])
 const glow=new T.ShaderMaterial({
  uniforms:{power:{value:1}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`varying vec2 st;varying vec3 tint;
   void main(){st=uv*2.-1.;tint=instanceColor;vec4 mv=modelViewMatrix*instanceMatrix[3];
   mv.xy+=position.xy*instanceMatrix[0][0];mv.z+=.11;gl_Position=projectionMatrix*mv;}`,
  fragmentShader:`varying vec2 st;varying vec3 tint;uniform float power;
   void main(){float d=length(st);float a=pow(max(0.,1.-d),3.);
   gl_FragColor=vec4(tint,power*a);}`
 })
 const aura=add(new T.PlaneGeometry(1,1),glow,halos);aura.renderOrder=3
 const topper=new T.Group()
 topper.add(star.clone());topper.children[0].rotation.y=pi/2;topper.children[0].scale.set(.55,.72,.55)
 holiday.add(topper)


 return season=>{
  holiday.visible=season===3
  glow.uniforms.power.value=[.43,.71,1.03][period]
  baubles.material.emissive.set(night?0x250809:0x090204)
  snow.visible=season===3
  bed.material.color.set(season===3?'#f2f4fa':'#7e995c')
  tree.material.color.set([0xcfffc3,0xc3f0e5,0xe5f6d2,0x9ab4cb][season])
 }
}
landmark.hidden=hidden.has(44)
if(records.has(44))landmark.name=records.get(44).name
const treeStart=scene.children.length
sites.push(landmark)
const evergreenSeason=landmark.hidden?()=>{}:buildEvergreen(landmark)
if(overrides.has(44)){
 const b=overrides.get(44)
 for(const o of scene.children.slice(treeStart))o.applyMatrix4(transforms.get(44))
 ;[landmark.x,landmark.z]=project([b.east,b.north])
 landmark.h=b.height
}

let trees;for(let [k,b] of Object.entries(batches)){
 let o=new T.InstancedMesh(k==='leaf'||k==='dome'?new T.IcosahedronGeometry(1,1):k==='gem'?new T.OctahedronGeometry(1):new T.BoxGeometry,k==='glass'?winMat:mat(0xffffff),b.length)
 b.forEach(([x,y,z,w,h,d,color,r,tx],i)=>{dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.y=r;dummy.updateMatrix();if(tx)dummy.matrix.premultiply(tx);o.setMatrixAt(i,dummy.matrix);o.setColorAt(i,new T.Color(color))})
 o.castShadow=k!=='glass';o.receiveShadow=true;scene.add(o)
 if(k==='leaf'){trees=o;
  const rim=new T.MeshBasicMaterial({color:0x465574,side:T.BackSide})
  rim.onBeforeCompile=shader=>{shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','vec3 transformed = position * 1.043;')}
  const edge=new T.InstancedMesh(o.geometry,rim,b.length)
  edge.instanceMatrix=o.instanceMatrix
  scene.add(edge)
 }
}

const pen=new T.LineBasicMaterial({color:0x343856,transparent:true,opacity:.88})
const lines=new T.BufferGeometry()
lines.setAttribute('position',new T.Float32BufferAttribute(strokes,3))
const outlines=new T.LineSegments(lines,pen);outlines.renderOrder=2;scene.add(outlines)
const main=[4,1,30,35,17,19,15,2,41,5,12,14,23,13,29,9,3,18,16,7,11],rn=[...new Set(roads.map(r=>r.name))].filter(n=>!['校园支路','校门通道'].includes(n)).map(name=>{let paths=roads.filter(r=>r.name===name).map(r=>r.p),p=paths.flat(),[x,z]=p[Math.floor(p.length/2)];return {name,cat:'道路',paths,x,z,h:0}})
let items=[...sites,...rn],cur,markers=true,night=false,plan=false,anim,highlight=[],tour=0,timer
function home(){return {tree:0,gate:0,x:458,z:810,az:innerWidth<700?.29:1.08,el:.81,k:1}}
let v=home(),scale
function btn(parent,name,fn,icon){let e=document.createElement('button');e.title=name;e.innerHTML=icon?'<svg viewBox="0 0 24 24"><path d="'+icon+'"/></svg>':name;e.onclick=fn;parent.append(e);return e}
for(let a of items)a.el=btn($('#labels'),a.name,()=>focusItem(a))
function draw(){
 if(!scenic&&(+density.value===0||weather.selectedIndex===4))ctx.clearRect(0,0,fx.width,fx.height)
 if($('#gateView'))$('#gateView').textContent=Math.cos(v.az)<0?'校外视角':'校内视角'
 tag.classList.toggle("on",scenic||!markers)
 $('#shore').classList.toggle('on',scenic)
 document.body.classList.toggle('near',v.k>1.14)
 for(let b of foot.children)if(b.dataset.id)b.classList.toggle('on',!scenic&&+b.dataset.id===(cur?.id??(cur?-1:0)))
 const w=innerWidth,h=innerHeight,small=w<700
 scale=Math.min(w/(small?1070:1340),h/(small?1380:1025))*v.k
 const gate=v.gate||0
 cam=gate>.001?portrait:atlas
 cam.left=-w/scale/2;cam.right=-cam.left;cam.top=h/scale/2;cam.bottom=-cam.top
 let {x,z,az,el}=v
 const treeView=v.tree||0
 const targetY=gate*(7.5+3.4*treeView),dist=cam===atlas?2000:Math.min(2200,Math.max(27,53/Math.max(gate,.01)*gateZoom()/v.k))
 if(cam===portrait){if(treeView)scale*=1+treeView*(Math.min(2.4,Math.min(w/34,h/34)/(Math.min(w/(small?1070:1340),h/(small?1380:1025))*gateZoom()))-1);cam.aspect=w/h;cam.fov=2*Math.atan(h/(2*scale*dist))*180/Math.PI}
 cam.position.set(x+dist*Math.sin(az)*Math.cos(el),targetY+dist*Math.sin(el),z+dist*Math.cos(az)*Math.cos(el))
 cam.lookAt(x,targetY,z);cam.updateProjectionMatrix()
 // Keep the whole street in the gate scene as the camera rotates or tilts.
 street.visible=cam===portrait&&!treeView
 scene.fog=gate>.45?new T.Fog(night?0x494968:period===1?0xf9c2ac:0xd5eaf4,dist+24,dist+415/gate):null
 mirrorPass();renderer.render(scene,cam)
 $('#compass b').style.transform='rotate('+(Math.PI+az)+'rad)'
 let used=[]
 for(let a of items)a.el.hidden=true
 if(route){paintPath();return}
 for(let a of new Set([cur,...main.map(i=>sites[i-1]),...items])){
 if(gate>.52||!a||a.hidden||a!==cur&&(scenic||!markers||v.k<1.42&&!main.slice(0,small?6:13).includes(a.id)||a.paths&&v.k<1.7))continue
 let p=new T.Vector3(a.x,a.h+3,a.z).project(cam),x=(1+p.x)*w/2,y=(1-p.y)*h/2-11,b=a.name.length*6.5+11
 if(x<b||x>w-b||y<32||y>h-12||a!==cur&&(used.some(([l,t,r])=>Math.abs(t-y)<36&&Math.abs(l-x)<r+b+6)||x<98+b&&y<99||climate.open&&x>w-362-b&&y<440||x>w-100-b&&y<480||y>h-95))continue
 used.push([x,y,b]);a.el.hidden=false;a.el.className=a===cur?'sel':[1,4].includes(a.id)?'key':'';Object.assign(a.el.style,{left:x+'px',top:y+'px'})
 }
}
let wasCompact=innerWidth<700
function resize(){
 const compact=innerWidth<700
 if(wasCompact!==compact){
  if(!cur&&!scenic&&v.k===1)Object.assign(v,home())
  if(scenic)v.k=compact?6:8.05
  if(compact)climate.open=false
  wasCompact=compact
 }
 if(v.gate===1)v.k=gateZoom();fx.width=innerWidth;fx.height=innerHeight;renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);if(route)fitRoute(true);else draw()}
window.onresize=resize
function fly(opts,duration=720){
 if(opts.x!==undefined||opts.el>1.53){opts.gate??=0;opts.tree??=0}
 cancelAnimationFrame(anim);let start=performance.now(),from={...v}
 function tick(t){let f=Math.min(1,(t-start)/duration);for(let k in opts)v[k]=from[k]+(opts[k]-from[k])*f*f*(3-2*f);draw();if(f<1)anim=requestAnimationFrame(tick)}
 anim=requestAnimationFrame(tick)
}
function stop(){clearInterval(timer);timer=null;play.innerHTML='▶　漫游'}
function resetMark(){for(let o of highlight){scene.remove(o);o.geometry.dispose();o.material.dispose()}highlight=[];cur=null;$('#detail').hidden=true}
function select(a){resetMark();cur=a;if(!a)return
 let d=$('#detail');d.hidden=false;d.innerHTML='<button title="关闭" >×</button><span>'+(a.id?'NO. '+String(a.id).padStart(2,'0')+'　/　':'')+a.cat+'</span><strong>'+a.name+'</strong>'
 d.firstElementChild.onclick=()=>{if(v.tree>.5)reset();else{stop();resetMark();draw()}}
 if(a.id){
  if(a.id===1&&!a.custom){
   const switchSide=btn(d,'校内视角',()=>{const outside=Math.cos(v.az)<0;plan=false;flat.innerHTML='2D';fly({gate:1,x:a.x,z:a.z,k:gateZoom(),az:outside?-.205:Math.PI+.09,el:.041})})
   switchSide.id='gateView';switchSide.className='point'
  }
  if(a===landmark)d.querySelector('span').textContent='七星大道南段　/　地标'
  if(a.id===30)d.querySelector('strong').textContent+=' · 看台入口'
  for(const [name,first] of [['设为起点',true],['设为终点',false]])btn(d,name,()=>usePoint(a,first)).className='point'
 }
 if(a.id===1||a===landmark||a.custom)return
 if(a.paths)for(let ps of a.paths){let o=mesh(new T.TubeGeometry(new T.CatmullRomCurve3(ps.map(([x,z])=>new T.Vector3(x,2,z))),32,3,6),new T.MeshBasicMaterial({color:0xff693a}),false);highlight.push(o)}
 else for(let p of a.p){let o=solid(p,.3,a.h+(a.id<4?2.2:a.h?1.5:.3),new T.MeshBasicMaterial({color:0xff9d91,transparent:true,opacity:.67}));o.castShadow=false;highlight.push(o)}
}
function closeList(){
 $('#list').hidden=true
 $('#q').blur()
 $('#searchFields').inert=true
 $('#q').value=''
 $('#list').replaceChildren()
 $('#search').classList.remove('expanded')
 $('#find').setAttribute('aria-expanded','false')
}
$('#find').onclick=()=>{
 if($('#search').classList.contains('expanded')){closeList();return}
 climate.open=false
 $('#search').classList.add('expanded')
 $('#find').setAttribute('aria-expanded','true')
 $('#searchFields').inert=false
 q.value=''
 q.focus({preventScroll:true})
}
function focusItem(a,auto=false){if(!a||a.hidden)return;clearWalk();scenic=false;closeList();if(!auto)stop();select(a)
 if(a===landmark&&!plan){
  fly({tree:1,gate:1,x:a.x,z:a.z,k:gateZoom(),az:.055,el:-.085},950);return
 }
 if(a.id===1&&!a.custom&&!plan){
  const k=gateZoom()
  fly({gate:1,x:a.x,z:a.z,k,az:-.205,el:.041},auto?1550:970);return
 }
 fly({x:a.x,z:a.z,k:a.paths?1.8:a.id===41?2.35:3.35,az:auto?v.az+.55:v.az,el:plan?1.569:.8},auto?1550:780)}
const q=$('#q'),list=$('#list')
let searchVersion=0
async function search(){
 const version=++searchVersion,term=q.value.trim()
 list.replaceChildren();list.hidden=!term
 if(!term)return
 try{
  const ids=await rpc('search',{query:term})
  if(version!==searchVersion||term!==q.value.trim())return
  for(const id of ids){
   const a=id.id?sites[id.id-1]:rn.find(r=>r.name===id.name);if(!a)continue;const b=btn(list,a.name,()=>focusItem(a))
   b.innerHTML='<span>'+a.cat+'</span><i>'+(a.id?String(a.id).padStart(2,'0'):'路')+'</i>'+a.name
  }
  if(!ids.length)list.textContent='没有找到匹配地点'
 }catch{if(version===searchVersion)list.textContent='搜索失败，请检查本地 C 服务'}
}
q.oninput=search;q.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!list.hidden)list.firstElementChild?.click()}
$('#clear').onclick=()=>{q.value='';closeList();resetMark();stop();draw()}
$('#about').onclick=()=>$('dialog').showModal()
$('#compass').onclick=()=>{stop();fly({az:Math.PI,el:plan?1.569:v.el})}
let tools=$('#tools'),zoom=$('#zoom'),foot=$('footer')
const flat=btn(tools,'俯视 / 立体',()=>{stop();plan=!plan;flat.innerHTML=plan?'3D':'2D';fly({el:plan?1.569:.81})});flat.innerHTML='2D'
const light=btn(tools,'切换日景、夕阳与夜景',()=>{period=(period+1)%3;environment()},'M21 13A9 9 0 1 1 11 3a8 8 0 0 0 10 10Z')
const tag=btn(tools,'地点标签',()=>{if(scenic){scenic=false;markers=true}else markers=!markers;tag.classList.toggle('on',!markers);draw()},'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0')
function magnify(f){stop();cancelAnimationFrame(anim);v.k=Math.max(.54,Math.min(v.gate?24:10,v.k*f));draw()}
btn(zoom,'放大',()=>magnify(1.3),'M5 12h14M12 5v14');btn(zoom,'缩小',()=>magnify(1/1.3),'M5 12h14')
function reset(){clearWalk();scenic=false;stop();closeList();q.value='';resetMark();plan=false;flat.innerHTML='2D';fly(home())}
btn(zoom,'回到全景',reset,'M3 9V4h5M16 4h5v5M3 15v5h5M16 20h5v-5M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0')
const play=btn(foot,'▶　漫游',()=>{if(timer){stop();return}plan=false;flat.innerHTML='2D';let i=0;function step(){scenic=false;let id=[1,4,5,15,30,17,19,35][i++];if(!id)return reset();focusItem(sites[id-1],true)}step();timer=setInterval(step,4300);play.innerHTML='Ⅱ　暂停'})
for(let [title,id] of Object.entries({'全景':0,'北门':1,'图书馆':4,'教学区':8,'生活区':21,'运动场':30})){let b=btn(foot,title,()=>{if(id){focusItem(sites[id-1]);if([8,21].includes(id))fly({x:id===8?350:578,z:id===8?1030:562,k:2.05,el:plan?1.569:.81})}else reset()});if(!id)b.className='on';b.dataset.id=id}
const canvas=$('canvas'),pts=new Map,ray=new T.Raycaster
let moved=0,right=false
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0011))}
canvas.onpointerdown=e=>{stop();closeList();cancelAnimationFrame(anim);canvas.setPointerCapture(e.pointerId);pts.set(e.pointerId,e);moved=pts.size>1?20:0;right=e.button===2||e.shiftKey}
canvas.onpointermove=e=>{
 let prev=pts.get(e.pointerId);if(!prev)return
 let dx=e.clientX-prev.clientX,dy=e.clientY-prev.clientY;moved+=Math.abs(dx)+Math.abs(dy)
 if(pts.size===2){let other=[...pts.values()].find(t=>t!==prev),dist=t=>Math.hypot(t.clientX-other.clientX,t.clientY-other.clientY);magnify(dist(e)/Math.max(1,dist(prev)));dx/=2;dy/=2}
 pts.set(e.pointerId,e)
 if(right||pts.size>1){let a=Math.cos(v.az),b=Math.sin(v.az);dy/=Math.sin(v.el);v.x-=(a*dx+b*dy)/scale;v.z-=(a*dy-b*dx)/scale}
 else{v.az-=dx*.006;if(!plan)v.el=Math.min(1.53,Math.max(v.gate?(cur===landmark?-.11:.006):.14,v.el+dy*.005))}
 draw()
}
canvas.onpointercancel=e=>pts.delete(e.pointerId)
canvas.onpointerup=e=>{pts.delete(e.pointerId);if(moved>5||right)return
 ray.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},cam);let h=ray.intersectObjects(hits)[0];if(h&&route){state.destination=h.object.userData.a.id;planWalk()}else if(h)focusItem(h.object.userData.a);else{if(v.tree>.5){reset();return}resetMark();draw()}}
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||$('dialog').open)return
 if(climate.open){climate.open=false;climateKey.focus()}
 else if($('#search').classList.contains('expanded')){closeList();$('#find').focus()}
 else reset()})
let season=0,period=1,scenic=false
const weather=$('#weather'),density=$('#density'),fx=$('#weatherFX'),ctx=fx.getContext('2d'),climate=$('#climate')
const climateKey=btn(tools,'季节与天气',()=>{
 closeList()
 climate.open=!climate.open
},'M9 19h10a3.5 3.5 0 0 0 .4-7 5.5 5.5 0 0 0-10.6 1A3 3 0 0 0 9 19Z M5 13a5 5 0 1 1 9-5 M9 1v2 M1 9h2 M3 3l1.5 1.5 M15 3l-1 1')
climateKey.id='climateKey'
climateKey.setAttribute('aria-controls','climate')
climateKey.setAttribute('aria-expanded','false')
climate.ontoggle=()=>{
 climateKey.classList.toggle('on',climate.open)
 climateKey.setAttribute('aria-expanded',String(climate.open))
 draw()
}
document.addEventListener('pointerdown',e=>{
 if(!climate.contains(e.target)&&!climateKey.contains(e.target))climate.open=false
 if(!$('#search').contains(e.target)&&!list.contains(e.target))closeList()
})
const moods=['春','夏','秋','冬'],times=['白昼','夕阳','夜晚']
moods.forEach((name,i)=>btn($('#seasons'),name,()=>{season=i;weather.selectedIndex=i;environment()}))
times.forEach((name,i)=>btn($('#times'),name,()=>{period=i;environment()}))
const grass={value:new T.Color()}
ground.material.onBeforeCompile=shader=>{
 shader.uniforms.grass=grass
 shader.fragmentShader='uniform vec3 grass;\n'+shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n vec3 tex=diffuseColor.rgb; if(tex.g>tex.r+.075 && tex.r>.35 && tex.b<.44)diffuseColor.rgb=grass*(.35+.95*tex.g);')
}
const leafColors=[
 ['#82c990','#abcd74','#6bbb99','#a7cf77','#56b691','#ffabbe','#ffdae6'],
 ['#298c78','#80b960','#309977','#82c985','#4bad76','#49af79','#9ed568'],
 ['#e87840','#fec84f','#cb5740','#e8a34a','#95a653','#c94439','#ffab45'],
 ['#d5e8ff','#f3fbff','#acc7db','#e2f1f5','#9fbfca','#f8fbff','#c4d9f4']]
const original=['#78b989','#a2cf74','#66b394','#92c776','#65a78b','#ffb3bf','#ffd1d9']
const leafIndex=batches.leaf.map(b=>original.indexOf(b[6]))
function foliage(){
 evergreenSeason(season)
 const colors=leafColors[season].map(c=>new T.Color(c))
 leafIndex.forEach((id,i)=>{if(id>=0)trees.setColorAt(i,colors[id])})
 trees.instanceColor.needsUpdate=true
 grass.value.set([0xb2d98e,0x7fc485,0xdfbe78,0xe3effc][season])
}
// Render only the area around the pools from the virtual camera below the water.
const reflection=new T.WebGLRenderTarget(768,768),mirror=new T.OrthographicCamera(-91,91,91,-91,1,4600)
const uniforms={image:{value:reflection.texture},vp:{value:new T.Matrix4()},horizon:{value:new T.Color()},zenith:{value:new T.Color()},shine:{value:1},ripple:{value:0}}
const water=new T.ShaderMaterial({uniforms,
 vertexShader:`uniform mat4 vp;varying vec3 world;varying vec2 reflected;
 void main(){vec4 p=modelMatrix*vec4(position,1.);world=p.xyz;reflected=(vp*p).xy*.5+.5;gl_Position=projectionMatrix*viewMatrix*p;}`,
 fragmentShader:`uniform sampler2D image;uniform vec3 horizon,zenith;uniform float shine,ripple;varying vec2 reflected;varying vec3 world;
 float noise(vec2 s){return fract(sin(dot(s,vec2(73.37,35.17)))*3373.83);}
 void main(){
 vec2 p=world.xz;float n=noise(floor(p*vec2(.33,2.5)));
 float wave=sin(p.x*.57+p.y*3.2)+sin(p.y*1.3+p.x*.18)+n;
 vec4 refl=texture2D(image,reflected+vec2(.00042,.00083)*wave*(1.+ripple));
 vec3 sky=mix(horizon,zenith,smoothstep(964.,1140.,p.y));
 float gleam=exp(-.014*pow(abs(p.x-480.-sin(p.y*.2)*2.),2.));
 sky+=shine*vec3(1.,.69,.31)*gleam*(.12+.58*step(.7,n));
 vec3 col=sky*(1.-.945*refl.a)+refl.rgb*.88;
 col+=vec3(.2,.16,.12)*step(.961,n)*(.12+shine)*(1.-.84*refl.a);
 if(ripple>0.){vec2 grid=fract(p/5.)-.5;float ring=abs(length(grid)-.29);col+=vec3(.3)*ripple*step(.87,noise(floor(p/5.)))*(1.-smoothstep(.01,.04,ring));}
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`})
const pools=[977,1039,1081].map(z=>{let h=z===977?52:z===1039?34:41,o=mesh(new T.PlaneGeometry(44,h),water,false);o.rotation.x=-Math.PI/2;o.position.set(479,.23,z+h/2);return o})
let lastView=''
function mirrorPass(){
 if(v.gate>.01){lastView="";uniforms.image.value=null;return}
 uniforms.image.value=reflection.texture
 let key=[v.az,v.el,period,season,cur?.name].join(':')
 if(key===lastView)return
 lastView=key
 let center=new T.Vector3(479,.23,1050)
 mirror.position.copy(cam.position).sub(new T.Vector3(v.x,0,v.z));mirror.position.y*=-1;mirror.position.add(center);mirror.lookAt(center);mirror.updateMatrixWorld()
 uniforms.vp.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
 const hidden=[ground,...plinth,...pools,outlines]
 hidden.forEach(o=>o.visible=false)
 const shadow=renderer.shadowMap.needsUpdate
 renderer.setRenderTarget(reflection);renderer.render(scene,mirror);renderer.setRenderTarget(null)
 hidden.forEach(o=>o.visible=true);renderer.shadowMap.needsUpdate=shadow
}
function updateWeather(){
 let kind=weather.selectedIndex,d=kind===4?0:Number(density.value)
 density.disabled=kind===4
 $('#pct').textContent=d+'%'
 $('#condition').textContent=moods[season]+'日　·　'+times[period]+'　/　'+(d?weather.value:'晴朗')
 uniforms.ripple.value=kind===1?d/100:0
 const cloud=kind===1||kind===3?d/100:0
 sun.intensity=[1.87,3.18,.48][period]*(1-.58*cloud)
 $('#sky').style.opacity=(night?.22:.68)+cloud*.3
 $('#glow').style.opacity=1-cloud*.85
 paint(performance.now())
}
function environment(){
 night=period===2
 document.body.classList.toggle('dark',night);document.body.classList.toggle('dusk',period===1)
 light.classList.toggle('on',night)
 for(let [s,i] of [['#seasons',season],['#times',period]])Array.from($(s).children).forEach((b,j)=>{b.classList.toggle('on',j===i);b.setAttribute('aria-pressed',i===j)})
 sun.position.fromArray([[-120,940,1400],[310,365,-215],[-120,940,1400]][period])
 sun.color.set([0xffedcf,0xffbf80,0xffc3ad][period])
 sky.intensity=[2.13,1.64,.82][period];sky.color.set([0xfff7ff,0xfedbfc,0x819cfa][period])
 sky.groundColor.set([0xd4d4f4,0xc5b2ec,0xa6b3ef][period])
 gateSurface?.emissive.set(night?0x121931:0x44454c)
 gateBulbs.color.set(night?0xffcc73:0xfff4ce);winMat.emissive.set([0,0x74421f,0xffd895][period])
 uniforms.horizon.value.set([0xbde9fe,0xffc78c,0x716ba8][period]);uniforms.zenith.value.set([0x69bbdb,0x938fc2,0x253866][period]);uniforms.shine.value=[.25,1,.05][period]
 pen.color.set([0x343856,0x57334a,0x262744][period])
 foliage();renderer.shadowMap.needsUpdate=true;lastView='';updateWeather();draw()
}
weather.onchange=density.oninput=()=>{updateWeather();lastView='';draw()}
$('#shore').onclick=()=>{stop();resetMark();closeList();plan=false;flat.innerHTML='2D';scenic=true;climate.open=false;fly({x:473,z:997,k:innerWidth<700?6:8.05,az:.038,el:.177},1200)}
const particles=Array.from({length:480},()=>[rand(),rand(),rand(),rand()])
let last=0
function paint(ms){
 const w=fx.width,h=fx.height,t=ms*.001,kind=weather.selectedIndex,d=+density.value/100
 ctx.clearRect(0,0,w,h)
 if(ready&&scenic&&v.el<.45&&v.k>4&&Math.abs(v.az)<.32&&period!==2){
  const p=new T.Vector3()
  for(let j=0;j<62;j++){
   const [a,b,r]=particles[j],phase=Math.sin(t*(1.4+b)+r*61)
   if(phase<.52)continue
   p.set(479+(a-.5)*24,.3,(j%2?1042:1084)+b*34).project(cam)
   const x=(1+p.x)*w/2,y=(1-p.y)*h/2,s=Math.min(scale,9)*(.55+r)
   ctx.globalAlpha=(phase-.52)*1.85;ctx.fillStyle='#fff8d9'
   ctx.fillRect(x-s,y,s*2,1.2)
   if(j%4===0&&phase>.83){ctx.fillRect(x,y-s*.57,1,s*1.14)}
  }
  ctx.globalAlpha=1
 }
 if(kind===4||d===0)return
 const count=Math.min(480,Math.round(d*[142,470,145,365][kind]*Math.min(1.18,w/1250)))
 if(kind===1||kind===3){ctx.fillStyle='rgba(150,166,203,'+d*.22+')';ctx.fillRect(0,0,w,h)}
 for(let i=0;i<count;i++){
  let [a,b,s,q]=particles[i],speed=[48,580,60,55][kind]*(.54+s)
  let x=((a*w+(kind===1?-132:25)*t+Math.sin(t*1.4+b*33)*(kind===1?0:27))%(w+40)+w+40)%(w+40)-20,y=(b*(h+40)+t*speed)%(h+40)-20
  ctx.globalAlpha=.35+.58*q
  if(kind===1){ctx.strokeStyle='#e2f2ff';ctx.lineWidth=.6+s;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-3,y+10+s*12);ctx.stroke();continue}
  ctx.fillStyle=kind===0?(q>.5?'#ffe0ea':'#ff94ae'):kind===2?(q>.45?'#fda133':'#cd5030'):'#fff'
  let r=kind===3?1+s*2.6:2.3+4*s
  ctx.beginPath();ctx.ellipse(x,y,r,kind===3?r:r*(.17+.42*Math.abs(Math.cos(t*2+b*32))),t+a*21,0,7);ctx.fill()
 }
 ctx.globalAlpha=1
}
function animate(ms){if(ms-last>33&&(scenic||weather.selectedIndex!==4&&+density.value)){last=ms;paint(ms)}requestAnimationFrame(animate)}
const planner=$('#planner'),layer=$('#pathLayer'),origin=$('#origin'),destination=$('#destination')
let route=null,nodes=[],version=0
layer.style.display='none'
function paintPath(){
 if(!route)return
 const pts=nodes.map(point=>{
  const [x,z]=point,p=new T.Vector3(x,.65,z).project(cam)
  return [((1+p.x)*innerWidth/2).toFixed(2),((1-p.y)*innerHeight/2).toFixed(2)]
 })
 const shape='M'+pts.join(' L')
 layer.querySelectorAll('path').forEach(p=>p.setAttribute('d',shape))
 const close=Math.hypot(pts[0][0]-pts.at(-1)[0],pts[0][1]-pts.at(-1)[1])<48
 for(const [id,point,place] of [['startPin',pts[0],origin],['endPin',pts.at(-1),destination]]){
  const pin=document.getElementById(id)
  const label=pin.querySelector('.place')
  const name=places[place.selectedIndex]?.name+(place.value==='30'?'入口':place.value==='44'?'旁':'')
  const width=13*name.length+16
  const left=place.value==='30' && +point[0]<innerWidth-width-98?false:close?id==='startPin':+point[0]>innerWidth-100-width||(+point[0]>innerWidth*.45&&+point[0]<innerWidth*.7)
  const x=left?-width-15:15
  label.style.display=markers?'':'none'
  label.setAttribute('transform','translate('+x+' -13)')
  label.firstElementChild.setAttribute('width',width)
  label.lastElementChild.textContent=name
 }
 $('#startPin').setAttribute('transform','translate('+pts[0]+')')
 $('#endPin').setAttribute('transform','translate('+pts.at(-1)+')')
 $('#endPin').style.display=pts.length===1?'none':''
}
function fitRoute(instant=false){
 if(!route)return
 stop();cancelAnimationFrame(anim)
 const w=innerWidth,h=innerHeight,compact=w<=700||h<=580
 const panel=planner.getBoundingClientRect()
 const left=compact?16:panel.right+18,right=w-(compact?65:92),top=compact?panel.bottom+25:62,bottom=h-(compact?35:126)
 const xs=nodes.map(point=>point[0]),zs=nodes.map(point=>point[1])
 const lo=Math.min(...xs),hi=Math.max(...xs),near=Math.min(...zs),far=Math.max(...zs)
 const el=1.33,s=Math.sin(el),base=Math.min(w/(w<700?1070:1340),h/(w<700?1380:1025))
 const k=Math.max(.1,Math.min(8,(right-left-38)/Math.max(120,hi-lo)/base,(bottom-top-46)/Math.max(125,(far-near)*s)/base))
 const target={tree:0,gate:0,az:Math.PI,el,k,x:(lo+hi)/2+(left+right-w)/(2*k*base),z:(near+far)/2+(top+bottom-h)/(2*k*base*s)}
 plan=false;flat.innerHTML='2D'
 if(instant){Object.assign(v,target);draw()}else fly(target,560)
}
async function planWalk(){
 stop();closeList();climate.open=false;resetMark();scenic=false
 const request=++version
 state.open=true;document.body.classList.add('routing')
 state.route=route=null;layer.style.display='none';state.message='正在规划…'
 try{
  const data=await rpc('route_plan',{from:state.origin,to:state.destination,algo:state.algorithm})
  if(request!==version)return
  state.route=route=data
  nodes=data.path.map(project)
  state.message=data.meters===0?'同一接入点 · 0 米':'约 '+Math.round(data.meters)+' 米　·　步行约 '+Math.ceil(data.meters/72)+' 分钟'
  layer.style.display='block'
  await nextTick()
  if(request===version)fitRoute()
 }catch{if(request===version)state.message='路线不可用，请检查本地 C 服务'}
}
function clearWalk(){
 version++;state.open=false;state.route=route=null;layer.style.display='none';document.body.classList.remove('routing')
}
function usePoint(a,first){
 state[first?'origin':'destination']=a.id
 if(state.origin===state.destination)state[first?'destination':'origin']=places.find(p=>p.id!==a.id)?.id??a.id
 planWalk()
}
$('#routeOpen').onclick=planWalk
$('#directions').open=innerHeight>740&&innerWidth>700
const env=world.environment
season=env.season??season;period=env.period??period
weather.selectedIndex=env.weather??weather.selectedIndex;density.value=env.density??density.value
let ready=false;environment();ready=true;requestAnimationFrame(animate)
resize()

async function populate(){
 for(const b of world.buildings){
  if(b.base&&!b.asset)continue
  const [x,z]=project([b.east,b.north])
  const a={...b,cat:b.category,custom:true,x,z,h:b.height}
  sites[b.id-1]=a;items.push(a)
  a.el=btn($('#labels'),a.name,()=>focusItem(a))
  let o;try{o=await build(b)}catch{console.warn(b.name+' 模型不可用');o=await build({...b,asset:null})}
  o.applyMatrix4(frame)
  o.traverse(m=>{if(m.isMesh){m.userData.a=a;hits.push(m)}})
  scene.add(o)
 }
 for(const d of world.decor){
  const o=decoration(d);o.applyMatrix4(frame);scene.add(o)
 }
 if(world.decor.length||world.buildings.some(b=>!b.base||b.asset)){
   renderer.shadowMap.needsUpdate=true;draw()
 }
 readyRoute()
 const focus=sites[Number(params.get('focus'))-1]
 if(focus)focusItem(focus)
 if(params.has('az')||params.has('el')||params.has('zoom')){
  cancelAnimationFrame(anim)
  if(focus)Object.assign(v,{x:focus.x,z:focus.z})
  Object.assign(v,{az:+(params.get('az')??v.az),el:+(params.get('el')??v.el),k:+params.get('zoom')||(focus?4:1)})
  draw()
 }
 window.campusReady=true
}
function readyRoute(){
const params=new URLSearchParams(location.search)
if(sites[Number(params.get('from'))-1]&&sites[Number(params.get('to'))-1]){
 state.origin=Number(params.get('from'));state.destination=Number(params.get('to'))
 if(params.get('algo')==='astar')state.algorithm='astar'
 planWalk()
}
}
populate().catch(error=>{console.error(error);window.campusError=error.message})
return {planWalk,fitRoute,reset}
}

