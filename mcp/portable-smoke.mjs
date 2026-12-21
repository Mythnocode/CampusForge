import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import path from 'node:path'
const c=new Client({name:'portable',version:'1'})
const file=path.resolve(process.argv[2]||'XPU-MCP.cmd')
const t=new StdioClientTransport({command:'cmd.exe',args:['/d','/c',file],env:{PATH:process.env.SystemRoot+'\\System32',SystemRoot:process.env.SystemRoot}})
try{
 await c.connect(t)
 console.log('tools',(await c.listTools()).tools.length)
 const a=await c.callTool({name:'campus_list',arguments:{}})
 if(a.isError||!a.content[0].text.includes('lintong'))throw Error('campus_list failed')
 console.log('campus_list OK')
}finally{await c.close()}
