<script setup>
import {computed} from 'vue'
const props=defineProps(['s','places'])
const emit=defineEmits(['plan','fit','close'])
const steps=computed(()=>{
 let total=0
 return (props.s.route?.steps||[]).map(({name,cost})=>{
   const prev=Math.round(total)
   total+=cost
   return {name,meters:Math.round(total)-prev}
 })
})
function swap(){
 const s=props.s
 ;[s.origin,s.destination]=[s.destination,s.origin]
 emit('plan')
}
</script>
<template>
<section class="panel" id="planner" :hidden="!s.open">
 <div class="row"><b>步行最短路</b><button id="fitPath" @click="emit('fit')">查看全程</button><button id="leave" aria-label="关闭路线" @click="emit('close')">✕</button></div>
 <div class="row"><div class="points">
  <label v-for="key in ['origin','destination']" :key="key">{{key==='origin'?'起点':'终点'}}
   <select :id="key" v-model="s[key]" @change="emit('plan')">
    <option v-for="p in places" :key="p.id" :value="p.id">{{String(p.id).padStart(2,'0')}}　{{p.name}}</option>
   </select>
  </label>
 </div><button id="swap" title="交换起终点" @click="swap">⇅</button></div>
 <label>算法<select id="algorithm" v-model="s.algorithm" @change="emit('plan')"><option value="dijkstra">Dijkstra</option><option value="astar">A*</option></select></label>
 <div id="summary" aria-live="polite">{{s.message}}</div>
 <details id="directions" :hidden="!steps.length" @toggle="emit('fit',true)"><summary>途经道路</summary>
  <div id="steps"><div class="row" v-for="(step,i) in steps" :key="i"><b>{{i+1}}　{{step.name}}</b><span>{{step.meters||'不足 1'}} 米</span></div></div>
 </details>
 <p v-if="s.route">C 后端 · 已访问 {{s.route.visited}} 个节点 · 步速 1.2 米/秒<br>按附近路网接入点估算，通行情况以现场为准。</p>
</section>
</template>