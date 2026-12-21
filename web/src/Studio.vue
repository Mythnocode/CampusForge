<script setup>
import {ref,computed,watch,onMounted,nextTick} from 'vue'
import {rpc,upload,params,campus,page,draft,useDraft,observe} from './api'
import {isHall,photoStyle} from './facades'
import {editor} from './editor'
import './studio.css'
const {snapshot}=defineProps(['snapshot'])
const state=ref(snapshot.state),revision=ref(snapshot.revision),session=ref(draft)
const campuses=ref([]),canvas=ref(),kind=ref('buildings'),chosen=ref([]),form=ref(null),filter=ref('')
const historyRows=ref([]),dialog=ref(),panel=ref(''),message=ref(''),results=ref(''),loading=ref(true)
const from=ref(+params.get('from')||state.value.buildings[0]?.id),to=ref(+params.get('to')||(campus==='jinhua'&&state.value.buildings.find(b=>b.name==='图书馆')?.id)||state.value.buildings[1]?.id)
const mode=ref('translate'),pick=ref(''),dirty=ref(false),nav=ref(''),star=ref(false),conflict=ref(false)
const geoFile=ref(null)
const empty=computed(()=>!state.value.buildings.length&&!state.value.decor.length&&!state.value.roads.length)
const newCampus=ref({campus:'',name:'',origin:[0,0]})
const newBoundary=ref(''),editing=ref(params.has('studio')),fileName=ref(''),foot=ref('')
const types={buildings:'建筑',roads:'道路',decor:'景观'}
const icons={tree:'树木',water:'水面',grass:'草地'}
const op=()=>({buildings:'building',roads:'road',decor:'decor'})[kind.value]
const selected=computed(()=>chosen.value.at(-1)),rows=computed(()=>state.value[kind.value].filter(r=>
 (r.id+' '+(r.name||icons[r.kind])+' '+(r.alias||'')).toLowerCase().includes(filter.value.trim().toLowerCase())))
const active=computed(()=>kind.value+':'+selected.value)
const dimensions={east:'东 / m',north:'北 / m',width:'宽 / m',depth:'深 / m',height:'高 / m',yaw:'旋转 / °'}
let view,bytes,saving=false,refreshing=false,signature='',baseForm=''
const clone=v=>JSON.parse(JSON.stringify(v))
const tip=text=>{message.value=text}
const safe=fn=>async(...args)=>{try{await fn(...args)}catch(e){tip(e.message)}}
const list=async()=>{campuses.value=await rpc('campus_list')}
async function refresh(force=false){
 if(refreshing&&!force)return
 refreshing=true
 try{
  const info=await rpc('campus_info')
  const next=JSON.stringify(info.state)
  if(!force&&signature===next){revision.value=info.revision;return}
  if(!force&&dirty.value){conflict.value=true;return}
  conflict.value=false
  state.value=info.state;revision.value=info.revision;signature=next
  await view.load(state.value)
  nav.value='';view.route(null)
  chosen.value=chosen.value.filter(id=>state.value[kind.value].some(r=>r.id===id))
  setForm()
 }finally{refreshing=false}
}
function setForm(){
 bytes=null;fileName.value='';pick.value=''
 const v=state.value[kind.value].find(v=>v.id===selected.value)
 form.value=v?clone(v):null
 baseForm=JSON.stringify(form.value)
 foot.value=JSON.stringify(v?.footprint||[])
 dirty.value=false
 view.select(active.value,mode.value,editing.value)
}
function guard(){
 if(dirty.value){tip('请先保存或取消当前预览');return false}
 return true
}
function select(type,id,shift=false){
 if(!guard())return
 if(type!==kind.value){chosen.value=[];filter.value=''}
 kind.value=type
 chosen.value=shift?(chosen.value.includes(id)?chosen.value.filter(x=>x!==id):[...chosen.value,id]):id?[id]:[]
 setForm();tip('')
}
function tool(name){
 mode.value=name
 view.select(active.value,name,editing.value)
}
function click(key,p,shift){
 if(pick.value&&form.value){
  const target=pick.value
  if(target==='location'){form.value.east=p[0];form.value.north=p[1]}
  else form.value[target]=p
  pick.value=target==='a'?'b':''
  return
 }
 if(!key)return
 const [k,i]=key.split(':')
 select(k,+i,shift)
}
watch(form,v=>{
 if(!v)return
 if(JSON.stringify(v)===baseForm){if(!bytes&&dirty.value){dirty.value=false;view.preview(kind.value,v)}return}
 dirty.value=true
 if(Object.values(v).some(n=>n===''))return
 view.preview(kind.value,v)
},{deep:true})
function offsetBuilding(b,de,dn){
 b.east+=de;b.north+=dn
 if(b.entrance)b.entrance=[b.entrance[0]+de,b.entrance[1]+dn]
}
const duplicate=safe(async()=>{
 if(!guard()||!form.value?.id||kind.value!=='buildings')return
 const b=clone(form.value)
 delete b.id;delete b.alias
 b.name+=' 副本'
 offsetBuilding(b,b.width+3,0)
 select('buildings')
 form.value=b;foot.value=JSON.stringify(b.footprint||[])
 dirty.value=true
 await view.stage(b)
 tip('副本已预览，可移动后保存')
})
function align(){
 const b=form.value
 offsetBuilding(b,Math.round(b.east)-b.east,Math.round(b.north)-b.north)
 b.yaw=Math.round(b.yaw/15)*15
}
async function create(type){
 if(!guard())return
 select(type)
 const b=state.value.boundary
 const mid=[0,1].map(i=>Math.round(b.reduce((s,p)=>s+p[i],0)/b.length))
 const [east,north]=mid
 form.value=type==='buildings'?{name:'新建筑',east,north,width:32,depth:20,height:16,yaw:0}:
 type==='roads'?{name:'步行道',a:mid,b:[east+40,north],width:4,snap:3}:{east,north,size:6,kind:'tree'}
 dirty.value=true;pick.value=type==='roads'?'a':'location'
 if(type==='buildings')await view.stage(form.value)
}
const loadFile=safe(async file=>{
 if(!file)return
 if(file.size>12582912)throw Error('模型超过 12 MB')
 const data=await file.arrayBuffer()
 const format=new TextDecoder().decode(data.slice(0,4))==='glTF'?'glb':'obj'
 const b=form.value
 const size=await view.stage({...b,format},data)
 b.format=format;bytes=data;fileName.value=file.name||format
 if(!b.id){
  if(b.name==='新建筑')b.name=file.name?.replace(/\.[^.]+$/,'')||'新建筑'
  b.height=+(b.width*size.y/size.x).toFixed(2)
  b.depth=+(b.width*size.z/size.x).toFixed(2)
 }
 dirty.value=true
})
async function write(action,args={}){
 if(conflict.value)throw Error('其他客户端已修改，请取消预览并刷新')
 if(saving)return
 saving=true
 try{
  const r=await rpc(action,{...args,...session.value?{}:{expected:revision.value}})
  if(action==='edit_begin'){session.value=r.draft;useDraft(r.draft)}
  if(['edit_commit','edit_cancel'].includes(action)){session.value='';useDraft('')}
  if(r.id&&action.endsWith('_create'))chosen.value=[r.id]
  await refresh(true);await list()
  tip(session.value?'已写入草稿，提交后对所有人可见':'已同步 · 版本 '+revision.value)
  return r
 }finally{saving=false}
}
const save=safe(async()=>{
 if(!form.value||saving||!dirty.value)return
 const v=clone(form.value)
 if(!v.name&&kind.value!=='decor')throw Error('请输入名称')
 if(bytes)Object.assign(v,await upload(bytes))
 if(v.footprint&&JSON.stringify(v.footprint)===JSON.stringify(JSON.parse(baseForm)?.footprint))delete v.footprint
 if(v.id){
  const old=JSON.parse(baseForm)
  for(const k of Object.keys(v))if(k!=='id'&&JSON.stringify(v[k])===JSON.stringify(old[k]))delete v[k]
 }
 if(chosen.value.length>1){
  const old=JSON.parse(baseForm)
  const operations=chosen.value.map(id=>{
   const item={...v,id,op:op()+'_update'}
   if('east' in item){item.de=item.east-old.east;delete item.east}
   if('north' in item){item.dn=item.north-old.north;delete item.north}
   return item
  })
  await write('batch',{operations})
 }else await write(op()+(v.id?'_update':'_create'),v)
})
const action=safe(async(name,args={})=>{if(guard())await write(name,args)})
const remove=safe(async()=>{
 if(!confirm('删除所选的 '+chosen.value.length+' 个对象？可从版本历史恢复。'))return
 await write('batch',{operations:chosen.value.map(id=>({op:op()+'_delete',id}))})
})
const photoMode=ref(false)
const school=ref(''),generated=ref(null),quick=ref(false)
async function generate(){
 if(!school.value.trim()||pending.value)return
 pending.value=true;generated.value=null
 results.value='正在定位校界、生成模型并验证步行路网…'
 try{
  const data=await rpc('campus_generate',{name:school.value.trim(),visual:!quick.value,photos:photoMode.value})
  generated.value=data
  results.value=[data.existing?'已找到现有地图，保留全部修改':'已创建地图',
   ...data.steps.map(s=>(s.ok?'✓ ':'⚠ ')+s.label+' · '+s.detail),...data.warnings,
   '总计 '+(data.totalMs/1000).toFixed(2)+' 秒'].join('\n')
  await list()
 }catch(e){results.value=e.message}
 finally{pending.value=false}
}
const instruction=ref(''),photo=ref(),proposal=ref(),pending=ref(false)
const config=ref({}),secret=ref(''),erase=ref(false),apiNote=ref('')
async function saveModel(test){
 pending.value=true;apiNote.value='正在保存…';proposal.value=null
 try{
  config.value=await rpc('ai_save',{url:config.value.url.trim(),model:config.value.model.trim(),key:secret.value.trim(),clear:erase.value})
  secret.value='';erase.value=false
  apiNote.value=test?'已保存，正在测试…':'已保存'
  if(test)apiNote.value=(await rpc('ai_test')).status
 }catch(e){apiNote.value=e.message}
 finally{pending.value=false}
}
async function propose(){
 pending.value=true;proposal.value=null;results.value='正在请求模型…'
 try{
  const file=photo.value?.files[0]
  if(file&&(!['image/jpeg','image/png'].includes(file.type)||file.size>3145728))throw Error('请选择 3 MB 以内的 JPEG 或 PNG')
  const image=file?await new Promise((resolve,reject)=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(reader.result)
   reader.onerror=()=>reject(Error('图片读取失败'))
   reader.readAsDataURL(file)
  }):undefined
  const plan=await rpc('ai_plan',{prompt:instruction.value,image})
  results.value=plan.reply+'\n'+JSON.stringify(plan.operations,null,2)
  proposal.value=plan
 }catch(e){results.value=e.message}
 finally{pending.value=false}
}
async function stagePlan(){
 const plan=proposal.value
 if(pending.value||session.value||!plan?.operations.length)return
 pending.value=true
 try{
  if(plan.revision!==revision.value)throw Error('已有新版本，请重新生成')
  await write('edit_begin')
  await write('batch',{operations:plan.operations})
  dialog.value.close()
 }catch(e){results.value=e.message}
 finally{pending.value=false}
}
const show=safe(async p=>{
 if(pending.value||!guard())return
 proposal.value=null;generated.value=null
 panel.value=p;results.value=''
 if(p==='AI 辅助建图'){
  secret.value='';erase.value=false;apiNote.value=''
  config.value=await rpc('ai_config')
 }
 if(p==='历史版本')historyRows.value=await rpc('history_list')
 if(p==='校区边界')newBoundary.value=JSON.stringify(state.value.boundary)
 if(p==='草稿变更')results.value=JSON.stringify(await rpc('edit_diff'),null,2)
 if(p==='检查地图'){
  const r=await rpc('graph_validate')
  results.value='路网连通分量 '+r.components+'  ·  节点 '+r.nodes+'  ·  路段 '+r.roads+
   '\n校界外中心 '+JSON.stringify(r.outside)+'\n缺少入口或距离超过 30 m '+JSON.stringify(r.missingOrFarEntrance)+
   '\n包围盒可能重叠（编号对）\n'+r.possibleOverlaps.map(p=>p.join(' ↔ ')).join('\n')
 }
 dialog.value.showModal()
})
const applyDialog=safe(async()=>{
 try{
 if(panel.value==='导入地图'){
  const file=geoFile.value?.files[0]
  if(!file||file.size>8388608)throw Error('请选择 8 MB 以内的 GeoJSON')
  await write('campus_import_geojson',{data:JSON.parse(await file.text())})
  view.cameraView()
 }else if(panel.value==='新建校区'){
  const info=clone(newCampus.value)
  const file=geoFile.value?.files[0]
  if(file){
   if(file.size>8388608)throw Error('GeoJSON 最大 8 MB')
   info.data=JSON.parse(await file.text())
  }
  await rpc('campus_create',{...info,draft:''})
  location.href=page(info.campus,true)
 }else if(panel.value==='校区边界')await write('campus_set_boundary',{boundary:JSON.parse(newBoundary.value)})
 else if(panel.value==='编辑轮廓'){
  const p=JSON.parse(foot.value)
  if(!Array.isArray(p)||!p.length)throw Error('请提供多边形')
  await view.stage({...form.value,footprint:p})
  form.value.footprint=p;dirty.value=true
 }
 dialog.value.close()
 }catch(e){results.value=e.message}
})
const navigate=safe(async()=>{
 view.route(null)
 const r=await rpc('route_plan',{from:from.value,to:to.value,algo:star.value?'astar':'dijkstra'})
 nav.value=Math.round(r.meters)+' 米 · '+Math.ceil(r.meters/72)+' 分钟 · '+r.steps.map(s=>s.name).join(' → ')
 view.route(r.path);tip('')
})
function shortcuts(e){
 if(dialog.value.open||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return
 const k=e.key.toLowerCase()
 if(e.ctrlKey&&k==='d'&&editing.value){e.preventDefault();duplicate()}
 else if(e.ctrlKey&&['s','z','y'].includes(k)){
  e.preventDefault()
  if(k==='s')save()
  else action(k==='y'||e.shiftKey?'redo':'undo')
 }else if(['g','r','s'].includes(k)&&editing.value)tool({g:'translate',r:'rotate',s:'scale'}[k])
 else if(e.key==='Escape')safe(refresh)(true)
}
onMounted(safe(async()=>{
 view=editor(canvas.value,{click,editing:()=>editing.value,change:patch=>{if(form.value)Object.assign(form.value,patch)},error:tip})
 signature=JSON.stringify(state.value)
 await list();await view.load(state.value,true)
 loading.value=false
 const id=Number(params.get('focus'))
 if(id)select('buildings',id)
 if(params.has('add')){
  await create('buildings')
  if(params.get('add')==='preview')await loadFile(await (await fetch('/api/preview')).blob())
  history.replaceState(null,'',page(campus,true))
 }
 if(params.has('from'))await navigate()
 if(params.has('az')||params.has('el')||params.has('zoom')||id)view.cameraView(+(params.get('az')??.45),+(params.get('el')??.94),id,+params.get('zoom'))
 if(params.has('capture'))view.clean(params.has('solo')?id:null)
 window.addEventListener('keydown',shortcuts)
 observe(safe(async()=>{if(!saving){await list();try{await refresh()}catch(e){if(session.value&&e.message==='草稿不存在'){useDraft('');session.value='';await refresh(true);tip('草稿已结束，已回到当前版本')}else throw e}}}))
 await nextTick();window.campusReady=true
}))
</script>
<template>
<main class="studio" :class="{capture:params.has('capture'),tour:!editing}">
 <nav>
  <b>CampusForge</b>
  <select aria-label="校区" :value="campus" @change="e=>{if(guard())location.href=page(e.target.value,editing)}">
    <option v-for="c in campuses" :value="c.id">{{c.name}}</option>
  </select>
  <button class="primary" v-if="!session" @click="show('一键建图')">一键建图</button>
  <button v-if="!session" @click="show('新建校区')">＋ 校区 / 导入</button>
  <span class="revision">{{session?'草稿':'版本 '+revision}}</span>
  <button v-if="!session&&editing" @click="show('AI 辅助建图')">AI 辅助</button>
  <button v-if="!session" @click="action('edit_begin')">新建草稿</button>
  <template v-else>
    <button @click="show('草稿变更')">变更</button><button class="primary" @click="action('edit_commit')">提交</button>
    <button @click="action('edit_cancel')">放弃草稿</button>
  </template>
  <button :disabled="!!session" @click="action('undo')">撤销</button>
  <button :disabled="!!session" @click="action('redo')">重做</button>
  <button @click="show('历史版本')">历史</button>
  <a v-if="campus==='lintong'" :href="page(campus,false)">临潼游览 ↗</a>
  <button v-else @click="if(guard()){editing=!editing;safe(refresh)(true)}">{{editing?'游览':'编辑'}}</button>
 </nav>
 <canvas ref="canvas"></canvas>
 <section class="catalog">
  <div class="strip"><button v-for="(label,k) in types" :class="{active:kind===k}" @click="select(k)">{{label}}</button></div>
  <input v-model="filter" placeholder="筛选编号或名称">
  <button v-if="editing&&empty" @click="show('导入地图')">导入 GeoJSON</button>
  <button v-if="editing" class="primary" @click="safe(create)(kind)">＋ 新建{{types[kind]}}</button>
  <div class="records">
   <button v-for="r in rows" :key="r.id" :class="{active:chosen.includes(r.id)}" @click="select(kind,r.id,$event.shiftKey)" @dblclick="kind==='buildings'&&view.cameraView(.5,.8,r.id)">
    <i>{{r.id}}</i>{{r.name||icons[r.kind]}}
   </button>
   <p v-if="!rows.length">还没有匹配的{{types[kind]}}</p>
  </div>
  <small>Shift 多选 · 双击建筑定位</small>
 </section>
 <section class="inspector">
  <template v-if="editing&&form">
   <h3>{{chosen.length>1?'已选 '+chosen.length+' 个对象':types[kind]+' · '+(form.id||'预览')}}</h3>
   <label v-if="kind!=='decor'&&chosen.length<=1">名称<input v-model="form.name" maxlength="28"></label>
   <template v-if="kind==='buildings'">
    <div class="strip"><button v-for="(name,k) in {translate:'G 移动',rotate:'R 旋转',scale:'S 缩放'}" :class="{active:mode===k}" @click="tool(k)">{{name}}</button></div>
    <div class="grid"><label v-for="(label,k) in dimensions">{{label}}<input type="number" step=".1" v-model.number="form[k]"></label></div>
    <div class="strip" v-if="chosen.length<=1"><button v-if="form.id" @click="duplicate">复制 Ctrl+D</button><button @click="align">对齐 1 m / 15°</button></div>
    <label>外墙<input type="color" :value="form.color||'#f4dfbf'" @input="form.color=$event.target.value"></label>
    <div class="strip"><button @click="pick='location'">点选位置</button><button @click="pick='entrance'">点选入口</button></div>
    <small v-if="form.entrance">入口 {{form.entrance.map(n=>n.toFixed(2)).join(' / ')}}</small>
    <label v-if="chosen.length<=1">类别<input v-model="form.category" placeholder="自建建筑"></label>
    <label v-if="chosen.length<=1">别名<input v-model="form.alias" placeholder="可选"></label>
    <button v-if="!form.asset" @click="show('编辑轮廓')">编辑轮廓</button>
    <label class="upload">{{fileName||'导入 GLB / OBJ'}}<input type="file" accept=".glb,.obj" @change="loadFile($event.target.files[0]);$event.target.value=''"></label>
   </template>
   <template v-if="kind==='roads'">
    <div class="grid" v-for="k in ['a','b']"><button @click="pick=k">点选 {{k.toUpperCase()}}</button><div></div>
     <label v-for="(axis,i) in ['东','北']">{{axis}} / m<input type="number" step=".1" v-model.number="form[k][i]"></label>
    </div>
    <label>路宽 / m<input type="number" step=".5" v-model.number="form.width"></label>
    <label>吸附 / m<input type="number" min="0" v-model.number="form.snap" placeholder="0"></label>
    <button v-if="form.id" @click="action('road_split',{id:form.id})">从中点拆分</button>
   </template>
   <template v-if="kind==='decor'">
    <select v-model="form.kind"><option v-for="(name,k) in icons" :value="k">{{name}}</option></select>
    <label v-for="k in ['east','north','size']">{{dimensions[k]||'尺寸 / m'}}<input type="number" v-model.number="form[k]"></label>
    <button @click="pick='location'">点选位置</button>
   </template>
   <div class="strip"><button @click="safe(refresh)(true)">取消</button><button class="primary" :disabled="!dirty||conflict" @click="save">{{session?'写入草稿':'保存修改'}}</button></div>
   <button class="danger" v-if="form.id" @click="remove">删除所选</button>
  </template>
  <template v-else>
   <h3>步行导航</h3><strong v-if="form&&kind==='buildings'">{{form.name}}</strong>
   <label>起点<select v-model="from"><option v-for="b in state.buildings" :value="b.id">{{b.name}}</option></select></label>
   <label>终点<select v-model="to"><option v-for="b in state.buildings" :value="b.id">{{b.name}}</option></select></label>
   <label>算法<select v-model="star"><option :value="false">Dijkstra</option><option :value="true">A*</option></select></label>
   <button class="primary" @click="navigate">规划路线</button><p v-if="nav">{{nav}}</p>
   <h3>校区信息</h3><p>{{state.buildings.length}} 处地点 · {{state.roads.length}} 条路段</p>
   <small>WGS84 原点 {{state.origin.join(', ')}}<br>东、北坐标单位为米。{{campus==='lintong'?'旧校图近似配准，非实测。':'请核对原点。'}}</small>
   <small v-if="state.note">{{state.note}}</small>
   <button @click="show('检查地图')">检查地图</button>
   <button v-if="editing&&state.roads.length" @click="action('road_node')">按平面交点拆分道路</button>
   <details v-if="editing"><summary>场景环境</summary>
    <label v-for="(entry,k) in {season:['春','夏','秋','冬'],period:['白昼','夕阳','夜晚'],weather:['落樱','细雨','落叶','飘雪','晴朗']}">
     {{({season:'季节',period:'时间',weather:'天气'})[k]}}
     <select :value="state.environment[k]??({season:0,period:1,weather:0})[k]" @change="action('environment_update',{[k]:+$event.target.value})">
       <option v-for="(name,i) in entry" :value="i">{{name}}</option>
     </select>
    </label>
    <small>临潼游览模式显示完整天气特效。</small>
   </details><button v-if="editing" @click="show('校区边界')">编辑校界</button>
  </template>
  <button v-if="form&&editing" @click="select(kind)">返回导航</button>
  <small v-if="kind==='buildings'&&photoStyle(form)">
   <a :href="photoStyle(form).source" target="_blank" rel="noopener noreferrer">{{photoStyle(form).kind==='library'?'校方改造方案 ↗':photoStyle(form).kind?'2026 年校友返校实拍 ↗':isHall(form)?'2013 年校友网实拍 ↗':'建筑参考照片 ↗'}}</a>
   {{photoStyle(form).kind==='library'?'按方案推演，未核实现状。':isHall(form)&&!photoStyle(form).kind?'改造前外观示意，楼高沿用原模型。':'立面细节为照片估算。'}}
  </small>
  <div v-if="form&&kind==='buildings'&&form.id" class="strip"><button @click="from=form.id;select(kind)">设为起点</button><button @click="to=form.id;select(kind)">设为终点</button></div>
 </section>
 <div class="tools"><button @click="view.cameraView()">全景</button><button @click="view.cameraView(0,1.5707)">北向俯视</button>
 <button v-if="selected&&kind==='buildings'" @click="view.cameraView(.48,.83,selected)">定位</button>
 <span>{{loading?'载入中…':conflict?'地图已有新版本，请取消预览后重试':message|| (pick?'点击地图设置'+({a:'起点',b:'终点',entrance:'入口',location:'位置'})[pick]:'拖动旋转 · 右键平移 · 滚轮缩放')}}</span></div>
 <a v-if="state.attribution" class="credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">{{state.attribution}}</a>
 <dialog ref="dialog"><button class="close" @click="dialog.close()">×</button><h3>{{panel}}</h3>
  <template v-if="panel==='一键建图'">
   <label>学校和校区名称<input v-model="school" placeholder="西安交通大学兴庆校区" :disabled="pending" @keyup.enter="generate"></label>
   <small>按名称检索公开地图。已有校区直接打开，自动推算的道路和入口仅供演示。</small>
   <label><input type="checkbox" v-model="quick" :disabled="pending">快速模式，跳过截图复核</label>
   <label><input type="checkbox" v-model="photoMode" :disabled="pending">照片辅助建模</label>
   <small v-if="photoMode">新建时检索最多 4 栋具名建筑。会把符合条件的公开照片、楼名和尺寸发送给已配置的视觉模型。</small>
   <button class="primary" :disabled="pending||!school.trim()" @click="generate">{{pending?'生成中…':'生成校园'}}</button>
   <a v-if="generated" :href="page(generated.campus,false)">打开{{generated.name}} →</a>
  </template>
  <template v-if="panel==='AI 辅助建图'">
   <details class="model-config" :open="!config.model">
    <summary>模型设置 · {{config.model||'未配置'}} · {{config.hasKey?'已有密钥':'无密钥'}}</summary>
    <fieldset :disabled="pending">
     <label>Chat Completions 完整地址<input type="url" v-model="config.url" placeholder="https://example.com/v1/chat/completions"></label>
     <label>模型 ID<input v-model="config.model" placeholder="填写服务商提供的模型名"></label>
     <label>API Key<input type="password" autocomplete="new-password" v-model="secret" :disabled="erase" placeholder="同地址留空保留，换地址需重填"></label>
     <label><input type="checkbox" v-model="erase" @change="secret=''">清除密钥</label>
     <small>当前 Windows 用户加密保存，三端共用。测试会发送一条短消息，可能计费。</small>
     <button @click="saveModel(false)">保存配置</button>
     <button @click="saveModel(true)">保存并测试</button>
     <p role="status">{{apiNote}}</p>
    </fieldset>
   </details>
   <small>点击生成将把指令、建筑名称与位置尺寸、所选照片发送到已配置的模型。请核对推算的尺寸和位置。</small>
   <textarea v-model="instruction" :disabled="pending" @input="proposal=null" placeholder="例如，把图书馆向东移动 2 米"/>
   <label>参考照片（可选）<input type="file" ref="photo" accept="image/png,image/jpeg" :disabled="pending" @change="proposal=null"></label>
   <button :disabled="pending||!instruction.trim()" @click="propose">生成建议</button>
   <button class="primary" v-if="proposal?.operations.length" :disabled="pending" @click="stagePlan">新建草稿预览</button>
  </template>
  <template v-if="panel==='导入地图'">
   <small>导入当前空校区。使用 WGS84 GeoJSON，文件中的 origin 将覆盖当前原点。</small>
   <input ref="geoFile" type="file" accept=".geojson,.json">
  </template>
  <template v-if="panel==='新建校区'">
   <label>校区 ID<input v-model="newCampus.campus"></label>
   <label>名称<input v-model="newCampus.name"></label>
   <label v-for="(n,i) in ['原点经度','原点纬度']">{{n}}<input type="number" step=".000001" v-model.number="newCampus.origin[i]"></label>
   <label>可选地图文件<input ref="geoFile" type="file" accept=".geojson,.json"></label>
   <small>WGS84 GeoJSON，最大 8 MB。面取外轮廓，kind=boundary 为校界，折线按同层步道处理。文件 origin 优先。</small>
   <small>默认 1 km 方形空白校界。0,0 是占位原点，请按实际资料填写。</small>
  </template>
  <template v-if="panel==='历史版本'">
   <div class="history" v-for="r in historyRows">v{{r.revision}} · {{r.name}} · {{r.utc}} UTC
    <button :disabled="!!session" @click="action('history_restore',{revision:r.revision});dialog.close()">恢复</button>
   </div>
  </template>
  <template v-if="panel==='校区边界'"><p>按顺序填写 [东,北] 顶点，单位米。</p><textarea v-model="newBoundary"/></template>
  <template v-if="panel==='编辑轮廓'"><p>相对建筑中心的多边形数组，例如 [[[-8,-6],[8,-6],[0,6]]]。</p><textarea v-model="foot"/></template>
  <pre v-if="results">{{results}}</pre>
  <button v-if="['导入地图','新建校区','校区边界','编辑轮廓'].includes(panel)" class="primary" @click="applyDialog">确认</button>
 </dialog>
</main>
</template>