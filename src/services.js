'use strict'
let lastSearch=0
const encodePoint=p=>amapCoord(p).map(n=>n.toFixed(6)).join(',')
function merchants(data){
  return (data.pois||[]).map(p=>{
    const [x,y]=String(p.location).split(',').map(Number)
    if(!x||!y||!p.id||!p.name)return null
    const code=String(p.typecode),type=/^050[56]/.test(code)?'cafe':code.startsWith('05')?'eats':code.startsWith('11')?'sight':'fun'
    const k='amap'+p.id.replace(/[^a-zA-Z0-9]/g,'')
    const info=p.business||{}
    const detail=[Number(info.rating)>0?info.rating+' 分':'',Number(info.cost)>0?'人均 ¥'+info.cost:'',
      typeof info.opentime_today==='string'&&info.opentime_today?'今日营业 '+info.opentime_today:''].filter(Boolean).join(' · ')
    const place=point(tempPoint({...fromAmap(x,y),name:p.name.slice(0,48),area:String(p.address||p.type||'高德商户').slice(0,80),kind:type,k}))
    place.business=detail
    return place
  }).filter(Boolean)
}
async function onlineSearch(){
  if(!maps.keyed)return amap.search()
  const term=query.value.trim(),res=$('.results')
  if(!term||Date.now()-lastSearch<400)return
  lastSearch=Date.now()
  res.hidden=false;res.innerHTML='<div class="lookup">正在搜索高德地点…</div>'
  try{
    const data=await maps.api('search',{keywords:term,location:encodePoint(currentCenter())})
    if(query.value.trim()!==term||res.hidden)return
    res.innerHTML=merchants(data).map(p=>poiRow(p,p.area)).join('')||'<div class="lookup">附近未找到结果，试试加上城市名</div>'
    drawMap()
  }catch(e){if(query.value.trim()===term)res.innerHTML='<div class="lookup">'+safe(e.message)+'</div>'+amap.searchAction()}
}
let areaToken=0,areaKey='',areaItems=[],areaStatus=''
const cacheAreas=new Map()
function resetArea(){
  areaToken++;areaKey='';areaItems=[];areaStatus=''
}
function areaQuery(){
  const center=currentCenter(),[x,y]=coords(center)
  // Bucket by neighborhood, never by zoom. Reuse a mixed response for
  // category filtering when it already contains relevant places.
  const lon=(Math.round(x*400)/400).toFixed(5),lat=(Math.round(y*400)/400).toFixed(5)
  const kind=pick?'grid':category
  const region=[maps.version,lon,lat].join('/')
  return {lon,lat,kind,radius:1800,region,id:region+'/'+kind}
}
const areaRequests=new Map()
function cachedArea(q){
  const local=cacheAreas.get(q.id)
  if(local)return local
  const all=cacheAreas.get(q.region+'/grid')
  const matched=all?.filter(p=>p.kind===q.kind)
  return matched?.length?matched:null
}
function filterArea(items){
  const center=currentCenter(),zoom=mapPicker.zoom
  const radius=Math.max(160,Math.min(1800,1800*2**(15-zoom)))
  return items.filter(p=>meters(center,p)<radius).sort((a,b)=>meters(center,a)-meters(center,b))
}
function areaUI(){

  const title=areaStatus==='busy'?'查找中…':areaItems.length?'周边 '+areaItems.length:areaStatus==='error'?'重试周边':areaStatus==='empty'?'附近暂无':'搜周边'
  const other=$('[data-act=amapNearby]')
  if(other){other.textContent=title;other.disabled=areaStatus==='busy'}
  const summary=$('.area-note')
  summary.hidden=!['error','empty'].includes(areaStatus)
  if(!summary.hidden)summary.innerHTML=(areaStatus==='empty'?'高德未查到匹配地点':'周边服务暂不可用')+' '+action('retryNearby','重试','link')+' '+action('areaSearch','高德搜附近','link')
}
function scheduleArea(){
  if(!projection)return
  const q=areaQuery()
  if(areaKey&&areaKey!==q.id){resetArea();amap.listNearby()}
  const cached=cachedArea(q)
  if(cached&&areaStatus!=='busy'){
    const filtered=filterArea(cached)
    const changed=areaKey!==q.id||filtered.length!==areaItems.length||filtered.some((p,i)=>p!==areaItems[i])
    areaKey=q.id;areaStatus=cached.length?'ready':'empty';areaItems=filtered
    if(changed)mapPicker.render()
  }
  areaUI()
}
async function fetchArea({lon,lat,kind,radius}){
  return merchants(await maps.api('nearby',{category:kind,radius,location:encodePoint(project(+lon,+lat))}))
}
function showAreaList(){
  if(amap.visible)return amap.listNearby(areaItems)
  const center=currentCenter()
  const rows=areaItems.map(p=>({p,d:meters(p,center)})).sort((a,b)=>a.d-b.d)
  show('附近的地点',rows.map(({p,d})=>poiRow(p,showKM(d))).join('')+action('retryNearby','刷新周边','link'),'areaList')
}
async function nearby(automatic=false,force=false){
  if(!maps.keyed)return maps.settings()
  const q=areaQuery()
  if(areaKey===q.id&&!force){
    if(areaStatus==='busy')return
    if(areaItems.length)return showAreaList()
    if(cachedArea(q)?.length)return amap.listNearby(cachedArea(q))
  }
  const token=++areaToken
  areaKey=q.id;areaStatus='busy';areaItems=[];areaUI()
  try{
    let items=cachedArea(q)
    if(!items||force){
      if(!areaRequests.has(q.id))areaRequests.set(q.id,fetchArea(q).finally(()=>areaRequests.delete(q.id)))
      items=await areaRequests.get(q.id)
      items=[...new Map(items.map(p=>[p.k,p])).values()]
      if(cacheAreas.size>=40)cacheAreas.delete(cacheAreas.keys().next().value)
      cacheAreas.set(q.id,items)
    }
    if(token!==areaToken||q.id!==areaQuery().id)return
    areaItems=filterArea(items)
    areaStatus=items.length?'ready':'empty'
    if(!automatic)routeOnly=false
    if(!focused&&!routeOnly){
      mapPicker.render()
      if(!automatic&&amap.visible&&areaItems.length)amap.listNearby(areaItems)
      else if(!automatic&&areaItems.length)toast('已加载 '+areaItems.length+' 个周边地点，可点周边按钮查看列表')
    }
  }catch(e){if(token===areaToken){areaStatus='error';maps.warn(e.message)}}
  finally{if(token===areaToken){if(areaStatus==='busy')resetArea();areaUI()}}
}

const roadKey=(a,b,mode)=>[a.x,a.y,b.x,b.y,mode].join('/')
function routeFor(a,b,mode,road){
  if(road?.source==='高德'&&road.key===roadKey(a,b,mode)&&road.pts?.length>1)return road
  return {length:meters(a,b),pts:[[a.x,a.y],[b.x,b.y]],direct:true}
}
const routeOf=v=>routeFor(point(v.from),point(v.p),v.mode,v.road)
const routeSource=r=>r.direct?'待高德算路 · 直线距离':'高德道路路线'
const pendingRoads=new Map()
function fetchRoad(from,to,mode,via=null){
  const waypoint=mode==='car'&&via?encodePoint(via):undefined
  const key=roadKey(from,to,mode),id=maps.version+'/'+key+'/'+(waypoint||'')
  if(pendingRoads.has(id))return pendingRoads.get(id)
  const task=maps.api({car:'driving',walk:'walking',bike:'bicycling'}[mode],{
    origin:encodePoint(from),destination:encodePoint(to),waypoint
  }).then(data=>{
    const options=[]
    for(const r of data.route?.paths||[]){
      const pts=[]
      for(const step of r.steps||[]){
        const numbers=String(step.polyline||'').split(/[;,]/).map(Number)
        for(let i=0;i+1<numbers.length;i+=2){
          const x=numbers[i],y=numbers[i+1]
          if(!(x>0&&x<180&&y>0&&y<85))continue
          const p=fromAmap(x,y)
          pts.push([Math.round(p.x),Math.round(p.y)])
        }
      }
      const seconds=Number(r.cost?.duration||r.duration)||r.steps?.reduce((n,s)=>n+Number(s.cost?.duration||s.duration||0),0)
      if(pts.length>1&&pts.length<=20000&&seconds>0&&+r.distance>0)
        options.push({length:+r.distance,pts,len:Math.max(1,Math.round(seconds/60))})
    }
    if(!options.length)throw Error('高德未返回可用路线，请核对起终点和出行方式')
    return {key,network:true,source:'高德',via,...options[0],alternatives:options.slice(1)}
  }).finally(()=>pendingRoads.delete(id))
  pendingRoads.set(id,task)
  return task
}
function chooseRoute(i){
  const road=routeOf(draft)
  if(!road.alternatives?.[i])return
  captureDraft()
  const options=road.alternatives.slice()
  const {length,len,pts}=road
  draft.road={...road,...options[i],alternatives:options}
  options[i]={length,len,pts}
  draft.len=draft.road.len
  editor()
}
async function roadLookup(via=routeOf(draft).via||null){
  if(!focused||draft.mode==='train')return
  if(!maps.keyed)return toast('请先在地图设置中填写高德 Web 服务 Key')
  const from=point(draft.from),to=point(draft.p),mode=draft.mode
  const btn=$('[data-act=roads]'),current=focused
  if(!btn||btn.disabled)return
  draft.pickingVia=false
  routeChoices()
  btn.disabled=true;btn.textContent='查询中…'
  const submit=panel.querySelector('[type=submit]')
  submit.disabled=true
  try{
    const road=await fetchRoad(from,to,mode,via)
    if(!btn.isConnected||focused!==current||road.key!==roadKey(point(draft.from),point(draft.p),draft.mode))return
    captureDraft()
    draft.road=road
    draft.len=road.len
    editor()
    toast('预计用时 '+duration(road.len)+'，保存后更新计划')
  }catch(e){
    maps.warn(e.message)
    if(btn.isConnected){submit.disabled=false;btn.disabled=false;btn.textContent='重试道路查询';toast('未取得道路，已保留原路线')}
  }
}

