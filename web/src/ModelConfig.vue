<script setup>
import {ref,onMounted} from 'vue'
import {rpc} from './api'
defineProps({expanded:Boolean})
const emit=defineEmits(['saved'])
const pending=ref(true)
onMounted(async()=>{
 try{config.value=await rpc('ai_config');pending.value=false}
 catch(e){apiNote.value='无法读取配置，请确认已启动新版服务。'+e.message}
})
const config=ref({url:'',model:''}),secret=ref(''),erase=ref(false),apiNote=ref('')
async function saveModel(test){
 if(!config.value.url?.trim()||!config.value.model?.trim()){apiNote.value='请填写接口地址和模型 ID';return}
 pending.value=true;apiNote.value='正在保存…';emit("saved")
 try{
  config.value=await rpc('ai_save',{url:config.value.url.trim(),model:config.value.model.trim(),key:secret.value.trim(),clear:erase.value})
  secret.value='';erase.value=false
  apiNote.value=test?'已保存，正在测试…':'已保存'
  if(test)apiNote.value=(await rpc('ai_test')).status
 }catch(e){apiNote.value=e.message}
 finally{pending.value=false}
}
</script>
<template>
   <details class="model-config" :open="expanded||!config.model">
    <summary>模型设置 · {{config.model||'未配置'}} · {{config.hasKey?'已有密钥':'无密钥'}}</summary>
    <fieldset :disabled="pending">
     <label>Chat Completions 完整地址<input type="url" v-model="config.url" placeholder="https://example.com/v1/chat/completions"></label>
     <label>模型 ID<input v-model="config.model" placeholder="填写服务商提供的模型名"></label>
     <label>API Key<input type="password" autocomplete="new-password" v-model="secret" :disabled="erase" placeholder="同地址留空保留，换地址需重填"></label>
     <label class="clear-key"><input type="checkbox" v-model="erase" @change="secret=''">清除密钥</label>
     <small>当前 Windows 用户加密保存，三端共用。测试会发送一条短消息，可能计费。</small>
     <button @click="saveModel(false)">保存配置</button>
     <button @click="saveModel(true)">保存并测试</button>
     <p role="status">{{apiNote}}</p>
    </fieldset>
   </details>
</template>
<style scoped>
.model-config{margin:12px 0;padding:12px 14px;border-radius:10px;background:var(--soft)}
.model-config summary{cursor:pointer;color:var(--teal);font-weight:600;overflow-wrap:anywhere}
.model-config fieldset{border:0;padding:0;min-width:0;margin:0}
.model-config input:not([type=checkbox]){width:100%;min-width:0}
.model-config small{display:block;margin:10px 0;line-height:1.6}
.model-config button{background:white;margin-right:6px}
.model-config button:last-of-type{color:white;background:var(--teal)}
.model-config p:empty{display:none}

.model-config{--soft:#edf5f2;--teal:#176e68;line-height:1.5;font-size:14px}
.model-config label{display:block;margin:12px 0}
.model-config input:not([type=checkbox]){display:block;margin-top:5px;background:white;border:1px solid #b7cfc8;padding:9px;border-radius:7px;color:#213e49}
.model-config label.clear-key{display:flex;align-items:center;gap:7px}
.model-config input[type=checkbox]{display:inline-block;width:16px;height:16px;margin:0;accent-color:#176e68}
.model-config button{float:none;font-weight:600;padding:9px 13px;border-radius:8px}
.model-config p{overflow-wrap:anywhere}
</style>
