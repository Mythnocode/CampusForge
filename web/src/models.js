import * as T from 'three'
import {OBJLoader} from 'three/examples/jsm/loaders/OBJLoader.js'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'


export async function parseModel(bytes,format){
 const manager=new T.LoadingManager()
 manager.setURLModifier(url=>{
   if(!url.startsWith('blob:')&&!url.startsWith('data:'))throw Error('仅支持内嵌资源')
   return url
 })
 let model
 if(format==='glb'){
   if(new DataView(bytes).getUint32(0,true)!==0x46546c67)throw Error()
   model=(await new GLTFLoader(manager).parseAsync(bytes,'')).scene
 }else{
   const text=new TextDecoder().decode(bytes)
   if(!/^v\s/m.test(text)||!/^f\s/m.test(text))throw Error()
   model=new OBJLoader(manager).parse(text)
 }
 let triangles=0
 model.traverse(o=>{
   if(o.isLight)o.visible=false
   if(!o.isMesh)return
   triangles+=(o.geometry.index||o.geometry.attributes.position).count/3
   o.castShadow=o.receiveShadow=true
   if(format==='obj'&&!o.geometry.attributes.color)o.material=new T.MeshStandardMaterial({color:0xdec6a7,side:T.DoubleSide})
 })
 if(!triangles||triangles>500000)throw Error()
 const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3())
 const span=Math.max(size.x,size.z)
 if(!(span>0&&size.y>0&&Number.isFinite(size.length())))throw Error()
 const center=box.getCenter(new T.Vector3())
 const offset=new T.Group(),root=new T.Group()
 offset.add(model);offset.position.set(-center.x,-box.min.y,-center.z)
 root.add(offset)
 root.userData.span=span
 return root
}
export function dispose(o){
 o?.traverse(m=>{
  m.geometry?.dispose()
  for(const mat of [m.material].flat())if(mat){
   for(const value of Object.values(mat))if(value?.isTexture)value.dispose()
   mat.dispose()
  }
 })
}