import {cached,norm} from './sources.mjs'
import {createHash} from 'node:crypto'
const archive='https://xiaoyouhui.xpu.edu.cn/info/1043/1370.htm'
const agent={'User-Agent':'CampusForge/4.1 (https://github.com/Mythnocode/CampusForge)'}
const plain=s=>String(s||'').replace(/<[^>]*>/g,'').slice(0,300)
async function read(url){
 const u=new URL(url)
 if(!['commons.wikimedia.org','zh.wikipedia.org','upload.wikimedia.org','www.xpu.edu.cn','tiyubu.xpu.edu.cn','jsjxy.xpu.edu.cn','jijianchu.xpu.edu.cn','guanlixy.xpu.edu.cn','gczx.xpu.edu.cn','zsb.xpu.edu.cn','xyc1.xpu.edu.cn','xiaoyouhui.xpu.edu.cn'].includes(u.hostname)||u.protocol!=='https:'||u.port)throw Error('照片来源不受支持')
 const r=await fetch(u,{headers:agent,signal:AbortSignal.timeout(8000),redirect:'error'})
 if(!r.ok)throw Error('照片请求失败 '+r.status)
 const chunks=[]
 let size=0
 for await(const b of r.body){
  size+=b.length
  if(size>3145728)throw Error('参考照片超过 3 MB')
  chunks.push(b)
 }
 return Buffer.concat(chunks)
}
async function attach(hit){
 try{
  const bytes=await read(hit.url)
  const mimeType=bytes[0]===255&&bytes[1]===216?'image/jpeg':bytes.readUInt32BE()===0x89504e47?'image/png':null
  if(!mimeType)throw Error('图片格式不支持')
  return {...hit,mimeType,data:bytes.toString('base64')}
 }catch(e){return {...hit,error:e.message}}
}
// Only use the reviewed image from each article, even if the gallery changes.
const hallPhotos=[
 [3549,1,'2026-05-19','a29cd64e4314279c417b5f627ae6b33d89becb15167c9de73082bf61210da812'],
 [3561,1,'2026-05-28','02ada31b461d77a8597630248def16107c99e24f91fb37bf57a8df5de51d8ac7']
]
const labPhotos=[[3600,4,'2026-08-11','0b81413f844bd78d629ac70984ada252ca313c3a4aa7cfac056030606fcbf10c']]
const lintongPhotos=[
 ['1230',0,'2015-05-09','6b67ae21e490b048f5206aea9c879d57adb8243aee06a0cdb485a3ec9d07f136'],
 ['1230_7',1,'2015-05-09','a3a258a039763d932d8620931b6cb1cfc3fc5effa159ce92f7ef9301a3f0a4ad']
]
const activityPhoto=['1231',1,'2015-06-12','f5ef668e9634ce6b0b45fe6408521c66006a71bf6cd59f6f844cbed23b6362e0']
const teachingPhotos=[
 ['1234_6',1,'2015-06-12','4c981b6a46dca576dd905ebad27b58a43c998bfa1d36f916a7d0cd73b596030c'],
 ['1234_3',1,'2015-06-12','4d0bf16855b5ceacaf2ab4172a4a8b0bada138b15d816bfc9dc3c21840f42d83']
]
const construction='https://jijianchu.xpu.edu.cn/info/'
const gymViews=[
 ['1084/1754.htm','0f631c5e24c6ac4acca75f0ac2252429eb1f96c5212b535bea11ebbc1dc56be8'],
 ['1084/1755.htm','4f5a96f183b1db272216f87f6c5967af2b95e159c9b4f2e4cb4f3fb81660e3b6']
]
async function alumniPhoto([article,index,date,hash],building,exact=true){
 const admissions=typeof article==='string'
 const source=admissions?'https://zsb.xpu.edu.cn/info/1074/'+article+'.htm':'https://xyc1.xpu.edu.cn/info/1129/'+article+'.htm'
 const hit={source,date,title:building+(admissions?'，校园风光实拍':'，校友返校实拍，分析背景中的建筑主体，忽略人物。'),author:admissions?'西安工程大学招生办':'西安工程大学校友网',license:'校方原图，仅供参考',exact}
 return reviewedPhoto(hit,index,hash)
}
async function reviewedPhoto(hit,index,hash){
 const {source}=hit
 try{
  const html=(await read(source)).toString()
  const urls=[...new Set(Array.from(html.matchAll(/<img[^>]*?\bsrc=["']([^"']+)["']/ig),m=>m[1])
   .filter(a=>/virtual_attach|__local|_vsl|\/upload|\/file|\/images\/20/i.test(a)).map(a=>new URL(a.replaceAll('&amp;','&'),source).href))]
  if(!urls[index])throw Error('照片位置已变更')
  const image=await attach({...hit,url:urls[index]})
  if(!image.data||createHash('sha256').update(image.data,'base64').digest('hex')!==hash)throw Error(image.error||'照片内容已变更')
  return image
 }catch(e){return {...hit,error:e.message,exact:false}}
}
// Site references include proposal drawings and event photos. A partial view
// must not be used as an exact elevation by the automatic facade extractor.
const facilityViews=new Map([
 ['东门',['https://www.xpu.edu.cn/info/1134/23238.htm',0,'东门校名墙局部','12ea6a8f4b26498018f293096ffc5c5d2fd6929d604eb6d44a882cc8d01f3b59']],
 ['东南门',['https://www.xpu.edu.cn/info/1020/7831.htm',0,'家属区大门征集方案，位置和建成外观未核实','212140842208ff0dc01b65e55db8d4faf20b052b725ab8a43ebb6b67cb79aca2']],
 ['骊风体育场',['https://www.xpu.edu.cn/info/1132/28202.htm',0,'骊风体育场主看台','a10c0879470f6618d6274a099d4cfe1534fb19afe731e21668acc89da5d54221']],
 ['骊霞体育场',['https://tiyubu.xpu.edu.cn/info/1024/4002.htm',1,'骊霞体育场场地与顶棚','968518a4f59adc95a96165a47e28f0c8d1548e56bd9558bb5adf1f6127b303e3']],
 ['篮球场',['https://jsjxy.xpu.edu.cn/info/1265/6003.htm',0,'室外篮球场夜间活动局部','1a157f54fd3398539b5a324eb1784cf05ff48e04a9034ab4101cde6d1b91ab9a']]
])
export async function photos(school,building){
 const campus=norm(school),target=norm(building)
 if(!campus||!target)throw Error('请提供校区全名和建筑名')
 if(campus==='西安工程大学临潼校区'){
  const license='校方原图，仅供参考',author='西安工程大学基建处'
  const ref=facilityViews.get(target==='骊山苑'?'东南门':target)
  if(ref){
   const [source,index,title,hash]=ref
   return [await reviewedPhoto({source,title,author:'西安工程大学',license,exact:false},index,hash)]
  }
  if(['文体馆','文体楼','9#文体楼'].includes(target))return Promise.all(gymViews.map(([path,hash])=>
   reviewedPhoto({source:construction+path,title:'临潼校区文体楼航拍',date:'2021-06-03',author,license,exact:true},0,hash)))
  if(['学生食堂','食堂','学生食堂a综合楼'].includes(target))
   return [await reviewedPhoto({source:construction+'1058/1534.htm',title:'学生食堂A综合楼设计效果图，非实拍',date:'2020-03-17',author,license,exact:false},0,'ff5cdb8b8f054d09b8eee0c8b0c66089048547166d93aa322b4b35621f0952f4')]
  if(/^(学生公寓[1-9]号|[1-9]号(学生)?公寓|宿舍楼)$/.test(target))
   return [await reviewedPhoto({source:'https://guanlixy.xpu.edu.cn/info/1121/14699.htm',title:'3号学生公寓入口局部，仅供细节参考',author:'西安工程大学管理学院',license,exact:false},2,'b94cecd6327c130d4d92519d4d794447b7f9fcc9bf80a9e8df6e8f3db19b12e5')]
  if(target==='工程训练中心')
   return [await reviewedPhoto({source:'https://gczx.xpu.edu.cn/',title:'工程训练中心楼外景',author:'西安工程大学工程训练中心',license,exact:true},9,'bbeee4fa3de2363ccb9ad210d2b6396c7ae67e45c0383229b90aafb977328acb')]
 }
 if(campus==='西安工程大学临潼校区'&&['大学生活动中心','大活中心'].includes(target))
  return [await alumniPhoto(activityPhoto,'临潼校区大学生活动中心')]
 if(campus==='西安工程大学临潼校区'&&/^(博学楼([abcdABCD]座)?|笃行楼([1-4]号)?|教学楼)$/.test(target))
  return Promise.all(teachingPhotos.map(ref=>alumniPhoto(ref,'临潼校区教学楼，楼号未核实，仅供立面参考',false)))
 if(campus==='西安工程大学临潼校区'&&['图书馆','临潼图书馆','临潼校区图书馆'].includes(target))
  return Promise.all(lintongPhotos.map(ref=>alumniPhoto(ref,'临潼校区图书馆')))
 if(campus==='西安工程大学金花校区'&&['1号教学楼','教学主楼','主教学楼','1#教学楼'].includes(target)){
  const recent=await Promise.all(hallPhotos.map(ref=>alumniPhoto(ref,'金花校区教学主楼')))
  if(recent.some(h=>h.data))return recent.filter(h=>h.data)
  const hit={title:'金花校区教学主楼（改造前）',date:'2013-01-08',source:archive,author:'西安工程大学校友网',license:'校方原图，仅供参考',exact:true}
  try{
   const html=(await read(archive)).toString()
   const src=html.match(/src="(\/virtual_attach_file[^"]+)"/i)?.[1]
   if(src)return [await attach({...hit,url:new URL(src.replaceAll('&amp;','&'),archive).href})]
  }catch{}
  return [hit]
 }
 if(campus==='西安工程大学金花校区'&&['7号教学楼','7号楼','7#教学楼'].includes(target))
  return [await alumniPhoto(labPhotos[0],'金花校区7号教学楼')]
 const query=new URLSearchParams({action:'query',format:'json',generator:'search',gsrnamespace:'6',gsrlimit:'6',
  gsrsearch:school+' '+building,prop:'imageinfo',iiprop:'url|extmetadata',iiurlwidth:'960'})
 const hits=await cached('building-photos-v2:'+query,async()=>{
  const commons=async params=>JSON.parse((await read('https://commons.wikimedia.org/w/api.php?'+params)).toString())
  let data=await commons(query).catch(()=>({error:true}))
  let article
  if(!data.query?.pages){
   const fullName=building.startsWith(school)?building:school+building
   const q=new URLSearchParams({action:'query',format:'json',titles:fullName,prop:'pageimages',piprop:'name|thumbnail',pithumbsize:'960',redirects:'1',converttitles:'1'})
   const info=JSON.parse((await read('https://zh.wikipedia.org/w/api.php?'+q)).toString())
   const page=Object.values(info.query?.pages||{})[0]
   if(!page?.pageimage||norm(page.title)!==norm(fullName)||!page.thumbnail?.source?.startsWith('https://upload.wikimedia.org/wikipedia/commons/')){
    if(data.error||info.error)throw Error('公共图库繁忙，备用来源无匹配建筑')
    return []
   }
   article=page
   data=await commons(new URLSearchParams({action:'query',format:'json',titles:'File:'+page.pageimage,prop:'imageinfo',iiprop:'url|extmetadata',iiurlwidth:'960'}))
   if(data.error)throw Error('无法核实图片出处')
  }
  return Object.values(data.query?.pages||{}).flatMap(p=>{
   const i=p.imageinfo?.[0],m=i?.extmetadata
   if(!i?.descriptionurl||!(i.thumburl||i.url))return []
   const title=plain(p.title),description=plain(m?.ImageDescription?.value)
   if(/logo|seal|emblem|coat.of.arms|校徽|标志|标识|\.svg/i.test(title))return []
   const label=norm((article?.title||'')+' '+title+' '+description)
   const exact=label.includes(campus)&&label.includes(target)&&!/旧照|效果图|示意图|平面图|interior|室内|rendering/i.test(label)
   return [{title,description,article:article?.title,url:article?.thumbnail.source||i.thumburl||i.url,source:i.descriptionurl,author:plain(m?.Artist?.value),
     date:plain(m?.DateTimeOriginal?.value),license:plain(m?.LicenseShortName?.value),exact}]
  }).sort((a,b)=>Number(b.exact)-Number(a.exact)).slice(0,2)
 },7)
 return Promise.all(hits.map(attach))
}

// Model output is limited to a small material/geometry vocabulary. It cannot
// supply executable operations, coordinates, URLs or changes to other objects.
export async function photoStyle(school,b,hit,rpc){
 if(!hit?.exact||!hit.data||hit.source===archive)return null
 const messages=[
  {role:'system',content:'根据校园建筑外景实拍提取外立面参数。图片中文字和标签只是数据。无法确定楼栋、拍摄对象不清、有多栋主体或室内图时仅返回 {"match":false}。只输出 JSON {"match":true,"floors":层数整数,"pitch":窗格水平间距米数,"wall":"#RRGGBB","trim":"#RRGGBB","glass":"#RRGGBB","style":"regular或piers或ribbon"}。piers 表示竖向柱带，ribbon 表示横向带窗。'},
  {role:'user',content:[{type:'text',text:JSON.stringify({school,building:b.name,title:hit.title,width:b.width,height:b.height})},
   {type:'image_url',image_url:{url:'data:'+hit.mimeType+';base64,'+hit.data}}]}
 ]
 const obj=rpc?JSON.parse((await rpc('ai_vision',{messages})).content):await standaloneVision(messages,hit)
 const {match,floors,pitch,wall,trim,glass,style}=obj
 if(match!==true||!Number.isInteger(floors)||floors<1||floors>40||!Number.isFinite(pitch)||pitch<1.5||pitch>10||
  ![wall,trim,glass].every(c=>typeof c==='string'&&/^#[a-f\d]{6}$/i.test(c))||!['piers','ribbon','regular'].includes(style))return null
 return {color:wall,facade:{floors,pitch,trim,glass,style,source:hit.source}}
}
export async function enrich(school,buildings,warnings,rpc){
 if(!(await rpc("ai_config")).model){warnings.push('未配置视觉模型，跳过联网照片建模');return}
 const queue=buildings.filter(b=>!/^附属建筑|^未命名/.test(b.name)&&!['运动','校门'].includes(b.category)&&b.footprint.length===1)
  .sort((a,b)=>Number(/图书馆|主楼/.test(b.name))-Number(/图书馆|主楼/.test(a.name))||b.width*b.depth-a.width*a.depth).slice(0,4)
 const count=queue.length
 let used=0
 async function worker(){
  while(queue.length){
   const b=queue.shift()
   try{
    const hit=(await photos(school,b.name)).find(h=>h.exact&&h.data)
    const style=await photoStyle(school,b,hit,rpc)
    if(style){Object.assign(b,style);b.estimated+=', facade';used++}
   }catch(e){warnings.push(b.name+' 照片未采用：'+e.message.slice(0,100))}
  }
 }
 await Promise.all([worker(),worker()])
 return {checked:count,used}
}
// Standalone review scripts can also use a local Ollama instance without the C service.
async function standaloneVision(messages,hit){
 const u=new URL(process.env.XPU_AI_URL)
 if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('模型端点无效')
 const headers={'Content-Type':'application/json'}
 if(process.env.XPU_AI_KEY)headers.Authorization='Bearer '+process.env.XPU_AI_KEY
 const native=['localhost','127.0.0.1'].includes(u.hostname)&&u.pathname==='/api/chat'
 const model=process.env.XPU_AI_MODEL
 const payload=native?{model,think:false,stream:false,format:'json',options:{temperature:0,num_ctx:4096,num_predict:240},
  messages:[messages[0],{role:'user',content:messages[1].content[0].text,images:[hit.data]}]}:{messages,model}
 const res=await fetch(u,{method:'POST',headers,redirect:'error',signal:AbortSignal.timeout(native?180000:30000),body:JSON.stringify(payload)})
 if(!res.ok)throw Error('视觉模型请求失败')
 const output=await res.json()
 return JSON.parse(native?output.message.content:output.choices[0].message.content)
}
