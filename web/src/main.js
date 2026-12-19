import {createApp} from 'vue'
import App from './App.vue'
import Studio from './Studio.vue'
import {params,campus,rpc} from './api'
import './style.css'
async function main(){
 const snapshot=await rpc('campus_info')
 const editor=params.has('studio')||params.has('add')||campus!=='lintong'
 createApp(editor?Studio:App,{snapshot}).mount('#app')
}
main().catch(e=>{document.getElementById('app').textContent='无法读取地图：'+e.message+'。请重新打开 XPU-Web.cmd'})