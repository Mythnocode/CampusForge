import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js'
import {build,shape,decoration,mesh,transform} from './geometry'
import {courtyard} from './courtyard'
import {dispose} from './models'

const vector=([e,n],up=0)=>new T.Vector3(e,up,-n)
export function editor(canvas,handlers){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,1,50000)
 const sun=new T.DirectionalLight(0xfff1d7,2)
 sun.position.set(-400,900,350)
 const sky=new T.HemisphereLight(0xffffff,0xd4dfeb,1.8)
 const controls=new OrbitControls(camera,canvas)
 controls.maxPolarAngle=Math.PI*.48
 controls.minZoom=.005;controls.maxZoom=60
 const handle=new TransformControls(camera,canvas)
 handle.setSize(.75);handle.setSpace('local')
 const selection=new T.Box3Helper(new T.Box3(),0xe46a28)
 const path=new T.Group()
 scene.add(sky,sun,handle,selection,path)
 selection.visible=false
 let layer=new T.Group(),targets=new Map(),generation=0,clicked,drag=false,extent,center,mode='translate'
 let selected=null,ghost=null
 let labels=[],framing=[]
 function draw(){
  const occupied=[]
  if(!labels.length){renderer.render(scene,camera);return}
  camera.updateMatrixWorld()
  for(const {node,point,width} of labels){
   const v=point.clone().project(camera)
   const x=(1+v.x)*canvas.clientWidth/2,y=(1-v.y)*canvas.clientHeight/2
   node.style.visibility='hidden'
   if(x<width/2||x>canvas.clientWidth-width/2||y<16||y>canvas.clientHeight-16||
     occupied.some(([a,b,d])=>Math.abs(y-b)<29&&Math.abs(x-a)<(width+d)/2+7))continue
   occupied.push([x,y,width])
   node.style.transform='translate('+Math.round(x-width/2)+'px,'+Math.round(y-12)+'px)'
   node.style.visibility='visible'
  }
  renderer.render(scene,camera)
 }
 function size(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  renderer.setSize(w,h,false)
  Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2})
  camera.updateProjectionMatrix();draw()
 }
 new ResizeObserver(size).observe(canvas)
 controls.addEventListener('change',draw)
 handle.addEventListener('change',draw)
 handle.addEventListener('dragging-changed',e=>{
   controls.enabled=!e.value
   if(e.value){drag=true;clicked=null}
   else if(handle.object){
     const o=handle.object,v=o.userData.native
     const round=n=>Math.round(n*100)/100
     handlers.change({east:round(o.position.x),north:round(-o.position.z),yaw:round(-o.rotation.y*180/Math.PI),
       width:round(v.x*o.scale.x),height:round(v.y*o.scale.y),depth:round(v.z*o.scale.z)})
   }
 })
 handle.addEventListener('objectChange',()=>{if(handle.object)selection.box.setFromObject(handle.object)})
 function cameraView(az=.45,el=.94,id,zoom){
  const target=targets.get('buildings:'+id)
  const bounds=target?new T.Box3().setFromObject(target):null
  const mid=bounds?bounds.getCenter(new T.Vector3()):center
  const span=bounds?bounds.getSize(new T.Vector3()).length()*1.75:extent
  controls.target.copy(mid)
  camera.position.copy(mid).addScaledVector(new T.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)),18000)
  camera.zoom=zoom||Math.min(canvas.clientWidth,canvas.clientHeight)/Math.max(5,span)
  camera.updateProjectionMatrix();controls.update()
  if(!target&&!zoom&&framing.length){
   // Feed the projected corners back into the camera to avoid clipped or tiny maps.
   camera.updateMatrixWorld()
   let spanX=0,spanY=0
   for(const p of framing){
    const v=p.clone().project(camera)
    spanX=Math.max(spanX,Math.abs(v.x));spanY=Math.max(spanY,Math.abs(v.y))
   }
   camera.zoom=T.MathUtils.clamp(camera.zoom*.91/Math.max(.01,spanX,spanY),controls.minZoom,controls.maxZoom)
   camera.updateProjectionMatrix()
  }
  draw()
 }
 function select(key,tool=mode,show=true){
  if(selected!==key)clearGhost()
  selected=key;mode=tool
  handle.detach()
  const o=targets.get(key)
  selection.visible=!!o
  if(o)selection.box.setFromObject(o)
  if(o?.userData.native&&show){
   handle.setMode(tool)
   handle.setSpace(tool==='translate'?'world':'local')
   handle.showX=handle.showZ=tool!=='rotate'
   handle.showY=tool!=='translate'
   handle.attach(o)
  }
  draw()
 }
 function clearGhost(){
   if(!ghost)return
   layer.remove(ghost);dispose(ghost);ghost=null
   const o=targets.get(selected);if(o)o.visible=true
 }
 function preview(kind,v){
  const o=targets.get(selected)
  if(kind==='buildings'&&o?.userData.native&&!ghost){
    transform(o,v)
    if(v.color)o.traverse(m=>{if(m.isMesh&&(v.asset||m.userData.wall))for(const mat of [m.material].flat())mat.color?.set(v.color)})
    selection.box.setFromObject(o)
  }else if(kind==='buildings'&&ghost){
    transform(ghost,v)
  }else if(kind==='roads'){
    clearGhost();if(o)o.visible=false
    ghost=road(v,0xf78c41);layer.add(ghost)
  }else if(kind==='decor'){
    clearGhost();if(o)o.visible=false
    ghost=decoration(v);layer.add(ghost)
  }
  draw()
 }
 async function stage(b,data){
  const model=await build(b,data)
  clearGhost();handle.detach()
  const old=targets.get(selected);if(old)old.visible=false
  ghost=model;layer.add(ghost);draw()
  return model.userData.native
 }
 function road(v,color){
   const a=vector(v.a,.06),b=vector(v.b,.06)
   const o=mesh(new T.BoxGeometry(a.distanceTo(b)||.01,.1,v.width),color||'#a9b5b9')
   o.position.lerpVectors(a,b,.5);o.rotation.y=Math.atan2(a.z-b.z,b.x-a.x)
   return o
 }
 function route(points){
   for(const o of [...path.children]){path.remove(o);dispose(o)}
   if(points?.length){
    for(let i=1;i<points.length;i++){
      const o=road({a:points[i-1],b:points[i],width:5},'#1687ff')
      o.position.y=1;path.add(o)
    }
    for(const [p,col] of [[points[0],'#139474'],[points.at(-1),'#ed5936']]){
      const o=mesh(new T.CylinderGeometry(5,5,12,24),col);o.position.copy(vector(p,6));path.add(o)
    }
   }
   draw()
 }
 async function load(s,first=false){
   const token=++generation
   const next=new T.Group(),index=new Map()
   const add=(o,key)=>{if(key){index.set(key,o);o.userData.key=key}next.add(o)}
   const night=s.environment.period===2
   scene.background=new T.Color(night?'#192f49':'#e5ecef')
   sun.intensity=night?.7:2;sky.intensity=night?.8:1.8
   const geo=new T.ShapeGeometry(shape(s.boundary)).rotateX(-Math.PI/2)
   const ground=mesh(geo,['#bfd8bc','#a7cbad','#dfc69c','#e2e6ef'][s.environment.season||0])
   add(ground)
   const box=new T.Box3().setFromObject(ground)
   center=box.getCenter(new T.Vector3())
   framing=s.boundary.map(p=>vector(p))
   for(const b of s.buildings){
    const radius=Math.hypot(b.width,b.depth)/2
    for(const x of [-radius,radius])for(const y of [-radius,radius])
     framing.push(new T.Vector3(b.east+x,b.height,-b.north+y))
   }
   const dims=box.getSize(new T.Vector3())
   extent=Math.max(dims.x,dims.z)*1.22
   const grid=new T.GridHelper(Math.ceil(extent/50)*50,Math.min(250,Math.ceil(extent/50)*5),0x789b95,0x92adb0)
   grid.position.copy(center);grid.position.y=.02
   grid.material.transparent=true;grid.material.opacity=.23
   if(handlers.editing())add(grid)
   else dispose(grid)
   for(const r of s.roads)add(road(r),'roads:'+r.id)
   for(const d of s.decor)add(decoration(d),'decor:'+d.id)
   for(const b of s.buildings){
     try{add(await build(b),'buildings:'+b.id)}
     catch{handlers.error('模型读取失败：'+b.name);add(await build({...b,asset:null,color:'#dd6655'}),'buildings:'+b.id)}
   }
   if(token!==generation){dispose(next);return}
   clearGhost();handle.detach();selection.visible=false
   scene.remove(layer);dispose(layer);layer=next;scene.add(layer);targets=index
   for(const {node} of labels)node.remove()
   labels=[]
   if(!handlers.editing()){
    const important=b=>['图书馆','北门','西门','学生食堂','田径场'].includes(b.name)
    for(const b of [...s.buildings].sort((a,b)=>important(b)-important(a))){
     if(b.name.startsWith('附属建筑'))continue
     const node=document.createElement('button')
     node.textContent=b.name;node.className='pin'+(important(b)?' landmark':'')
     node.onclick=()=>handlers.click('buildings:'+b.id,[b.east,b.north],false)
     canvas.parentElement.appendChild(node)
     labels.push({node,point:new T.Vector3(b.east,b.height+6,-b.north)})
    }
   }
   for(const label of labels)label.width=label.node.offsetWidth
   size()
   if(first)cameraView()
   draw()
 }
 const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0)
 canvas.addEventListener('pointerdown',e=>{if(!handle.dragging){drag=false;clicked=[e.clientX,e.clientY]}})
 canvas.addEventListener('pointerup',e=>{
   if(drag||!clicked||e.button||Math.hypot(e.clientX-clicked[0],e.clientY-clicked[1])>5)return
   const rect=canvas.getBoundingClientRect()
   ray.setFromCamera({x:(e.clientX-rect.left)/rect.width*2-1,y:1-(e.clientY-rect.top)/rect.height*2},camera)
   const p=ray.ray.intersectPlane(plane,new T.Vector3())
   if(!p)return
   let o=ray.intersectObjects([...targets.values()],true)[0]?.object
   while(o&&!o.userData.key)o=o.parent
   handlers.click(o?.userData.key,[+p.x.toFixed(2),+(-p.z).toFixed(2)],e.shiftKey)
 })
 return {load,select,preview,stage,cameraView,route,draw,clean(solo){
  handle.detach();selection.visible=false
  if(solo){
   const target=targets.get('buildings:'+solo)
   if(!target)throw Error('建筑不存在')
   for(const child of layer.children)child.visible=child===target
   const base=mesh(new T.PlaneGeometry(200000,200000).rotateX(-Math.PI/2),'#d4dfdc')
   courtyard(layer,target)
   base.castShadow=false
   layer.add(base)
   const bounds=new T.Box3().setFromObject(target),center=bounds.getCenter(new T.Vector3())
   const radius=bounds.getSize(new T.Vector3()).length()*.63
   renderer.shadowMap.enabled=true
   renderer.shadowMap.type=T.PCFSoftShadowMap
   sun.position.copy(center).add(new T.Vector3(-1,1.5,camera.position.z<center.z?-1:1).multiplyScalar(radius*2))
   sun.target.position.copy(center);scene.add(sun.target)
   sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
   Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,far:radius*8})
   sun.shadow.camera.updateProjectionMatrix()
   sun.shadow.normalBias=.048;sun.shadow.bias=-.0001
   target.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true})
  }
  draw()
 }}
}