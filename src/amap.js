'use strict'
// Keep saved points in the planner's original coordinate space. Convert only
// when composing a URL for the official Amap embedded page.
function amapCoord(p){
  const [lon,lat]=coords(p)
  if(lon<72.004||lon>137.8347||lat<.8293||lat>55.8271)return [lon,lat]
  const x=lon-105,y=lat-35,pi=Math.PI
  const wave=(a,f,b,g)=>2*(a*Math.sin(f*pi)+b*Math.sin(g*pi))/3
  const ripple=wave(20,6*x,20,2*x)
  const dLat=-100+2*x+3*y+.2*y*y+.1*x*y+.2*Math.sqrt(Math.abs(x))+ripple+
    wave(20,y,40,y/3)+wave(160,y/12,320,y/30)
  const dLon=300+x+2*y+.1*x*x+.1*x*y+.1*Math.sqrt(Math.abs(x))+ripple+
    wave(20,x,40,x/3)+wave(150,x/12,300,x/30)
  const a=6378245,e=.006693421622965943,theta=lat*pi/180
  const m=1-e*Math.sin(theta)**2
  return [lon+dLon*180*Math.sqrt(m)/(pi*a*Math.cos(theta)),lat+dLat*180*m**1.5/(pi*a*(1-e))]
}

const amap=(()=>{
  const pane=$('.amap-pane'),box=$('.amap-frame'),menu=$('.amap-view'),status=$('.amap-status span')
  const out=$('.amap-out'),tools=$('.amap-tools'),pickbar=$('.pickbar'),results=$('.amap-near')
  let items=[],selected='',activeUrl='',timeout,extra=null,auto=false,skipFallback=false,restoreFix=false
  const types={car:'car',walk:'walk',train:'bus',bike:'ride'}
  const at=(p,places=6)=>{
    const [lon,lat]=amapCoord(p)
    return {lng:lon.toFixed(places),lat:lat.toFixed(places)}
  }
  const publicName=p=>(POI[p.k]||p.k.startsWith('poi'))?p.name:''
  const coordName=p=>{
    const {lng,lat}=at(p)
    const label=publicName(p).replace(/[,;&]/g,' ')
    return [lng,lat,label].join(',')
  }
  function areaView(){
    // A tile failure should never send the precise location or route endpoints.
    const level=Math.log2(WORLD*projection.scale/256)
    const z=Math.max(4,Math.min(auto?13:18,sdk?.ready&&camera?.exact?level:Math.floor(level)))
    return {id:'area',label:focused?'高德 · 当前区域':'高德 · 地图与行程',kind:'view',params:{...at(currentCenter(),auto?2:6),zoom:z}}
  }
  function placeView(p,id='place',prefix=''){
    const label=prefix+p.name
    const params={...at(p),zoom:16}
    if(publicName(p))params.name=p.name
    return {id,label,kind:'place',key:p.k,params}
  }
  let legCamera=null
  function legView(from,to,mode,id){
    const label=(mode==='train'?'公交 / 地铁':methods[mode])+' · '+from.name+' → '+to.name
    const params={from:coordName(from),to:coordName(to),type:types[mode]||'car'}
    if(mode==='bike')params.ride_type='bike'
    const stop=id==='draft'?focused:stops()[Number(id.slice(3))+1]
    const r=routeFor(from,to,mode,stop?.road)
    if(!r.direct||maps.keyed&&mode!=='train'){
      const alternatives=id==='draft'?r.alternatives||[]:[]
      const bounds=[r,...alternatives].reduce((box,path)=>path.pts.reduce(([l,t,h,b],[x,y])=>[Math.min(l,x),Math.min(t,y),Math.max(h,x),Math.max(b,y)],box),[Infinity,Infinity,-Infinity,-Infinity])
      const [l,t,h,b]=bounds
      const scale=Math.min((projection.w-88)/Math.max(1,h-l),(projection.h-120)/Math.max(1,b-t))
      const zoom=Math.max(4,Math.min(18,Math.floor(Math.log2(WORLD*scale/256))))
      return {id,label,kind:'view',leg:{from,to,r},params:legCamera?.id===id?legCamera.params:{...at({x:(l+h)/2,y:(t+b)/2}),zoom}}
    }
    return {id,label,kind:'dir',params}
  }
  function listNearby(points=[]){
    if(points.length&&(pane.hidden||selected!=='area'||focused||!shade.hidden))return
    results.hidden=!points.length
    if(!points.length){results.replaceChildren();return}
    const center=currentCenter()
    const rows=points.map(p=>({p,d:meters(center,p)})).sort((a,b)=>a.d-b.d)
    results.innerHTML='<div>'+rows.map(({p,d})=>action('amapSpot:'+p.k,dot(p)+safe(p.name)+'<small>'+showKM(d)+'</small>')).join('')+'</div>'+
      action('amapHideNearby',I('x',16),'link',aria('收起周边地点'))
  }
  let toolbarKey='',options=''
  function toolbar(item){
    const area=item.id==='area'&&!focused
    $('.tabs').hidden=!area||!!pick
    if(!area)listNearby()
    mapPicker.bind(item)
    const key=[area,item.kind,item.key,!!pick,!!focused,routeOnly,maps.keyed].join('/')
    if(toolbarKey===key)return
    toolbarKey=key
    tools.hidden=!!focused
    if(focused){tools.replaceChildren();return}
    const btn=(id,label,cls='link',title='')=>action(id,label,cls,title?aria(title)+' title="'+safe(title)+'"':'')
    const names=btn('amapMerchants','商户选址','link','用高德选址组件获取商户名称和地址')
    const back=btn('amapArea',I('pin',15)+'地图选点','primary')
    if(area){
      tools.innerHTML=(pick?'':btn('amapLocate',I('locate',18),'link','定位我的位置'))+
        btn('amapMinus',I('minus',16),'minor','缩小高德地图')+btn('amapPlus',I('plus',16),'minor','放大高德地图')+
        (pick?btn('amapCenter','选中心点','primary'):btn('newPin',I('plus',15)+'新增点位','primary'))+btn('amapNearby','搜周边')+btn('routeOnly',routeOnly?'显示周边':'只看路线')+names
    }else if(item.kind==='picker'){
      tools.innerHTML=back+btn('amapForget','清除选址凭据')
    }else if(item.key){
      tools.innerHTML=btn('amapPoint:'+item.key,pick?'使用此地点':'详情与团购')+
        (pick?'':btn('place:'+item.key,I('plus',15)+'加入计划','primary'))+back
    }else tools.innerHTML=back+(item.kind==='search'?(maps.keyed?btn('searchRemote','搜可添加地点'): ''):'')+names
  }
  function hint(item){
    if(item.kind==='picker')return '点击高德商户列表里的地点，带回名称和地址。'
    if(item.leg?.r.direct)return '暂无高德道路数据，仅显示起终点。'
    if(item.leg)return '高德路线 · '+showKM(item.leg.r.length)+' · '+duration(item.leg.r.len)
    if(item.kind==='dir')return '高德实时预览，尚未取得可保存的道路数据。'
    if(item.kind==='place')return '可使用当前地点，或点「地图选点」在它附近选位置。'
    if(item.kind==='search')return '高德搜索页供浏览，可通过地图选点添加地点。'
    if(focused)return '点编辑栏的「地图选点」可更换新路程的起终点。'
    if(item.id==='free')return '自由浏览不会同步拖动位置。点「地图选点」返回原区域。'
    if(item.params.zoom<12)return '滚轮放大地图后查看商户。'
    if(pick)return '点选标记或地图位置，填入当前项目。'
    if(sdk?.ready)return '拖动或滚轮缩放，点击高德热点查看详情。'
    return maps.keyed?'右键选择「搜索此处周边」，或点击底部「搜周边」。':'点计划标记看详情，识别商户请配置地图服务。'
  }
  // Keep recent regional views alive. A buffered frame is never reparented:
  // moving an iframe between nodes causes the browser to reload it.
  const layers=new Map()
  let displayed=null,requested=null,sdkAuth=null,sdk=null,failedSdk=false
  let imageFailure=-1,renderKey=''
  const sdkLabel=()=>sdk?'连续地图 · ':requested?.controller?'轻量底图 · ':
    imageFailure===maps.version?'轻量底图不可用，已切回嵌入地图。':failedSdk?'JS 地图加载失败，已切回嵌入地图。':'嵌入地图 · '
  function discard(layer){
    clearTimeout(layer.delay)
    layer.controller?.abort()
    if(layer.blob)URL.revokeObjectURL(layer.blob)
    layer.port?.close()
    layer.el.remove()
    layers.delete(layer.url)
    if(displayed===layer)displayed=null
    if(requested===layer)requested=null
  }
  function dropLayers(){
    mapPicker.native(false)
    for(const l of layers.values())discard(l)
    if(sdk){discard(sdk);sdk=null}
    activeUrl=''
  }
  function configureSDK(auth){
    sdkAuth=auth;failedSdk=false
    dropLayers()
  }
  function showLayer(layer){
    if(layer!==requested||!layer.el.isConnected)return
    if(displayed&&displayed!==layer)displayed.el.hidden=true
    displayed=layer
    $('[data-act=continuous]').hidden=layer===sdk||location.protocol==='file:'
    mapPicker.native(layer===sdk)
    if(layer.controller){
      for(const old of layers.values())if(!old.controller)discard(old)
    }
    layer.el.hidden=false
    layer.el.style.transform=''
    layer.el.style.opacity='1'
    clearTimeout(timeout)
    status.textContent=sdkLabel()+hint(layer.item)
  }
  function stage(layer,item){
    if(requested){
      requested.el.removeAttribute('data-target')
      if(requested!==displayed&&requested!==layer)requested.el.hidden=true
    }
    layer.item=item;requested=layer;layer.el.hidden=false
    layer.el.dataset.target='1'
    if(displayed&&displayed!==layer){
      const prev=displayed.item.params,cur=item.params
      const a=project(+prev.lng,+prev.lat),b=project(+cur.lng,+cur.lat)
      const factor=2**(cur.zoom-prev.zoom),unit=256*2**cur.zoom/WORLD
      displayed.el.style.transform='translate('+((a.x-b.x)*unit)+'px,'+((a.y-b.y)*unit)+'px) scale('+factor+')'
    }
    if(layer.ready)return showLayer(layer)
    layer.el.style.opacity=displayed?'0':'1'
  }
  function drawRoads(paths,alternatives){
    if(!sdk?.ready)return false
    if(alternatives===sdk.alternatives&&paths.length===sdk.paths?.length&&paths.every((p,i)=>p===sdk.paths[i]))return true
    sdk.alternatives=alternatives
    sdk.paths=paths
    sdk.port.postMessage({type:'roads',alternatives,paths:paths.map(pts=>pts.map(([x,y])=>amapCoord({x,y})))})
    return true
  }
  function sdkView(item){
    if(!sdk){
      const el=document.createElement('iframe')
      el.setAttribute('sandbox','allow-scripts')
      el.title='高德连续地图';el.inert=true;el.src='./src/sdk.html'
      const layer=sdk={el,revision:0}
      const fail=()=>{
        if(sdk!==layer)return
        failedSdk=true;dropLayers();showItem(true)
      }
      el.onload=()=>{
        if(sdk!==layer)return
        const channel=new MessageChannel()
        layer.port=channel.port1
        layer.port.onmessage=({data})=>{
          if(sdk!==layer)return
          if(data==='error')return fail()
          if(data==='ready'&&!layer.ready){
            layer.ready=true;clearTimeout(layer.delay);showLayer(layer)
            mapPicker.render()
          }
          if(layer.ready&&data?.revision===layer.revision){
            layer.syncing=data.type==='idle'
            try{mapPicker.receive(data)}finally{layer.syncing=false}
          }
        }
        el.contentWindow.postMessage({type:'start',...sdkAuth,view:layer.item.params},'*',[channel.port2])
      }
      layer.delay=setTimeout(fail,14000)
      box.appendChild(el)
    }
    // A gesture already moved the SDK camera. Don't send the resulting
    // planner update back as another camera change or interrupt the next tap.
    if(sdk.syncing){
      sdk.item=item
      clearTimeout(timeout)
      return
    }
    stage(sdk,item)
    if(sdk.port)sdk.port.postMessage({...item.params,revision:++sdk.revision})
  }
  // One full viewport per image, in logical Web Mercator pixels. At zoom 17
  // AMap no longer increases zoom for HD, so use at most 16 for HD requests.
  function imageParams({lng,lat,zoom}){
    let divisor=1
    const w=box.clientWidth,h=box.clientHeight
    if(!w||!h)return null
    // At level 17 the HD image doubles its dimensions without zooming in.
    // Keep its geographic extent consistent with the planner at level 18.
    while(Math.max(w,h)>1024*divisor||zoom-Math.log2(divisor)>(divisor===1?17:16))divisor*=2
    const scale=divisor>1?2:1
    return {location:lng+','+lat,zoom:zoom-Math.log2(divisor),
      width:Math.ceil(w/divisor),height:Math.ceil(h/divisor),scale}
  }
  async function fetchImage(layer,params){
    if(requested!==layer)return
    if(mapPicker.moving){
      layer.delay=setTimeout(()=>fetchImage(layer,params),100)
      return
    }
    try{
      const signal=AbortSignal.any([layer.controller.signal,AbortSignal.timeout(4800)])
      const data=await maps.api('basemap',params,signal)
      if(requested!==layer)return
      signal.throwIfAborted()
      layer.el.src=layer.blob=URL.createObjectURL(data)
      await layer.el.decode()
      if(requested!==layer)return
      layer.ready=true
      showLayer(layer)
    }catch{
      if(requested!==layer)return
      imageFailure=maps.version
      discard(layer)
      showItem()
    }
  }
  function regionView(item,href,params){
    const id=params?JSON.stringify(params):href
    const cached=layers.get(id)||(!params&&[...layers.values()].find(l=>{
      if(l.controller)return false

      const a=l.item.params,b=item.params
      if(a.zoom!==b.zoom)return false
      const p=project(+a.lng,+a.lat),q=project(+b.lng,+b.lat)
      return Math.hypot(p.x-q.x,p.y-q.y)*256*2**b.zoom/WORLD<.5
    }))
    if(requested&&requested!==cached&&!requested.ready)discard(requested)
    if(cached){
      layers.delete(cached.url);layers.set(cached.url,cached)
      stage(cached,item)
      return
    }
    const el=document.createElement(params?'img':'iframe')
    const layer={el,url:id}
    if(params){
      layer.controller=new AbortController()
      el.alt='高德地图'
      el.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
      el.draggable=false
      layer.delay=setTimeout(()=>fetchImage(layer,params),displayed?80:0)
    }else{
      el.inert=true;el.tabIndex=-1;el.title='高德地图 · '+item.label
      el.referrerPolicy='strict-origin-when-cross-origin'
      el.onload=()=>{
        if(!el.hasAttribute('src')||!el.isConnected)return
        layer.delay=setTimeout(()=>{layer.ready=true;showLayer(layer)},displayed?300:0)
      }
      if(displayed)layer.delay=setTimeout(()=>{el.src=href},60)
      else el.src=href
    }
    layers.set(id,layer)
    stage(layer,item)
    box.appendChild(el)
    for(const l of layers.values()){
      if(layers.size<=(params?6:2))break
      if(l!==displayed&&l!==requested)discard(l)
    }
  }
  function showItem(force=false){
    const item=items.find(i=>i.id===selected)||items[0]
    selected=menu.value=item.id
    toolbar(item)
    const url=new URL('https://www.amap.com/ssr/embed/'+item.kind)
    url.search=new URLSearchParams({...item.params,platform:'pc',src:'guangchi-local'}).toString()
    const native=item.kind==='picker'
    const href=native?mapPicker.url(item.params):url.href
    const locked=!!item.leg||item.id==='area'&&!focused
    if(force)imageFailure=-1
    const image=locked&&(!sdkAuth||failedSdk)&&maps.light&&imageFailure!==maps.version?imageParams(item.params):null
    const nextKey=image?JSON.stringify(image)+maps.version:href
    const same=!!requested===locked&&activeUrl===href&&renderKey===nextKey
    renderKey=nextKey
    if(!force&&same){status.textContent=sdkLabel()+hint(item);return}
    if(force||!locked)dropLayers()
    if(locked&&!requested&&!displayed)box.replaceChildren()
    activeUrl=href
    out.hidden=native
    if(native)out.removeAttribute('href')
    else out.href=activeUrl
    clearTimeout(timeout)
    if(locked){
      status.textContent=sdkLabel()+hint(item)
      timeout=setTimeout(()=>{status.textContent='底图加载较慢，可点「重载」。'},12000)
      if(sdkAuth&&!failedSdk)return sdkView(item)
      return regionView(item,href,image)
    }
    $('[data-act=continuous]').hidden=true
    const frame=document.createElement('iframe')
    frame.title='高德地图 · '+item.label
    frame.referrerPolicy='strict-origin-when-cross-origin'
    frame.inert=locked
    if(locked)frame.tabIndex=-1
    frame.allowFullscreen=true
    frame.src=activeUrl
    status.textContent='正在连接高德地图…'
    const slow=()=>{if(frame.isConnected)status.textContent=native?'商户选址加载较慢，可点「重载」或「地图选点」。':'连接较慢，可点「重载」或「新窗口」。'}
    timeout=setTimeout(slow,12000)
    frame.addEventListener('error',slow)
    frame.addEventListener('load',()=>{
      if(!frame.isConnected)return
      clearTimeout(timeout)
      if(native)mapPicker.handshake(frame)
      status.textContent=hint(item)
    })
    box.replaceChildren(frame)
  }
  function sync(){
    const ready=focused&&focused.p!==focused.from
    if(pane.hidden)return
    const area=areaView()
    items=[area]
    if(focused){
      if(ready)items.unshift(legView(point(focused.from),point(focused.p),focused.mode,'draft'))
      items.push(placeView(point(focused.from),'from','起点 · '))
      if(ready)items.push(placeView(point(focused.p),'to','终点 · '))
    }else{
      if(extra)items.unshift(extra)
      const day=stops()
      items.push({...area,id:'free',label:'高德 · 自由浏览'})
      day.forEach((s,i)=>{
        items.push(placeView(point(s.p),'stop'+i,(i+1)+' · '))
        const next=day[i+1]
        if(next&&next.p!==s.p)items.push(legView(point(s.p),point(next.p),next.mode,'leg'+i))
      })
      if(gps)items.push(placeView(gps,'gps'))
    }
    const labels=items.map(o=>'<option value="'+o.id+'">'+safe(o.label)+'</option>').join('')
    if(options!==labels)menu.innerHTML=options=labels
    showItem()
  }
  new ResizeObserver(()=>{
    if(requested?.controller&&!pane.hidden)showItem()
  }).observe(box)
  function open(item=null,automatic=false){
    hideSearch()
    stopLocating()
    restoreFix=!!gps&&!info.hidden&&!!info.querySelector('[data-act=startgps]')
    info.hidden=true
    if(!shade.hidden&&!focused)closePanel()
    auto=automatic
    extra=item
    selected=item?.id||(focused&&!auto?'draft':'area')
    pane.hidden=false
    atlas.classList.add('using-amap')
    $('.amap-head').after(pickbar)
    pane.append(info)
    for(const el of atlas.children)if(el!==pane)el.inert=true

    sync()
    if(root.clientWidth<=690&&item)atlas.scrollIntoView({block:'nearest'})
  }
  function context(){
    listNearby()
    legCamera=null
    skipFallback=false
    restoreFix=false
    extra=null
    if(!pane.hidden)selected=focused&&(!auto||selected==='draft')?'draft':'area'
  }
  function recenter(p){
    auto=false
    changeView(p);drawMap()
  }
  function locateHere(){
    auto=false
    locate()
  }
  function toArea(){
    const item=items.find(o=>o.id===selected)
    extra=null;selected='area'
    if(item?.key)return recenter({...point(item.key),exact:true,scale:.25})
    sync()
  }
  function merchants(){
    if(!mapPicker.enabled)return mapPicker.configure()
    const c=at(currentCenter(),auto?2:6)
    const keywords=query.value.trim()||pick?.originalQuery?.trim()||'餐饮,休闲娱乐,风景名胜'
    open({kind:'picker',id:'merchants',label:'高德 · 商户选址',
      params:{keywords,center:[c.lng,c.lat].join(','),zoom:16,radius:1500,total:30}})
  }
  function searchAction(){
    return action('amapSearch',I('pin')+'在高德搜索周边','keyrow link')
  }
  function search(){
    const keyword=query.value.trim()
    if(!keyword)return
    if(mapPicker.enabled)return merchants()
    open({kind:'search',id:'search',label:'高德搜索 · '+keyword,
      params:{keyword,...at(currentCenter(),3),radius:3000,zoom:14}})
  }
  function place(k){open(placeView(point(k)))}
  menu.addEventListener('change',()=>{selected=menu.value;showItem()})
  pane.addEventListener('pointerdown',e=>e.stopPropagation())
  pane.addEventListener('wheel',e=>e.stopPropagation(),{passive:true})
  return {configureSDK,drawRoads,get hasSDK(){return !!sdkAuth},moveLeg(params){legCamera={id:selected,params};sync()},sync,open,context,place,search,searchAction,toArea,merchants,recenter,listNearby,locateHere,
    reload:()=>showItem(true),get visible(){return !pane.hidden}}
})()

