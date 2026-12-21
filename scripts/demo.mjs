import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
const file=name=>fileURLToPath(new URL('../'+name,import.meta.url))
const read=name=>fs.readFileSync(file(name),'utf8').replaceAll('\r\n','\n')
const guide=read('core/places.inc').trim().split('\n').map(line=>JSON.parse('['+line.slice(6,-1)+']'))
const html=read('index.html')
const demo='const guide='+JSON.stringify(guide)+'\n'+read('web/src/demo.js')
const graph=html.slice(html.indexOf('const [lengths,access]'),html.indexOf('const planner='))
export const plugin={
 name:'campus-demo',
 resolveId(id){if(id==='virtual:campus-demo')return '\0'+id},
 load(id){
  if(id==='\0virtual:campus-demo')return "const roads="+JSON.stringify(JSON.parse(read('web/src/map.json')).roads)+'\n'+graph+demo+'\nexport {appendGuide,setupDemo}'
 }
}
if(process.argv.includes('--sync')){
 const before=html.split('// BEGIN CAMPUS DEMO')[0].split('let ready=false;environment()')[0]
 const after=html.slice(html.indexOf('let ready=false;environment()'))
 const output=before+'// BEGIN CAMPUS DEMO\n'+demo+'\nsetupDemo()\n\n'+after
 fs.writeFileSync(file('index.html'),output.replaceAll('\n','\r\n'))
}
