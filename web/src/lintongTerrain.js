import * as T from 'three'

// Map z increases northwards. Approximate relief from Mapzen Terrarium
// 12/3290/1631. Flights/landings inferred from zsb.xpu.edu.cn/info/1074/1230_{3,6}.htm.
// [north foot, south crest, rise] in scene units, not surveyed stair dimensions.
export const flights=[[1140,1120,4],[1068,1056,2.4],[1028,1016,2.4],[988,964,5.2]]
const clamp=v=>Math.max(0,Math.min(1,v))
const grade=(z,n,s)=>clamp((n-z)/(n-s))
function profile(z){
 return 14*grade(z,1152,944)+16*grade(z,944,608)+12*grade(z,608,436)
}

export function makeTerrain(sites,geometry){
 const pads=[]
 for(const a of sites){
  if(a.hidden||a.id===1)continue
  const pts=geometry(a).flat()
  if(!pts.length)continue
  const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1])
  const left=Math.min(...xs),right=Math.max(...xs),south=Math.min(...zs),north=Math.max(...zs)
  const y=a.id===4?14:profile((south+north)/2)
  pads.push({left,right,south,north,y,margin:a.id===30||a.id===35?15:5})
 }
 return (x,z)=>{
  let sum=0,weight=0
  for(const p of pads){
   const d=Math.max(p.left-x,x-p.right,p.south-z,z-p.north)-p.margin
   if(d>=18)continue
   // Blend between adjacent terraces without a height jump at the midpoint.
   const t=clamp(1-d/18),w=t*t/(.0001+(1-t)**2)
   sum+=w*p.y;weight+=w
  }
  let y=(profile(z)+sum)/(1+weight)
  if(z<920||z>1152)return y
  const mix=clamp((65-Math.abs(x-479))/24)*clamp((z-920)/24)
  let terrace=0
  for(const [n,s,rise] of flights)terrace+=rise*grade(z,n,s)
  return y+(terrace-y)*mix
 }
}

export function shapeGround(ground,border,heightAt){
 const g=ground.geometry,p=g.attributes.position
 for(let i=0;i<p.count;i++)p.setZ(i,heightAt(500+p.getX(i),700-p.getY(i)))
 g.computeVertexNormals()
 const vertices=[],indices=[]
 for(let i=0;i<border.length;i++){
  const [x,z]=border[i],[u,v]=border[(i+1)%border.length]
  const count=Math.ceil(Math.hypot(u-x,v-z)/3)
  for(let j=0;j<count;j++){
   const a=x+(u-x)*j/count,b=z+(v-z)*j/count
   vertices.push(a,-1,b,a,heightAt(a,b),b)
  }
 }
 const n=vertices.length/3
 for(let i=0;i<n;i+=2){
  const j=(i+2)%n
  indices.push(i,j,i+1,j,j+1,i+1)
 }
 const wall=new T.BufferGeometry()
 wall.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 wall.setIndex(indices)
 wall.computeVertexNormals()
 return wall
}

export function samplePath(points){
 const out=points.slice(0,1)
 for(let i=1;i<points.length;i++){
  const [a,b]=points[i-1],[x,z]=points[i],n=Math.max(1,Math.ceil(Math.hypot(x-a,z-b)/3))
  for(let j=1;j<=n;j++)out.push([a+(x-a)*j/n,b+(z-b)*j/n])
 }
 return out
}

export function northSteps(box,inst){
 const stone='#dfd6c8',trim='#a99e96',hedge='#608655'
 for(const [n,s,h] of flights){
  const count=Math.round(h/.2),run=(n-s)/count
  for(let i=0;i<count;i++){
   const z=n-(i+.5)*run
   for(const x of [449,508]){
    box(x,.025,z,14,h/count+.046,run+.01,i%2?stone:'#d3cabb')
    if(n===1140)box(x+Math.sign(x-479)*2.7,.43,z,1.35,1.05,run+.01,hedge)
    for(const edge of [-7,7])box(x+edge,.21,z,.42,.66,run+.01,trim)
   }
   for(const side of [-1,1]){
    const x=478.5+side*(n===1140?11.15:12.9)
    box(x,.21,z,n===1140?22.3:18.8,.7,run+.02,i%3?'#93b858':'#a6bf61')
    if(n!==1140)for(const offset of [-8.9,8.9])box(x+offset,.52,z,1,.86,run+.02,hedge)
   }
  }
  if(n!==1140){
   for(let i=0;i<count;i++){
    const z=n-(i+.5)*run
    box(478.5,.025,z,7,h/count+.1,run+.01,i%2?stone:'#cbc0b4')
   }
  }
  for(const x of [457.5,499.5]){
   box(x,.43,n+1.7,3,.86,3,trim)
   box(x,.91,n+1.7,3.2,.15,3.2,stone)
   inst('dome',x,1.95,n+1.7,1.53,1.37,1.53,hedge)
  }
 }
 // Flagstaff above the last flight, clear of the cross path.
 for(let i=0;i<3;i++)box(478.5,.15+i*.3,953,7-i,.3,5-i,stone)
 box(478.5,9,953,.22,17,.22,'#e0ded3')
 inst('dome',478.5,17.6,953,.22,.22,.22,'#f5da7e')
 for(const x of [440,517])for(const z of [1143,1112,1074,1034,995,958]){
  box(x,2.65,z,.27,5.4,.27,'#667081')
  box(x,.54,z,.75,1.12,.75,trim)
  box(x,5.24,z,2.35,.16,.22,'#667081')
  for(const dx of [-1,0,1])inst('dome',x+dx,dx?5.7:6,z,.42,dx?.59:.86,.42,'#fff2c7')
 }
}


// The first sloping parterre carries the school spirit in two rows.
export function schoolParterre(){
 const canvas=document.createElement('canvas')
 canvas.width=1024;canvas.height=512
 const c=canvas.getContext('2d')
 c.fillStyle='#a9c757';c.fillRect(0,0,1024,512)
 c.font='900 200px "Microsoft YaHei",sans-serif'
 c.textAlign='center';c.textBaseline='middle'
 for(const [row,line] of ['团结勤奋','求实创新'].entries()){
  for(const [i,char] of [...line].entries()){
   const x=194+i*212,y=138+row*238
   c.fillStyle='#53712c';c.fillText(char,x,y+7)
   c.fillStyle='#427441';c.fillText(char,x,y)
  }
 }
 let seed=818
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 for(let i=0;i<21000;i++){
  c.fillStyle=i%2?'#e3fc8a42':'#30592135'
  c.fillRect(rand()*1024,rand()*512,2+rand()*6,2+rand()*6)
 }
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const [n,s,h]=flights[0]
 const bed=new T.Mesh(new T.PlaneGeometry(44.6,Math.hypot(n-s,h)),new T.MeshLambertMaterial({map}))
 bed.rotation.x=-Math.PI/2+Math.atan2(h,n-s)
 bed.position.set(478.5,.72+h/2,(n+s)/2)
 bed.receiveShadow=true
 return bed
}

// Level pools only on landings. Leave the cross paths and flights clear.
export function terracePools(scene,box,inst,heightAt){
 const uniforms={deep:{value:new T.Color()},sky:{value:new T.Color()},light:{value:new T.Color()}}
 const water=new T.ShaderMaterial({
  uniforms,
  vertexShader:`
   varying vec3 pos;
   varying vec2 st;
   void main(){
    st=uv;
    pos=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
   }`,
  fragmentShader:`
   varying vec3 pos;
   varying vec2 st;
   uniform vec3 deep,sky,light;
   void main(){
    vec2 nearEdge=min(st,1.-st);
    float edge=smoothstep(0.,.09,min(nearEdge.x*2.,nearEdge.y));
    vec3 eye=normalize(cameraPosition-pos);
    float x=pos.x,z=pos.z;
    float wave=sin(z*3.+sin(x*1.7+z*.6))+sin(z*4.7+x*.4+sin(x*2.3));
    float fade=1.-smoothstep(.24,.95,fwidth(z));
    float shine=smoothstep(1.15,1.95,wave)*fade;
    float band=1.-smoothstep(.0,.4,abs(st.x-.48-eye.x*.27));
    vec3 color=mix(deep,sky,.21+.43*st.y+.12*(1.-eye.y)+.05*wave*fade);
    color=mix(color,light,band*.15+shine*(.37+band*.47));
    gl_FragColor=vec4(color*(.73+.27*edge),1.);
    #include <colorspace_fragment>
   }`
 })
 for(const [n,s] of [[1118,1083],[1054,1041],[1014,993]]){
  const z=(n+s)/2,len=n-s
  const surface=new T.Mesh(new T.PlaneGeometry(39,len-1),water)
  surface.rotation.x=-Math.PI/2
  surface.position.set(478.5,heightAt(478.5,z)+.36,z)
  scene.add(surface)
  box(478.5,.14,z,40,.3,len,'#708e99')
  for(const side of [-1,1]){
   box(478.5+19.75*side,.31,z,.62,.57,len,'#eee1cf')
   box(478.5,.31,z+side*(len-.5)/2,39,.57,.62,'#eee1cf')
   const x=478.5+21.2*side
   box(x,.42,z,1.65,.86,len-1,'#628757')
   for(let i=0;i<len-2;i++)inst('dome',x,.89,s+1.5+i,.59,.35,.6,i%3?'#ef9398':'#ffc7ac')
  }
 }
 return period=>{
  uniforms.deep.value.set([0x3899b0,0x278ea8,0x213f66][period])
  uniforms.sky.value.set([0xa1e9ed,0xb5cce9,0x526e9e][period])
  uniforms.light.value.set([0xfaffff,0xffeeae,0xbceafb][period])
 }
}
