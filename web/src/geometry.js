import * as T from 'three'
import {photoStyle,detailedFacade,isHall} from './facades'
import {teachingBlock} from './lintongTeaching'
import {sportsHall,lifeBlock} from './lintongLife'
import {activityCenter} from './lintongActivity'
import {sportsSite} from './lintongSports'
import {facility} from './lintongFacilities'
import {campus} from './api'
import {lintongLibrary} from './lintongLibrary'
import {runningTrack} from './track'
import {parseModel} from './models'
const material=color=>new T.MeshStandardMaterial({color,roughness:.88})
export function mesh(geo,color){
 const o=new T.Mesh(geo,material(color))
 o.castShadow=o.receiveShadow=true
 return o
}
export function shape(points){
 return new T.Shape(points.map(([e,n])=>new T.Vector2(e,n)))
}
// Batch the facade into one mesh. A small outward offset keeps glass off the wall.
function facade(root,ring,height){
 const floors=Math.min(30,Math.floor(height/3.2))
 if(!floors)return
 const vertices=[]
 const sign=T.ShapeUtils.isClockWise(ring.map(([x,y])=>new T.Vector2(x,y)))?-1:1
 for(let i=0;i<ring.length&&vertices.length<90000;i++){
  const [x,y]=ring[i],[a,b]=ring[(i+1)%ring.length]
  const length=Math.hypot(a-x,b-y),cols=Math.min(80,Math.floor(length/3.3))
  if(!cols)continue
  const dx=(a-x)/length,dy=(b-y)/length
  for(let col=0;col<cols;col++){
   const cx=x+(a-x)*(col+.5)/cols+sign*.085*dy,cy=y+(b-y)*(col+.5)/cols-sign*.085*dx
   for(let f=0;f<floors;f++){
    const h=height*(f+.52)/floors
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])
     vertices.push(cx+dx*u,h+.79*v,-cy-dy*u)
   }
  }
 }
 if(!vertices.length)return
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 root.add(new T.Mesh(geo,new T.MeshBasicMaterial({color:'#698498',side:T.DoubleSide})))
}
export function primitive(b){
 const root=new T.Group()
 const rings=b.footprint||[[[-b.width/2,-b.depth/2],[b.width/2,-b.depth/2],[b.width/2,b.depth/2],[-b.width/2,b.depth/2]]]
 const sport=b.category==='运动'
 const roofColor=sport?(b.name==='游泳池'?'#52bfda':b.name==='田径场'?'#cb705b':'#529e97'):
  b.category==='住宿'?'#be7866':b.category==='教学'?'#547493':'#809596'
 if(b.category==='校门'&&!b.asset){
  const wide=b.width>b.depth,l=Math.max(b.width,b.depth),d=Math.min(b.width,b.depth)
  for(const i of [-1,0,1]){
   const part=mesh(new T.BoxGeometry(i?l*.11:l,i?b.height:b.height*.26,d),i?b.color||'#f6dfc4':'#a64735')
   part.position.set(i*l*.41,i?b.height/2:b.height*.87,0);root.add(part)
  }
  if(!wide)root.rotateY(Math.PI/2)
  const frame=new T.Group();frame.add(root);return frame
 }
 const details=photoStyle(b)
 if(details?.kind)root.userData.courtyard=details.kind
 for(const [i,ring] of rings.entries()){
  const main=isHall(b)&&i===1
  const floors=isHall(b)?(main?7:4):details?.floors
  const height=isHall(b)?b.height*floors/8:b.height
  const geo=new T.ExtrudeGeometry(shape(ring),{depth:height,bevelEnabled:false})
  geo.rotateX(-Math.PI/2)
  const house=mesh(geo,b.color||details?.wall||'#f4dfbf')
  house.userData.wall=true
  root.add(house)
  if(details&&!sport)detailedFacade(root,ring,height,details,floors,main)
  else if(!sport&&b.footprint)facade(root,ring,height)
  const roof=mesh(new T.ShapeGeometry(shape(ring)).rotateX(-Math.PI/2),roofColor)
  roof.position.y=height+.04;root.add(roof)
  if(sport&&b.osm?.includes('way/697885859')){
   const box=new T.Box3().setFromObject(roof)
   runningTrack(root,box.getCenter(new T.Vector3()),box.getSize(new T.Vector3()))
  }else if(sport){
   const box=new T.Box3().setFromObject(roof),c=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
   const track=b.name==='田径场'
   if(track){
    const grass=mesh(new T.CircleGeometry(1,64).rotateX(-Math.PI/2),'#73b27c')
    grass.scale.set(size.x*.38,1,size.z*.41);grass.position.copy(c);grass.position.y+=.08;root.add(grass)
   }
   for(const scale of track?[.81,.86,.91]:[.88]){
    const pts=track?new T.EllipseCurve(0,0,size.x*scale/2,size.z*scale/2).getPoints(80).map(p=>new T.Vector3(p.x,0,p.y)):
     ring.map(([x,y])=>new T.Vector3((x-c.x)*scale,0,(-y-c.z)*scale))
    const line=new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0xfff8df}))
    line.position.copy(c);line.position.y+=.12;root.add(line)
   }
  }
  const outline=new T.LineSegments(new T.EdgesGeometry(geo),new T.LineBasicMaterial({color:0x586e79}))
  root.add(outline)
 }
 return root
}
export function transform(root,b){
 root.position.set(b.east,.08,-b.north)
 root.rotation.y=-b.yaw*Math.PI/180
 if(root.userData.native){
  const size=root.userData.native
  root.scale.set(b.width/size.x,b.height/size.y,b.depth/size.z)
 }
}
export function campusLandmark(b){
 if(!b||campus!=='lintong'||b.base!==b.id||b.asset||b.facade)return null
 if(b.footprint?.length&&[2,3,18,29,34,37,38,39,40,41,42,43].includes(b.id))return facility(b)
 if(b.footprint?.length&&[30,31,32,33,35,36].includes(b.id))return sportsSite(b)
 if(b.id===4)return lintongLibrary(b.color||undefined)
 if(b.id>=5&&b.id<=12&&b.footprint?.length)return teachingBlock(b)
 if(b.id===14)return activityCenter(b.color||undefined)
 if(b.id===15)return sportsHall(b)
 if(b.footprint?.length&&(b.id===13||b.id===16||b.id===17||b.id>=19&&b.id<=28))return lifeBlock(b)
 return null
}
export function fitModel(root,b,flatTrack=false){
 const size=new T.Box3().setFromObject(root).getSize(new T.Vector3())
 if(root.userData.playingSurface){
  // The footprint is the pitch, not the surrounding stands or floodlights.
  const bounds=new T.Box2()
  for(const ring of b.footprint)for(const [x,y] of ring)bounds.expandByPoint(new T.Vector2(x,y))
  size.set(bounds.max.x-bounds.min.x,.1,bounds.max.y-bounds.min.y)
 }
 if(flatTrack)size.y=b.height
 root.userData.native=size.max(new T.Vector3(.001,.001,.001))
 transform(root,b)
 return root
}
export async function build(b,local){
 let root
 if(b.asset||local){
  const data=local||await (await fetch('/asset/'+b.asset)).arrayBuffer()
  root=await parseModel(data,b.format)
  if(b.color)root.traverse(o=>{if(o.isMesh)for(const m of [o.material].flat())m.color?.set(b.color)})
 }else{
  root=campusLandmark(b)
  if(!root)root=primitive(b)
  else if(b.id===4||b.id===14)root.userData.courtyard='lintong'
 }
 return fitModel(root,b,!b.asset&&!local&&b.osm?.includes('way/697885859'))
}
export function decoration(d){
 const root=new T.Group()
 if(d.kind==='tree'){
  const trunk=mesh(new T.CylinderGeometry(.045,.06,.7,7),'#876249')
  trunk.position.y=.35
  const crown=mesh(new T.IcosahedronGeometry(.37,1),'#58a780')
  crown.position.y=.7;root.add(trunk,crown)
 }else{
  const patch=mesh(new T.CircleGeometry(.5,48).rotateX(-Math.PI/2),d.kind==='water'?'#55b4ce':'#90c977')
  patch.position.y=.001;root.add(patch)
 }
 root.position.set(d.east,.12,-d.north);root.scale.setScalar(d.size)
 return root
}
