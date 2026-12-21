import * as T from 'three'

// Relative markings, not competition dimensions. Local X spans the short axis.
export function runningTrack(root,c,size){
 const g=new T.Group()
 g.position.copy(c);g.position.y+=.02
 if(size.x>size.z)g.rotateY(Math.PI/2)
 const w=Math.min(size.x,size.z),length=Math.max(size.x,size.z)
 g.scale.set(w/68,1,length/89)
 root.add(g)
 function surface(points,y,color){
  const geom=new T.ShapeGeometry(new T.Shape(points)).rotateX(-Math.PI/2)
  const part=new T.Mesh(geom,new T.MeshStandardMaterial({color}))
  part.position.y=y;part.receiveShadow=true;g.add(part)
 }
 function oval(r,half=16){
  const points=[]
  for(const sign of [1,-1])for(let i=0;i<=64;i++){
   const a=i*Math.PI/64
   points.push(new T.Vector2(sign*r*Math.cos(a),sign*(half+r*Math.sin(a))))
  }
  return points
 }
 const white='#fff4df',red='#c46353'
 for(let i=0;i<=6;i++){
  surface(oval(26-i*1.1),.012*i,white)
  surface(oval(25.88-i*1.1),.012*i+.006,i===6?'#59945d':red)
 }
 function slab(x,z,dx,dz,y=.114,h=.012,color=white){
  const part=new T.Mesh(new T.BoxGeometry(dx,h,dz),new T.MeshStandardMaterial({color}))
  part.position.set(x,y,z);g.add(part)
 }
 for(let i=0;i<10;i++)slab(0,i*5.2-23.4,30,5.2,.095,.01,i%2?'#6da561':'#649c5a')
 for(const side of [-1,1]){
  slab(15*side,0,.14,52)
  slab(0,26*side,30,.14)
  slab(0,19*side,17,.14)
  for(const dir of [-1,1])slab(8.5*dir,22.5*side,.14,7)
 }
 surface(oval(5,0),.104,white)
 surface(oval(4.82,0),.106,'#649c5a')
 slab(0,0,30,.14)
 for(let k=0;k<5;k++)slab(27.6+k,0,.98,34,.35+k*.38,.5,k%2?'#527fac':'#e1e2dc')
 for(let i=-16;i<=16;i+=8)slab(32,i,.18,.18,2.6,5.2)
 for(let i=-12;i<=12;i+=8){
  const roof=new T.Mesh(new T.ConeGeometry(5.55,1.55,4),new T.MeshStandardMaterial({color:'#ffedce'}))
  roof.rotation.y=Math.PI/4;roof.position.set(29,5.9,i);g.add(roof)
 }
}