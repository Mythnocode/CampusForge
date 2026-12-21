import * as T from 'three'

// Campus-wide architectural vocabulary, not a room-by-room survey.
// https://zsb.xpu.edu.cn/info/1074/1234_6.htm and 1234_3.htm
export function teachingBlock(b){
 const root=new T.Group(),groups=new Map()
 const brick=b.color||(b.id<9?'#d38a6c':'#c98065')
 const stone='#fff0d6',roof='#8e9fbd',glass='#6495bb',frame='#b6cbd2'
 const h=b.height,level=h/5
 function slab(ring,color,y,depth,wall){
  const shape=new T.Shape(ring.map(([x,z])=>new T.Vector2(x,z)))
  const geo=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false}).rotateX(-Math.PI/2)
  const part=new T.Mesh(geo,new T.MeshStandardMaterial({color}))
  part.position.y=y;part.userData={outline:true,wall}
  part.castShadow=part.receiveShadow=true
  root.add(part)
 }
 for(const [index,ring] of b.footprint.entries()){
  slab(ring,brick,0,h-.55,true)
  slab(ring,roof,h-.55,.55,false)
  const sign=T.ShapeUtils.isClockWise(ring.map(p=>new T.Vector2(...p)))?-1:1
  for(let i=0;i<ring.length;i++){
   const [x,z]=ring[i],[a,c]=ring[(i+1)%ring.length]
   const length=Math.hypot(a-x,c-z)
   if(length<.5)continue
   const dx=(a-x)/length,dz=(c-z)/length,nx=sign*dz,nz=-sign*dx
   const angle=Math.atan2(dz,dx),mid=length/2
   function piece(color,u,y,w,height,d,offset){
    const m=new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(w,height,d))
    m.setPosition(x+dx*u+nx*offset,y,-z-dz*u-nz*offset)
    if(!groups.has(color))groups.set(color,[])
    groups.get(color).push(m)
   }
   piece(stone,mid,h-.62,length+.15,.58,.98,.33)
   // Preserve the curved wing. Narrow chord windows follow its actual outline.
   if(length<6){
    if(b.id===6)for(let f=0;f<5;f++)piece(glass,mid,(f+.46)*level,length*.73,level*.6,.14,.11)
    continue
   }
   const tower=index===0&&length>44&&Math.abs(nx)>.9
   const portal=index===0&&length>45&&nz>.9
   const count=Math.max(1,Math.round(length/4.25)),bay=length/count
   for(let j=0;j<count;j++){
    const u=(j+.5)*bay
    if(portal&&Math.abs(u-mid)<9)continue
    if(tower&&[.16,.84].some(t=>Math.abs(u-length*t)<4))continue
    if(j%3===0)piece(stone,j*bay,h*.49,.44,h*.97,.64,.27)
    for(let f=0;f<5;f++){
     const y=(f+.46)*level
     piece(glass,u,y,bay*.76,level*.6,.19,.14)
     piece(frame,u,y,.097,level*.6,.09,.29)
     piece(stone,u,y-level*.31,bay*.82,.13,.43,.2)
    }
   }
   if(tower)for(const u of [length*.16,length*.84]){
    piece(brick,u,h*.525,8,h*1.05,2,.93)
    piece(glass,u,h*.49,5.4,h*.94,1.3,2.45)
    for(let k=-2;k<=2;k++)piece(stone,u+k*1.31,h*.49,.13,h*.95,.2,3.14)
    for(let k=1;k<=10;k++)piece(stone,u,k*h*.095,5.66,k%2?.11:.33,.32,3.15)
    piece(stone,u,h*.976,6,.42,2.1,2.45)
   }
   if(portal){
    piece(stone,mid,h*.56,19,h*.76,1.45,.68)
    for(let j=-5;j<=5;j++)for(let f=1;f<=4;f++)
     piece(glass,mid+j*1.56,(f+.42)*level,.72,level*.68,.18,1.5)
    piece(glass,mid,level*.44,17,level*.88,.28,.29)
    for(let j=-2;j<=2;j++)piece(stone,mid+j*4,level*.45,.46,level*.9,.6,1.48)
    piece(brick,mid,level*.91,17,.45,3.5,1.81)
    for(let k=0;k<4;k++)piece('#c4b6a8',mid,k*.16+.09,17,.17,4-k*.68,(4-k*.68)/2)
   }
  }
 }
 for(const [color,matrices] of groups){
  const part=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color}),matrices.length)
  matrices.forEach((m,i)=>part.setMatrixAt(i,m))
  part.userData={glass:color===glass,wall:color===brick}
  part.receiveShadow=true
  root.add(part)
 }
 return root
}