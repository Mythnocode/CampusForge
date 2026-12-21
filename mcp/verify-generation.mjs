// Online smoke test. Public extracts are cached; never use a live database.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {rpc} from './generator.mjs'
import {chromium} from 'playwright-core'
if(await fetch('http://127.0.0.1:8876/health').then(()=>true).catch(()=>false))throw Error('8876 已占用')
const cwd=fs.mkdtempSync(path.resolve('build/gen-'))
fs.mkdirSync(cwd+'/data')
for(const f of ['lintong.json','campus.tsv','jinhua.geojson'])fs.copyFileSync('data/'+f,cwd+'/data/'+f)
fs.cpSync('web/dist',cwd+'/web/dist',{recursive:true})
const server=spawn(path.resolve('build/studio.exe'),['--server'],{cwd,windowsHide:true})
const client=new Client({name:'generation-test',version:'1'})
let browser,reviewed=false
const vision=createServer(async(req,res)=>{
 req.setEncoding('utf8')
 let body=''
 for await(const chunk of req)body+=chunk
 const parts=JSON.parse(body).messages[1].content
 const index=JSON.parse(parts[0].text.slice(parts[0].text.indexOf('[[')))
 const [id]=index.find(([,name])=>!name.startsWith('附属建筑'))
 reviewed=parts[1].image_url.url.startsWith('data:image/png')
 const content=JSON.stringify({ok:false,issues:[
  {fix:{op:'building_update',id,height:16,color:'#c0ffee'}},
  {fix:{op:'building_delete',id}}
 ]})
 res.end(JSON.stringify({choices:[{message:{content}}]}))
})
vision.listen(0,'127.0.0.1')
await once(vision,'listening')
Object.assign(process.env,{XPU_AI_URL:'http://127.0.0.1:'+vision.address().port,XPU_AI_MODEL:'mock',XPU_AI_KEY:'test'})
try{
 await once(server.stdout,'data')
 await client.connect(new StdioClientTransport({command:process.execPath,env:{XPU_AI_URL:process.env.XPU_AI_URL,XPU_AI_MODEL:'mock',XPU_AI_KEY:'test'},args:[path.resolve('mcp/dist/server.js')]}))
 const generate=async(args)=>{
  const r=await client.callTool({name:'campus_generate',arguments:args})
  if(r.isError)throw Error(r.content[0].text)
  const out=JSON.parse(r.content[0].text)
  if(args.visual!==false)assert(r.content[1]?.type==='image')
  console.log(out.name,out.totalMs,out.counts,out.namedBy,out.warnings,out.visual?.screenshot)
  assert(out.ok&&out.counts.components===1)
  return out
 }
 const registered=await client.callTool({name:'map_register',arguments:{anchors:[
  {pixel:[0,0],local:[10,20]},{pixel:[100,0],local:[10,120]},{pixel:[0,100],local:[110,20]}
 ],pixels:[[30,60]]}})
 const [[u,v]]=JSON.parse(registered.content[0].text).metres
 assert(Math.abs(u-70)+Math.abs(v-50)<.001)
 const name='西安交通大学兴庆校区'
 const geo=await client.callTool({name:'campus_locate',arguments:{name}})
 assert(JSON.parse(geo.content[0].text).boundary.length>3)
 const first=await generate({name})
 assert(!reviewed)
 const trial=await generate({name,campus:'vision-trial',vision:true})
 assert(reviewed&&trial.visual.corrections===1)
 const updated=await rpc('campus_info',{campus:trial.campus})
 assert.equal(updated.state.buildings.length,first.counts.buildings)
 assert(updated.state.buildings.some(b=>b.color==='#c0ffee'&&b.height===16))
 assert.equal(trial.revision,updated.revision)
 const {campus}=first
 const check=await rpc('graph_validate',{campus})
 await assert.rejects(rpc('campus_replace_geojson',{campus,requireConnected:true,data:{type:'FeatureCollection',features:[{type:'Feature',geometry:{type:'LineString',coordinates:[[108.979,34.247],[108.98,34.247]]}}]}}))
 assert.equal((await rpc('version',{campus})).revision,first.revision)
 assert.equal(check.missingOrFarEntrance.length,0)
 const again=await generate({name,visual:false})
 assert.equal(again.revision,first.revision)
 assert(again.existing)
 const state=(await rpc('campus_info',{campus})).state
 for(const b of state.buildings.slice(1)){
  const route=await rpc('route_plan',{campus,from:1,to:b.id,algo:'astar'})
  assert(route.meters>0)
 }
 console.log('reachable',state.buildings.length)
 if(fs.existsSync('build/school.png')){
  const ocr=await generate({name:'西安工程大学金花校区',campus:'verify-ocr',referenceImage:'build/school.png',visual:false})
  assert(ocr.namedBy.map>0)
 }
 browser=await chromium.launch({channel:'msedge',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 const p=await browser.newPage({viewport:{width:1500,height:850}})
 await p.goto('http://127.0.0.1:8876/?studio=1')
 await p.waitForFunction(()=>window.campusReady)
 await p.getByText('一键建图',{exact:true}).click()
 await p.fill('dialog input[type=text],dialog input[placeholder]','陕西师范大学长安校区')
 await p.check('dialog input[type=checkbox]')
 await p.getByText('生成校园',{exact:true}).click()
 await p.waitForSelector('dialog a,dialog pre:text("失败")',{timeout:45000})
 console.log((await p.innerText('dialog pre')).slice(-200))
 await p.click('dialog a')
 await p.waitForFunction(()=>window.campusReady)
 await p.getByText('规划路线',{exact:true}).click()
 await p.waitForSelector('.inspector p:text("分钟")')
 await p.screenshot({path:'build/generated-vue.png'})
 console.log('Vue → C → generator → navigation OK')
}finally{
 await browser?.close()
 await client.close()
 server.kill()
 vision.close()
}