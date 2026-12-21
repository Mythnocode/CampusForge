// Calibrated from alumni photos. Placement and elevations stay in campus coordinates.
const alumni=id=>'https://xyc1.xpu.edu.cn/info/1129/'+id+'.htm'
export const currentHall={kind:'hall',floors:7,pitch:3.5,glass:'#668295',wall:'#f2e6d9',trim:'#fff8e9',source:alumni(3549)}
export const laboratory={kind:'lab',floors:6,pitch:3.2,glass:'#699cb4',wall:'#bc8072',trim:'#f4e4cc',source:alumni(3600)}
export const library={kind:'library',floors:6,pitch:3,glass:'#567892',wall:'#dbd6ca',trim:'#ede7db',source:'https://www3.xpu.edu.cn/info/1020/1811.htm'}

export function elevation(piece,len,h,s,floors,main,ny){
 const hall=s===currentHall,lab=s===laboratory,lib=s===library
 const level=h/floors,mid=len/2,stone='#bbb9b4',red='#bf6656',metal='#364854'
 const lobby=main&&ny>.8&&len>16&&len<26
 const stair=lab&&ny<-.8&&len>42&&len<56
 const entry=lib&&ny>.8&&len>60
 const center=stair?len*.72:mid
 const at=(c,y,w,d,t,z)=>piece(c,center,y,w,d,t,z)
 piece(s.trim,mid,h-.18,len,.36,.5,.16)
 piece(stone,mid,.22,len,.44,.22,.08)
 if(hall)piece(red,mid,level,len,2*level,.1,.035)
 for(let k=1;k<floors;k++){
  if(lobby&&k>2)continue
  piece(hall&&k<2?'#cc7361':s.trim,mid,k*level,len,lab?.12:.21,.24,.1)
  if(lab)piece(s.trim,mid,k*level-.2,len,.055,.17,.08)
 }
 const count=lobby?5:Math.floor(len/s.pitch+.23)
 if(!count)return
 const bay=len/count
 for(let j=0;j<count;j++){
  const u=bay*(j+.5)
  if((stair||entry)&&Math.abs(u-center)<(stair?6:10))continue
  if(lobby){
   piece(s.trim,u-bay/2,h/2+level,.73,h-2*level,.51,.23)
   for(let row=0;row<10;row++){
    const v=(2.25+row*.5)*level
    piece(s.glass,u,v,bay*.65,level*.28,.15,.14)
    for(const side of [-1,1])piece(metal,u+side*bay*.125,v,.06,level*.28,.06,.24)
    if(row%2===0)piece(s.trim,u,v-level*.25,bay,.21,1,.48)
   }
   continue
  }
  const w=bay*(lib?.99:.72)
  if(!lab)piece(lib?metal:s.trim,u-bay/2,h/2,lib?.23:.34,h,.48,.22)
  for(let f=0;f<floors;f++){
   const v=level*(f+.51),d=level*(lib?.84:.61)
   piece((f*17+j*3)%7===0?'#7895a5':s.glass,u,v,w,d,.12,.14)
   piece(s.trim,u,v-d/2,w+.13,.11,.34,.19)
   for(const dir of [-1,1])piece(metal,u+dir*w/6,v,.061,d,.055,.23)
   piece(lib?metal:'#a5b1b0',u,v+d*.19,w,.065,.05,.23)
   if(!lib&&f>0&&(j*7+f*13)%3===0){
    piece('#e9e4d8',u+.46,v-d/2-.29,.8,.44,.39,.34)
    piece('#8d9694',u+.56,v-d/2-.29,.45,.28,.04,.55)
   }
  }
 }
 if(!lobby&&!stair&&!entry)return
 const span=stair?12:20,offset=stair?2.3:1
 const landing=stair?1.24:lobby?1.83:.75,top=level*(lobby?1.88:1.21)
 if(!lobby){
  at(stair?s.wall:s.trim,h/2,span+.6,h+.42,offset,.5*offset)
  at('#679caf',(h+top)/2,stair?6:span,h-top,.16,offset+.04)
  const glassWidth=stair?6:span,panels=stair?8:12
  for(let i=0;i<=panels;i++)piece('#c2d0d1',center+glassWidth*(i/panels-.5),(h+top)/2,.1,h-top,.24,offset+.14)
  for(let i=0;i<=floors*2;i++)at('#b6cbcf',top+(h-top)*i/(floors*2),glassWidth,.088,.19,offset+.12)
  at(s.trim,h+.22,span+1,.45,offset+1,offset/2)
 }
 const w=span*.86,z=offset+3.2
 at(lobby?red:'#d1a882',top/2,span,top,offset+.25,offset/2)
 const doors=stair?4:lobby?8:w
 at(metal,(top+landing)/2,doors,top-landing,.15,offset+.22)
 for(let i=0;i<=10;i++)piece('#b9c6c9',center+doors*(i/10-.5),(top+landing)/2,.09,top-landing,.14,offset+.36)
 at(lobby?'#b74434':s.trim,top,span+.9,.46,z,z/2)
 at(lobby?'#873a32':metal,top-.06,span+.7,.21,.12,z+.06)
 for(const side of [-1,1])piece(lobby?red:s.trim,center+side*(w/2+.34),top/2,.55,top,.6,z-.42)
 if(stair)for(const side of [-1,1]){
  for(let i=0;i<=4;i++)piece(stone,center+side*(w/2+.55),landing+.4,.15,.9,.15,z+1.4+i*.75)
  piece('#e4e2da',center+side*(w/2+.55),landing+.86,.12,.12,3.2,z+2.86)
 }
 const steps=Math.ceil(landing/.155)
 for(let i=0;i<steps;i++){
  const depth=z+1.4+(steps-i)*.34
  at(i%2?'#bbbaba':'#c6c5c2',(i+.5)*landing/steps,w+1,landing/steps,depth,depth/2)
  if(stair)at('#e1ae45',(i+.92)*landing/steps,w+1,.035,.08,depth)
 }
 for(const side of [-1,1])for(let i=0;i<=steps;i++){
  const height=landing*(i+1)/steps+.36
  piece(stone,center+side*(w/2+.68),height/2,.39,height,.35,z+1.25+(steps-i)*.34)
 }
}
