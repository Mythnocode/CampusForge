export const params=new URLSearchParams(location.search)
export const campus=params.get('campus')||'lintong'
export let draft=params.get('draft')||''
export function useDraft(token){
 draft=token||''
 const url=new URL(location.href)
 if(draft)url.searchParams.set('draft',draft)
 else url.searchParams.delete('draft')
 history.replaceState(null,'',url)
}
async function post(path,body){
 const r=await fetch(path,{method:'POST',headers:{'X-XPU':'studio'},body})
 const result=await r.json()
 if(!r.ok||result.error)throw Error(result.error||'本地服务异常')
 return result
}
export const rpc=(op,args={})=>post('/rpc',JSON.stringify({campus,draft,op,...args}))
export const upload=bytes=>post('/asset',bytes)
export function observe(refresh){
 const channel=new EventSource('/events')
 channel.onmessage=()=>refresh()
 return channel
}
export function drawing(state){
 const [[a,b,c],[d,e,f]]=state.affine
 return ([east,north])=>[((east-c)*e-(north-f)*b)/(a*e-b*d),((north-f)*a-(east-c)*d)/(a*e-b*d)]
}
export function page(id,studio,extra={}){
 return '?'+new URLSearchParams({campus:id,...studio?{studio:1}:{},...draft&&id===campus?{draft}:{},...extra})
}