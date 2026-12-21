<script setup>
import {reactive,onMounted,shallowRef,shallowReactive} from 'vue'
import ModelConfig from './ModelConfig.vue'
const apiDialog=shallowRef(),settingsOpen=shallowRef(false)
function openSettings(){settingsOpen.value=true;apiDialog.value.showModal()}
import Planner from './Planner.vue'
import {init} from './scene'
import {rpc,page,observe,draft,params} from './api'
const {snapshot}=defineProps(['snapshot'])
const places=snapshot.state.buildings
const s=reactive({open:false,origin:places[0]?.id,destination:places.find(p=>p.id===4)?.id??places[1]?.id,algorithm:'dijkstra',message:'',route:null})
const scene=shallowRef()
onMounted(()=>{
 if(params.has('capture'))document.body.classList.add('camera-only')
 scene.value=init(s,places,snapshot.state)
 if(params.has('api'))openSettings()
 observe(async()=>{
  const v=await rpc('version')
  if(!draft&&v.revision!==snapshot.revision)location.reload()
  if(draft){
   const changed=await rpc('campus_info').catch(()=>null)
   if(changed&&JSON.stringify(changed.state)!==JSON.stringify(snapshot.state))location.reload()
  }
 })
})
</script>
<template>
<svg id="sky" viewBox="0 0 1440 900" preserveAspectRatio="none" stroke="none">
<defs>
<g id="cloud" stroke="none">
<path fill="#fffef5" d="M0 132Q19 112 49 113Q59 85 101 88Q96 53 138 48Q164 -6 220 7Q256 12 263 48Q300 32 315 82Q353 65 370 103Q431 96 448 122L563 133Q295 153 0 132Z"/>
<path fill="#e3eff9" d="M4 132Q42 118 84 126Q102 97 133 105Q150 79 177 88Q173 103 203 102Q202 125 258 115Q290 87 318 102Q307 115 340 117Q357 104 380 122L536 135Q351 155 4 132Z"/>
</g>
</defs>
<g opacity=".82"><use href="#cloud" transform="translate(1090 40) scale(1.25 1.1)"/><use href="#cloud" transform="translate(-265 193) scale(1.15 1.05)"/><use href="#cloud" transform="translate(446 52) scale(.45 .28)"/><use href="#cloud" transform="translate(1085 554) scale(1.55 1.2)"/><use href="#cloud" transform="translate(-322 562) scale(1.3 1.54)"/></g>
<path stroke="#547197" fill="none" stroke-width="2" d="M1034 105q9 -2 15 5q3 -9 13 -11M1092 83q6 -2 11 4q3 -7 10 -9M1071 131q6 0 9 4q3 -5 8 -6"/>
</svg><canvas></canvas><div id="glow"></div><canvas id="weatherFX"></canvas><svg id="pathLayer" aria-hidden="true">
<path id="outlinePath" stroke="#fffdf9" stroke-width="10"/>
<path id="bluePath" stroke="#115bc9" stroke-width="6.5"/>
<path id="flow" stroke="#a9ffff" stroke-width="2.6" stroke-dasharray="7 13"/>
<g id="startPin" fill="#007965"><circle r="11" stroke="white" stroke-width="2"/><text fill="white" font-weight="bold" font-size="12" text-anchor="middle" y="4">起</text><g class="place"><rect height="26" rx="9" stroke="white" stroke-width="1.5"/><text x="8" y="18" font-size="13" font-weight="bold" fill="white"></text></g></g>
<g id="endPin" fill="#c83951"><circle r="11" stroke="white" stroke-width="2"/><text fill="white" font-weight="bold" font-size="12" text-anchor="middle" y="4">终</text><g class="place"><rect height="26" rx="9" stroke="white" stroke-width="1.5"/><text x="8" y="18" font-size="13" font-weight="bold" fill="white"></text></g></g>
</svg>
<div id="labels"></div>
<header>
<Planner :places="places" :s="s" @plan="scene.planWalk()" @fit="scene?.fitRoute($event)" @close="scene.reset()"/>
<div id="search" class="panel"><button id="find" aria-label="搜索校园" title="搜索校园" aria-expanded="false" aria-controls="q list"><svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg></button><div id="searchFields" inert><input id="q" autocomplete="off" placeholder="地点、道路或编号" aria-label="搜索校园"><button id="clear" title="清空并收起">×</button><button id="routeOpen">路线</button></div></div><div id="list" class="panel" hidden></div></header>
<aside><button id="compass" class="panel" title="北向朝上"><b>N</b></button><div class="panel" id="tools"></div><div class="panel" id="zoom"></div></aside><details class="panel" id="climate">
<summary><span id="condition"></span></summary>
<section id="seasons"></section><section id="times"></section>
<section><select id="weather" aria-label="天气类型"><option>落樱</option><option>细雨</option><option>落叶</option><option>飘雪</option><option>晴朗</option></select><label for="density">密度</label><input id="density" aria-label="天气密度" type="range" min="0" max="100" value="28"><output id="pct">28%</output></section>
<button id="shore">↗　北门台阶</button></details>
<div id="detail" class="panel" hidden></div>
<footer class="panel"></footer>
<button id="about">ⓘ　地图说明与来源　·　© OpenStreetMap 贡献者</button><div id="help">拖动旋转　/　右键平移　/　滚轮缩放</div>
<dialog class="panel"><button @click="$event.target.parentNode.close()">✕</button><h2>关于这张校园地图</h2>依据<a href="https://www.xpu.edu.cn/xue_xiao_gai_kuang/xydt.htm" target="_blank">西安工程大学校园地图</a>描绘 43 处地点及道路，沿用校图编号。另按用户标注增加 44 号地标七星大道大树。原图南上北下，点指北针可转为北朝上。<p>根据 <a href="https://www.openstreetmap.org/way/272520394" target="_blank">OpenStreetMap 校界与道路</a>近似配准。楼高、立面、绿化和部分通道为示意。校图可能未反映近期变化，请以现场为准。</p>拖动旋转，右键或双指平移，滚轮或双指缩放。点击地图或搜索框查看地点。<p>路线采用 Dijkstra 或 A* 算法，按双向步行路段的估算长度求最短路。起终点取地点附近的道路接入点，未计入楼内和接入点以外的距离。可点击地图上的建筑更改终点。配套 GeoJSON 使用 WGS84 近似坐标，线段交点已拆分，未核验出入口和通行权限。© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap contributors · ODbL</a>。</p></dialog>
<div class="studio-link panel"><a :href="page('jinhua',false)">金花校区</a><a :href="page('lintong',true)">编辑地图</a><a :href="page('lintong',true,{add:1})">＋ 建筑</a><button class="api-entry" @click="openSettings">大模型 API</button></div>
<dialog class="api-dialog" ref="apiDialog" @close="settingsOpen=false" @keydown.stop aria-label="大模型 API">
 <button class="api-close" aria-label="关闭" @click="apiDialog.close()">✕</button>
 <strong>大模型 API</strong>
 <ModelConfig v-if="settingsOpen" expanded/>
 <a v-if="!draft" :href="page('lintong',true,{ai:1})">打开 AI 辅助建图 →</a>
</dialog>
</template>
<style scoped>
.studio-link .api-entry{color:#176e68;padding:0 12px;border-left:1px solid #cbd6d6;font-weight:700}
dialog.api-dialog{box-sizing:border-box;width:min(480px,94vw);max-height:88vh;background:#fffdf6;color:#29425b;border:none;border-radius:18px;padding:22px;text-align:left}
.api-dialog::backdrop{background:#15263866}
.api-dialog .api-close{float:right;position:static;width:auto;height:auto}
.api-dialog a{font-size:14px;color:#176e68;font-weight:600}
@media(max-width:540px){.studio-link{font-size:12px}.studio-link a,.studio-link .api-entry{padding:10px 6px}}
</style>
