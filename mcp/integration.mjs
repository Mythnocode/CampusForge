import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import {spawn,execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {once} from 'node:events'
const root=process.cwd(),base='http://127.0.0.1:8876'
if(await fetch(base+'/health').then(()=>true).catch(()=>false))throw Error('请先关闭 8876 测试服务')
const cwd=fs.mkdtempSync(path.join(root,'build/verify-'))
fs.mkdirSync(cwd+'/data')
for(const f of ['campus.tsv','lintong.json'])fs.copyFileSync('data/'+f,cwd+'/data/'+f)
fs.cpSync('web/dist',cwd+'/web/dist',{recursive:true})
const exe=path.join(root,'build/studio.exe')
const start=async()=>{const p=spawn(exe,['--server'],{cwd,windowsHide:true});await once(p.stdout,'data');return p}
let server=await start(),browser
const client=new Client({name:'xpu-test',version:'1'})
const cli=input=>execFileSync(exe,[],{cwd,input:input+'\n/exit\n',encoding:'utf8',windowsHide:true})
try{
 await client.connect(new StdioClientTransport({command:process.execPath,args:[path.resolve('mcp/dist/server.js')]}))
 const tools=(await client.listTools()).tools
 console.log('tools',tools.length)
 const call=async(name,args={},bad=false)=>{
  const r=await client.callTool({name,arguments:{campus:'demo',...args}})
  if(bad){assert(r.isError,JSON.stringify(r).slice(0,180));return}
  if(r.isError)throw Error(name+': '+r.content[0].text)
  return name==='scene_capture'?r.content[0].data:JSON.parse(r.content[0].text)
 }
 await call('campus_create',{name:'集成测试',origin:[109,34]})
 await call('batch',{operations:[
  {op:'building_create',name:'教学楼',east:-80,north:10},
  {op:'building_create',name:'图书馆',east:80,north:10},
  {op:'road_create',a:[-80,0],b:[80,0],name:'测试路'}
 ]})
 assert.equal((await call('route_plan',{from:1,to:2})).meters,160)
 assert.match(cli('/campus demo\n/route 1 2'),/160.0 米/)
 const {draft}=await call('edit_begin')
 await call('building_move',{id:1,de:1,dn:2,draft})
 assert.equal((await call('building_get',{id:1})).east,-80)
 assert.equal((await call('building_get',{id:1,draft})).east,-79)
 assert.equal((await call('edit_diff',{draft})).changes.length,1)
 await call('edit_commit',{draft})
 await call('undo');assert.equal((await call('building_get',{id:1})).east,-80)
 await call('redo');assert.equal((await call('building_get',{id:1})).east,-79)
 const stale=await call('edit_begin')
 await call('road_split',{id:1,fraction:.6})
 await call('edit_commit',{draft:stale.draft},true)
 await call('edit_cancel',{draft:stale.draft})
 await call('batch',{operations:[{op:'building_move',id:1,de:8,dn:1},{op:'building_delete',id:999}]},true)
 assert.equal((await call('building_get',{id:1})).east,-79)
 await call('building_import_model',{file:'sample.glb',name:'示例楼',east:0,north:50})
 console.log('CRUD, revisions, rollback, GLB ok')
 browser=await chromium.launch({channel:'msedge',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 const p=await browser.newPage({viewport:{width:1320,height:850}})
 p.setDefaultTimeout(13000)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.stack.slice(0,380))})
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,260))})
 await p.goto(base+'/?campus=demo&studio=1')
 await p.waitForFunction(()=>window.campusReady)
 await p.screenshot({path:'build/editor.png'})
 await p.getByText('＋ 新建建筑').click()
 await p.locator('.inspector input').first().fill('新实验楼')
 await p.mouse.click(720,525)
 await p.getByText('保存修改').click()
 await p.getByText('新实验楼',{exact:false}).first().waitFor()
 assert.match(cli('/campus demo\n/buildings'),/新实验楼/)
 cli('/campus demo\n/rename 4 实验中心')
 await p.locator('.records').getByText('实验中心',{exact:false}).waitFor()
 assert.equal((await call('building_get',{id:4})).name,'实验中心')
 console.log('Vue → CLI → Vue → MCP ok')
 await p.getByText('新建草稿').click()
 await p.getByText('提交',{exact:true}).waitFor()
 await p.locator('.inspector input').first().fill('草稿楼')
 await p.getByText('写入草稿',{exact:true}).click()
 await p.locator('.records').getByText('草稿楼').waitFor()
 assert.equal((await call('building_get',{id:4})).name,'实验中心')
 await p.getByText('放弃草稿').click()
 await p.locator('.records').getByText('实验中心').waitFor()
 await p.getByText('道路',{exact:true}).click()
 await p.getByText('＋ 新建道路').click()
 await p.mouse.click(500,480);await p.mouse.click(570,460)
 await p.getByText('保存修改').click()
 await p.locator('.records').getByText('步行道').waitFor()
 assert.equal((await call('road_list')).length,3)
 await p.getByText('撤销',{exact:true}).click()
 await p.locator('.records').getByText('步行道').waitFor({state:'hidden'})
 assert.equal((await call('road_list')).length,2)
 console.log('Vue draft, road editing and undo ok')
 await p.goto(base+'/?campus=lintong&from=1&to=4')
 await p.waitForSelector('#bluePath[d]',{state:'attached'})
 console.log('legacy',await p.innerText('#summary'))
 await p.click('#leave');await p.click('#find');await p.fill('#q','图书');await p.click('#list button')
 await p.waitForSelector('#detail strong:text("图书馆")')
 await p.goto(base+'/?campus=lintong&studio=1')
 await p.waitForFunction(()=>window.campusReady)
 await p.screenshot({path:'build/editor-lintong.png'})
 assert.deepEqual(errors,[])
 await browser.close();browser=null
 const png=Buffer.from(await call('scene_capture',{focus:3}),'base64')
 assert(png.length>5000);fs.writeFileSync('build/mcp.png',png)
 console.log('capture',png.length)
 const original=await call('campus_info',{campus:'lintong'})
 const preview=await call('edit_begin',{campus:'lintong'})
 await call('building_move',{campus:'lintong',draft:preview.draft,id:4,de:-2,dn:5})
 const shot=await call('scene_capture',{campus:'lintong',draft:preview.draft,view:'tour',focus:4})
 assert(shot.length>5000)
 await call('edit_cancel',{campus:'lintong',draft:preview.draft})
 assert.equal((await call('campus_info',{campus:'lintong'})).revision,original.revision)
 console.log('Lintong draft screenshot and isolation ok')
 server.kill();await once(server,'exit');server=await start()
 assert.equal((await call('building_get',{id:4})).name,'实验中心')
 console.log('restart ok')
}finally{
 await browser?.close()
 await client.close()
 server.kill()
}