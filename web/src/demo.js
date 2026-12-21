function appendGuide(panel,a){
 const entry=guide[a.id-1]
 if(!entry||entry[0]!==a.name)return
 const p=document.createElement('p')
 p.style.cssText='max-width:min(268px,70vw);line-height:1.6;margin:7px 0;font-size:13px;color:#385d64;white-space:normal'
 p.textContent=entry[1]
 panel.append(p)
}
function setupDemo(){
 const launch=document.createElement('button')
 launch.id='networkDemo'
 launch.textContent='查看路网与 Dijkstra 演示 →'
 launch.style.cssText='background:#d9f2eb;color:#125950;width:100%;margin:5px 0;font-weight:bold'
 document.querySelector('#summary').after(launch)
 launch.onclick=()=>{
  const source=document.querySelector('#origin'),target=document.querySelector('#destination')
  const a=+source.value-1,b=+target.value-1
  if(![source,target].every(el=>{
   const entry=guide[+el.value-1]
   return entry && el.selectedOptions[0].textContent.endsWith(entry[0])
  })){
   alert('演示仅支持临潼原始地图中的 44 个地点。');return
  }
  const start=ports[a],end=ports[b],trace=[],result=dijkstra(start,end,trace)
  const host=document.createElement('div')
  document.body.append(host)
  const root=host.attachShadow({mode:'open'})
  root.innerHTML=`
   <style>
   dialog{width:min(920px,94vw);height:min(820px,94dvh);padding:0;border:0;border-radius:18px;color:#183f46;background:#fcfffe;font:14px/1.5 system-ui;overflow:auto}
   dialog::backdrop{background:#092b39a8}
   section{display:flex;flex-direction:column;height:100%;min-height:430px}
   header,footer,nav{display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:9px 14px}
   header{justify-content:space-between}b{font-size:16px}small{display:block;color:#506e76}
   button,select{border:none;padding:7px 10px;border-radius:8px;background:#e2efee;color:#17505a;font:inherit;cursor:pointer}
   button:hover{background:#cce5df}#play{background:#09685d;color:white}
   main{flex:1;min-height:135px;position:relative;background:#edf5f4;overflow:hidden}
   svg{width:100%;height:100%;position:absolute;touch-action:none;cursor:grab}
   nav{position:absolute;right:0;top:0}nav button{background:white}
   output{position:absolute;bottom:5px;left:8px;background:#ffffffed;border-radius:6px;padding:3px 7px;pointer-events:none}
   article{padding:8px 14px;background:#f6faf9;overflow:auto;max-height:85px}
   input[type=range]{flex:1;min-width:75px;accent-color:#09685d}
   </style>
   <dialog aria-label="带权无向图"><section>
   <header><div><b>${guide[a][0]} → ${guide[b][0]}</b>
   <small>临潼原始路网 · ${nodes.length} 个顶点 · ${graph.reduce((n,g)=>n+g.length,0)/2} 条双向道路段 · 米</small></div>
   <button id="close">关闭</button></header>
   <main><svg></svg><nav><button id="minus">−</button><button id="plus">＋</button><button id="reset">全图</button></nav>
   <output>拖动平移，放大查看权重，点选道路查看长度</output></main>
   <footer><label><input type="checkbox" checked>边权</label>
   <span style="color:#ad6100">● 候选</span><span style="color:#087366">● 已确定</span><span style="color:#c43c54">● 当前 / 最短路</span></footer>
   <article></article>
   <footer><button id="play">播放</button><button id="step">单步</button><input aria-label="演示进度" type="range" min="0" value="0" max="${trace.length}">
   <select aria-label="播放速度"><option value="500">慢速</option><option value="90" selected>正常</option><option value="20">快速</option></select>
   <button id="finish">结果</button></footer></section></dialog>`
  const get=s=>root.querySelector(s),svg=get('svg'),slider=get('[type=range]'),play=get('#play')
  const xs=nodes.map(p=>p[0]),ys=nodes.map(p=>p[1])
  const left=Math.min(...xs)-35,top=Math.min(...ys)-35,w=Math.max(...xs)-left+35,h=Math.max(...ys)-top+35
  let zoom=1,x=left,y=top,timer,drag
  function drawView(){
   svg.setAttribute('viewBox',[x,y,w/zoom,h/zoom].join(' '))
   if(!svg.isConnected)return
   const k=svg.getScreenCTM().a
   const size=11/k
   weights.setAttribute('font-size',size)
   weights.setAttribute('stroke-width',size*.25)
   const used=[]
   labels.forEach(([px,py,cost],i)=>{
    const el=weights.children[i]
    const visible=cost>14/zoom && !used.some(([a,b])=>Math.abs(px-a)<size*3.2 && Math.abs(py-b)<size*1.35)
    el.style.display=visible?'':'none'
    el.setAttribute('y',py-size*.45)
    if(visible)used.push([px,py])
   })
  }
  function scale(z){
   z=Math.max(1,Math.min(12,z))
   x+=w*(1/zoom-1/z)/2;y+=h*(1/zoom-1/z)/2;zoom=z;drawView()
  }
  get('#plus').onclick=()=>scale(zoom*1.6)
  get('#minus').onclick=()=>scale(zoom/1.6)
  get('#reset').onclick=()=>{x=left;y=top;zoom=1;drawView()}
  svg.onwheel=e=>{e.preventDefault();scale(zoom*(e.deltaY<0?1.25:.8))}
  svg.onpointerdown=e=>{
   drag=[e.clientX,e.clientY,x,y];svg.setPointerCapture(e.pointerId)
   if(e.target.dataset.info)get('output').textContent=e.target.dataset.info
  }
  svg.onlostpointercapture=()=>drag=null
  svg.onpointermove=e=>{
   if(!drag)return
   const k=svg.getScreenCTM().a
   x=drag[2]+(drag[0]-e.clientX)/k;y=drag[3]+(drag[1]-e.clientY)/k;svg.setAttribute('viewBox',[x,y,w/zoom,h/zoom].join(' '))
  }
  function add(tag,attrs,text){
   const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
   for(const key in attrs)el.setAttribute(key,attrs[key])
   if(text)el.textContent=text
   svg.append(el);return el
  }
  const labels=[]
  graph.forEach((edges,i)=>edges.forEach(({to,cost,name})=>{
   if(to<=i)return
   const [x1,y1]=nodes[i],[x2,y2]=nodes[to]
   const attrs={x1,y1,x2,y2}
   add('line',{...attrs,stroke:'#9eb9bd','stroke-width':2})
   add('line',{...attrs,stroke:'transparent','stroke-width':10,'data-info':name+' · V'+i+' ↔ V'+to+' · '+cost.toFixed(2)+' 米'})
   labels.push([(x1+x2)/2,(y1+y2)/2,cost])
  }))
  const path=add('polyline',{fill:'none',stroke:'#d93252','stroke-width':6,'pointer-events':'none'})
  const dots=nodes.map(([cx,cy],i)=>add('circle',{cx,cy,r:3,'data-info':'顶点 V'+i}))
  const weights=add('g',{'pointer-events':'none',fill:'#344d60','font-size':10,'text-anchor':'middle',stroke:'#edf5f4','stroke-width':3,'paint-order':'stroke'})
  for(const [x,y,cost] of labels)weights.append(add('text',{x,y:y-3},cost.toFixed(1)))
  get('[type=checkbox]').onchange=e=>weights.style.display=e.target.checked?'':'none'
  for(const i of new Set([start,end])){
   const [x,y]=nodes[i]
   add('circle',{cx:x,cy:y,r:12,fill:i===start?'#006353':'#bc3048'})
   add('text',{x,y:y+5,fill:'white','font-size':14,'text-anchor':'middle'},start===end?'同':i===start?'起':'终')
  }
  function pause(){clearInterval(timer);timer=null;play.textContent='播放'}
  function render(){
   const n=+slider.value,last=trace[n-1],finished=n===trace.length
   const colors=nodes.map(()=>'#658693')
   for(const {u,updates} of trace.slice(0,n)){
    colors[u]='#008877'
    for(const [v] of updates)colors[v]='#ed9e24'
   }
   dots.forEach((el,i)=>{
    el.setAttribute('fill',i===last?.u?'#d93252':colors[i])
    el.setAttribute('r',i===last?.u?8:3)
   })
   path.setAttribute('points',finished?result.path.map(i=>nodes[i].join(',')).join(' '):'')
   get('article').textContent=finished?
    '已确定 '+n+' 个顶点 · 最短距离 '+result.meters.toFixed(2)+' 米 · V'+result.path.join(' → V'):
    last?'第 '+n+' 步 · 确定 V'+last.u+'，距起点 '+last.best.toFixed(2)+' 米。'+(last.updates.length?'更新 '+last.updates.map(([i,d])=>'V'+i+' 为 '+d.toFixed(2)+' 米').join('、'):'相邻顶点距离未缩短。'):
    'Dijkstra · 从 V'+start+' 到 V'+end+'。每步确定距离起点最近的未确定顶点，再尝试缩短相邻顶点的距离。'
   if(finished){pause();play.textContent='重播'}
  }
  function step(){slider.value=+slider.value+1;render()}
  play.onclick=()=>{
   if(timer)return pause()
   if(+slider.value===trace.length)slider.value=0
   play.textContent='暂停';timer=setInterval(step,+get('select').value);step()
  }
  get('select').onchange=()=>{if(timer){pause();play.click()}}
  slider.oninput=()=>{pause();render()}
  get('#step').onclick=()=>{pause();step()}
  get('#finish').onclick=()=>{pause();slider.value=trace.length;render()}
  get('#close').onclick=()=>get('dialog').close()
  get('dialog').onclose=()=>{pause();host.remove()}
  host.addEventListener('keydown',e=>e.stopPropagation())
  get('dialog').showModal();drawView();render()
  const observer=new ResizeObserver(drawView)
  observer.observe(svg)
  get('dialog').addEventListener('close',()=>observer.disconnect())
 }
}
