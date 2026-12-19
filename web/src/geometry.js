import * as T from 'three'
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
export function primitive(b){
 const root=new T.Group()
 const rings=b.footprint||[[[-b.width/2,-b.depth/2],[b.width/2,-b.depth/2],[b.width/2,b.depth/2],[-b.width/2,b.depth/2]]]
 for(const ring of rings){
  const geo=new T.ExtrudeGeometry(shape(ring),{depth:b.height,bevelEnabled:false})
  geo.rotateX(-Math.PI/2)
  const house=mesh(geo,b.color||'#f4dfbf')
  root.add(house)
  const roof=mesh(new T.ShapeGeometry(shape(ring)).rotateX(-Math.PI/2),'#607b96')
  roof.position.y=b.height+.04;root.add(roof)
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
export async function build(b,local){
 let root
 if(b.asset||local){
  const data=local||await (await fetch('/asset/'+b.asset)).arrayBuffer()
  root=await parseModel(data,b.format)
  if(b.color)root.traverse(o=>{if(o.isMesh)for(const m of [o.material].flat())m.color?.set(b.color)})
 }else root=primitive(b)
 const size=new T.Box3().setFromObject(root).getSize(new T.Vector3())
 root.userData.native=size.max(new T.Vector3(.001,.001,.001))
 transform(root,b)
 return root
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
