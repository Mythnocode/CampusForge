import * as T from 'three'
import {mesh} from './geometry'

// Context for single-building renders only. No landscaping is added to the survey.
export function courtyard(layer,target){
 const kind=target.userData.courtyard
 if(!kind)return
 const hall=kind==='hall',lab=kind==='lab'
 const bounds=new T.Box3().setFromObject(target)
 const group=new T.Group()
 group.position.set(target.position.x,0,lab?bounds.max.z:bounds.min.z)
 if(!lab)group.rotateY(Math.PI)
 layer.add(group)
 function place(g,color,x,y,z){
  const obj=mesh(g,color);obj.position.set(x,y,z);group.add(obj);return obj
 }
 function slab(color,x,y,z,w,h,d){return place(new T.BoxGeometry(w,h,d),color,x,y,z)}
 if(kind==='lintong'){
  slab('#cbc4b8',0,.03,3,190,.05,26)
  for(const side of [-1,1]){
   slab('#f3eee1',side*42,.18,23,70,.3,22)
   slab('#749e59',side*42,.35,23,69.5,.1,21.5)
   for(let i=0;i<3;i++){
    const x=side*(16+14*i)
    slab('#507448',x,.84,13,13.96,1.1,1.9)
    place(new T.CylinderGeometry(.09,.16,6,12),'#35454c',x,3,6)
    place(new T.CylinderGeometry(.34,.18,.72,8),'#fff4ce',x,6.28,6)
    place(new T.ConeGeometry(.46,.33,8),'#364547',x,6.8,6)
   }
  }
  return
 }
 const axis=lab?-1:0
 slab('#b4b9b9',axis,.022,13,260,.04,56)
 for(const dir of [-1,1]){
  slab('#efebe0',axis+dir*55,.09,29,100,.12,36)
  slab('#84ae70',axis+dir*55,.16,29.4,99.3,.07,36)
  for(let i=0;i<5;i++){
   const x=axis+dir*(9+i*4.2)
   slab('#48795c',x,.66,12,4.18,.93,1.5)
   slab('#7a9854',x,1.13,12,4.21,.13,1.52)
  }
  for(let i=0;i<10;i++){
   const x=axis+dir*(24+i*6.4),z=i%2?16:6,h=4+Math.sin(i*17)
   place(new T.CylinderGeometry(.16,.25,h,8),'#765744',x,h/2,z)
   for(let k=0;k<4;k++){
    const crown=place(new T.DodecahedronGeometry(2.1+.41*Math.cos(i+k),0),['#346556','#548158','#70955d','#88a958'][k],x+Math.sin(k*2)*1.36,h+k*.77,z+Math.cos(k*2))
    crown.rotation.y=i+k
   }
  }
  for(let i=0;i<2;i++){
   const x=axis+dir*((lab?9:13)+6*i),z=lab?4:2.3,h=(lab?4:7.3)+i*1.45
   place(new T.CylinderGeometry(.16,.33,h,9),'#785543',x,h/2,z)
   for(let j=0;j<24;j++){
    const angle=j*2.4,r=1.7+.45*Math.sin(j*7),up=.55-j*.051
    const leaf=place(new T.OctahedronGeometry(1),['#416943','#668546','#335b44'][j%3],x+Math.sin(angle)*r*.58,h+up,z+Math.cos(angle)*r*.58)
    leaf.scale.set(.48,.14,r*.83);leaf.rotation.order='YXZ';leaf.rotation.set(-up*.75,angle,0)
   }
  }
  if(hall){
   const x=dir*10.6
   place(new T.CylinderGeometry(.09,.145,6,10),'#e7e9e3',x,3,7)
   for(let k=-1;k<=1;k++){
    const arm=place(new T.CylinderGeometry(.045,.06,1.42,8),'#dee3dc',x+k*.37,5.87,7)
    arm.rotation.z=-k*.57
    place(new T.SphereGeometry(.26,10,7),'#fffbe3',x+k*.74,6.69-.27*Math.abs(k),7)
   }
  }
 }
 for(let i=0;i<22;i++)slab('#999f9f',axis,.046,1+i*1.85,10,.006,.027)
}