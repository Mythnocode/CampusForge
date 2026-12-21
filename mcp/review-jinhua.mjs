// Read-only check. Always use loopback for the alumni photos.
import {photos,photoStyle} from './photos.mjs'
process.env.XPU_AI_URL='http://127.0.0.1:11434/api/chat'
process.env.XPU_AI_MODEL=process.argv[2]||'qwen3.5:4b-q4_K_M'
delete process.env.XPU_AI_KEY
const school='西安工程大学金花校区'
for(const name of ['1号教学楼','7号教学楼']){
 for(const hit of await photos(school,name)){
  if(!hit.data||!hit.source.startsWith('https://xyc1.xpu.edu.cn/')){
   console.error(name,hit.error||'近期照片不可用');process.exitCode=1;continue
  }
  const style=await photoStyle(school,{name},hit)
  console.log(JSON.stringify({name,date:hit.date,source:hit.source,style}))
  if(!style)process.exitCode=1
 }
}