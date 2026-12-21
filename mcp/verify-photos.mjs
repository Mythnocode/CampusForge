import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {photoStyle} from './photos.mjs'
import {rpc,buildGeoJson} from './generator.mjs'
const base='http://127.0.0.1:8876'
if(await fetch(base+'/health').then(()=>true).catch(()=>false))throw Error('8876 已占用')
const cwd=fs.mkdtempSync(path.resolve('build/phototest-'))
fs.mkdirSync(cwd+'/data')
for(const f of ['lintong.json','campus.tsv','jinhua.geojson'])fs.copyFileSync('data/'+f,cwd+'/data/'+f)
fs.cpSync('web/dist',cwd+'/web/dist',{recursive:true})
const server=spawn(path.resolve('build/studio.exe'),['--server'],{cwd,windowsHide:true})
const client=new Client({name:'photo-test',version:'1'})
let match=true
const mock=createServer(async(req,res)=>{
 for await(const _ of req){}
 const content=JSON.stringify({match,pitch:3.5,style:'piers',glass:'#51616a',trim:'#ab9876',wall:'#f6d6b6',floors:6,east:999,op:'building_delete'})
 res.end(JSON.stringify({choices:[{message:{content}}]}))
})
try{
 await once(server.stdout,'data')
 mock.listen(0,'127.0.0.1');await once(mock,'listening')
 await client.connect(new StdioClientTransport({command:process.execPath,args:[path.resolve('mcp/dist/server.js')]}))
 const invoke=async(name,args)=>{const r=await client.callTool({name,arguments:args});if(r.isError)throw Error(r.content[0].text);return r.content}
 const campus='jinhua',school='西安工程大学金花校区'
 const r=await invoke('building_photos',{school,building:'1号教学楼'})
 const hit=JSON.parse(r[0].text).results[0]
 assert(hit.exact&&/\/(3549|3561|1370)\.htm$/.test(hit.source))
 console.log(hit.title,'photo',r[1]?.data.length)
 const shot=await invoke('scene_capture',{campus,focus:3,solo:true,az:2.82,el:.29,zoom:7.05})
 fs.writeFileSync('build/jinhua-hall.png',Buffer.from(shot[0].data,'base64'))
 const closeup=await invoke('scene_capture',{campus,focus:3,solo:true,az:3.33,el:.14,zoom:18})
 fs.writeFileSync('build/jinhua-hall-detail.png',Buffer.from(closeup[0].data,'base64'))
 const old=await rpc('building_get',{campus,id:11})
 const {draft}=await rpc('edit_begin',{campus})
 process.env.XPU_AI_URL='http://127.0.0.1:'+mock.address().port
 process.env.XPU_AI_KEY='test';process.env.XPU_AI_MODEL='mock'
 const ref={...hit,source:'https://commons.wikimedia.org/wiki/File:Example.jpg',data:'test'}
 const style=await photoStyle(school,old,ref)
 assert.deepEqual(Object.keys(style),['color','facade'])
 match=false
 assert.equal(await photoStyle(school,old,ref),null)
 await invoke('building_update',{campus,draft,id:11,...style})
 const next=await rpc('building_get',{campus,draft,id:11})
 assert.deepEqual(next.facade,style.facade)
 assert.deepEqual(next.footprint,old.footprint)
 assert.equal(next.east,old.east)
 await assert.rejects(rpc('building_update',{campus,draft,id:11,facade:{...style.facade,pitch:-1}}))
 await rpc('edit_cancel',{campus,draft})
 assert.deepEqual(await rpc('building_get',{campus,id:11}),old)
 console.log('photo proposal, validation and draft isolation OK')
}finally{
 await client.close();mock.close();server.kill()
}