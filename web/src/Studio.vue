<script setup>
import {ref,computed,watch,onMounted,nextTick} from 'vue'
import {rpc,upload,params,campus,page,draft,useDraft,observe} from './api'
import {editor} from './editor'
import './studio.css'
const {snapshot}=defineProps(['snapshot'])
const state=ref(snapshot.state),revision=ref(snapshot.revision),session=ref(draft)
const campuses=ref([]),canvas=ref(),kind=ref('buildings'),chosen=ref([]),form=ref(null),filter=ref('')
const historyRows=ref([]),dialog=ref(),panel=ref(''),message=ref(''),results=ref(''),loading=ref(true)
const from=ref(+params.get('from')||state.value.buildings[0]?.id),to=ref(+params.get('to')||state.value.buildings[1]?.id)
const mode=ref('translate'),pick=ref(''),dirty=ref(false),nav=ref(''),star=ref(false),conflict=ref(false)
const newCampus=ref({campus:'jinhua',name:'西安工程大学金花校区',origin:[0,0]})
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
const show=safe(async p=>{
 panel.value=p;results.value=''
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
 if(panel.value==='新建校区'){
  const info=newCampus.value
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
 if(e.ctrlKey&&['s','z','y'].includes(k)){
  e.preventDefault()
  if(k==='s')save()
  else action(k==='y'||e.shiftKey?'redo':'undo')
 }else if(['g','r','s'].includes(k)&&editing.value)tool({g:'translate',r:'rotate',s:'scale'}[k])
 else if(e.key==='Escape')safe(refresh)(true)
}
onMounted(safe(async()=>{
 view=editor(canvas.value,{click,change:patch=>{if(form.value)Object.assign(form.value,patch)},error:tip})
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
 if(params.has('capture'))view.clean()
 window.addEventListener('keydown',shortcuts)
 observe(safe(async()=>{if(!saving){await list();try{await refresh()}catch(e){if(session.value&&e.message==='草稿不存在'){useDraft('');session.value='';await refresh(true);tip('草稿已结束，已回到当前版本')}else throw e}}}))
 await nextTick();window.campusReady=true
}))
</script>
<template>
<main class="studio" :class="{capture:params.has('capture'),tour:!editing}">
 <nav>
  <b>CampusForge</b>
  <select aria-label="校区" :value="campus" @change="e=>{if(guard())location.href=page(e.target.value,true)}">
    <option v-for="c in campuses" :value="c.id">{{c.name}}</option>
  </select>
  <button @click="show('新建校区')">＋ 校区</button>
  <span class="revision">{{session?'草稿':'版本 '+revision}}</span>
  <button v-if="!session" @click="action('edit_begin')">新建草稿</button>
  <template v-else>
    <button @click="show('草稿变更')">变更</button><button class="primary" @click="action('edit_commit')">提交</button>
    <button @click="action('edit_cancel')">放弃草稿</button>
  </template>
  <button :disabled="!!session" @click="action('undo')">撤销</button>
  <button :disabled="!!session" @click="action('redo')">重做</button>
  <button @click="show('历史版本')">历史</button>
  <a v-if="campus==='lintong'" :href="page(campus,false)">临潼游览 ↗</a>
  <button v-else @click="editing=!editing;tool(mode)">{{editing?'游览':'编辑'}}</button>
 </nav>
 <canvas ref="canvas"></canvas>
 <section class="catalog">
  <div class="strip"><button v-for="(label,k) in types" :class="{active:kind===k}" @click="select(k)">{{label}}</button></div>
  <input v-model="filter" placeholder="筛选编号或名称">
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
   <h3>步行导航</h3>
   <label>起点<select v-model="from"><option v-for="b in state.buildings" :value="b.id">{{b.name}}</option></select></label>
   <label>终点<select v-model="to"><option v-for="b in state.buildings" :value="b.id">{{b.name}}</option></select></label>
   <label>算法<select v-model="star"><option :value="false">Dijkstra</option><option :value="true">A*</option></select></label>
   <button class="primary" @click="navigate">规划路线</button><p v-if="nav">{{nav}}</p>
   <h3>校区信息</h3><p>{{state.buildings.length}} 处地点 · {{state.roads.length}} 条路段</p>
   <small>WGS84 原点 {{state.origin.join(', ')}}<br>东、北坐标单位为米。{{campus==='lintong'?'旧校图近似配准，非实测。':'请核对原点。'}}</small>
   <button @click="show('检查地图')">检查地图</button>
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
  <div v-if="form&&kind==='buildings'&&form.id" class="strip"><button @click="from=form.id;select(kind)">设为起点</button><button @click="to=form.id;select(kind)">设为终点</button></div>
 </section>
 <div class="tools"><button @click="view.cameraView()">全景</button><button @click="view.cameraView(0,1.5707)">北向俯视</button>
 <button v-if="selected&&kind==='buildings'" @click="view.cameraView(.48,.83,selected)">定位</button>
 <span>{{loading?'载入中…':conflict?'地图已有新版本，请取消预览后重试':message|| (pick?'点击地图设置'+({a:'起点',b:'终点',entrance:'入口',location:'位置'})[pick]:'拖动旋转 · 右键平移 · 滚轮缩放')}}</span></div>
 <dialog ref="dialog"><button class="close" @click="dialog.close()">×</button><h3>{{panel}}</h3>
  <template v-if="panel==='新建校区'">
   <label>校区 ID<input v-model="newCampus.campus"></label>
   <label>名称<input v-model="newCampus.name"></label>
   <label v-for="(n,i) in ['原点经度','原点纬度']">{{n}}<input type="number" step=".000001" v-model.number="newCampus.origin[i]"></label>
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
  <button v-if="['新建校区','校区边界','编辑轮廓'].includes(panel)" class="primary" @click="applyDialog">确认</button>
 </dialog>
</main>
</template>