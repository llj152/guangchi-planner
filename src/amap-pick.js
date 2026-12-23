'use strict'

// AMap's documented flat map uses 256 * 2^zoom world pixels in GCJ-02.
// Reuse the planner's Mercator projection but keep its persisted points in WGS84.
function fromAmap(lng,lat){
  let lon=lng,y=lat
  for(let i=0;i<4;i++){
    const [gx,gy]=amapCoord(project(lon,y))
    lon+=lng-gx;y+=lat-gy
  }
  return project(lon,y)
}

const mapPicker=(()=>{
  const glass=$('.amap-glass'),pins=$('.amap-pins'),path=$('.amap-glass svg'),cross=$('.amap-cross')
  let view=null,gesture=null,credentials=null,activePicker=null
  const scale=z=>256*2**z/WORLD
  const positions=new WeakMap()
  function projected(p){
    if(!positions.has(p))positions.set(p,project(...amapCoord(p)))
    return positions.get(p)
  }
  function projectPoint(p,w=glass.clientWidth,h=glass.clientHeight){
    const q=projected(p)
    return [w/2+(q.x-view.x)*view.scale,h/2+(q.y-view.y)*view.scale]
  }
  function atOffset(dx,dy){
    const [lng,lat]=coords({x:view.x+dx/view.scale,y:view.y+dy/view.scale})
    if(Math.abs(lng)>180||Math.abs(lat)>85)return null
    return fromAmap(lng,lat)
  }
  function render(){
    if(!view||glass.hidden)return
    const w=glass.clientWidth,h=glass.clientHeight,day=stops()
    const used=new Set(),occupied=[],html=[]
    function roadPoints(pts){
      let points=positions.get(pts)
      if(!points){
        points=pts.map(([x,y])=>project(...amapCoord({x,y})))
        positions.set(pts,points)
      }
      let prev='',line=''
      for(const p of points){
        const x=(w/2+(p.x-view.x)*view.scale).toFixed(2),y=(h/2+(p.y-view.y)*view.scale).toFixed(2)
        const pair=x+','+y
        if(pair!==prev)line+=(line?' ':'')+pair
        prev=pair
      }
      return line
    }
    function pin(p,label,kind){
      if(!p||used.has(p.k))return
      const [x,y]=projectPoint(p,w,h)
      if(x<18||x>w-18||y<46||y>h-43)return
      const planned=kind==='step',important=planned||kind==='fix'
      const title=p.name.length>8?p.name.slice(0,7)+'…':p.name
      const width=important?34:36+title.length*13
      if(!important&&(x+width>w||y<72||occupied.some(([l,t,r])=>y>t-35&&y<t+35&&x-22<r&&x+width>l)))return
      occupied.push([x-18,y,x+width])
      used.add(p.k)
      const inner=planned?'<b>'+label+'</b>':kind==='fix'?I('locate',16):dot(p)+'<span>'+safe(title)+'</span>'
      html.push(action('amapPoint:'+p.k,inner,'amap-pin '+kind,
        'style="left:'+x+'px;top:'+y+'px" data-spot="'+safe(p.k)+'" title="'+safe(p.name)+'" '+aria((planned?'第'+label+'站 ':'')+p.name)))
    }
    const paths=[]
    let alternatives=0
    if(view.leg){
      const {from,to,r}=view.leg
      if(focused&&r.alternatives){
        for(const alt of r.alternatives)paths.push(alt.pts)
        alternatives=paths.length
      }
      if(!r.direct)paths.push(r.pts)
      pin(from,'起','step');pin(to,'终','step')
      if(r.via)pin({...r.via,k:'via',name:'途经点'},'经','step')
    }else if(!pick&&day.length>1){
      day.slice(1).forEach((v,i)=>{
        const a=point(day[i].p),b=point(v.p),r=routeFor(a,b,v.mode,v.road)
        if(!r.direct&&(!hovering||hovering===i+1))paths.push(r.pts)
      })
    }
    if(amap.drawRoads(paths,alternatives))path.replaceChildren()
    else path.innerHTML=paths.map((pts,i)=>'<polyline class="'+(i<alternatives?'alternate':'selected')+'" points="'+roadPoints(pts)+'"/>').join('')
    if(view.leg){pins.innerHTML=html.join('');return}
    day.forEach((v,i)=>pin(point(v.p),i+1,'step'))
    if(routeOnly&&!pick){pins.innerHTML=html.join('');return}
    if(gps)pin(gps,'','fix')
    const candidates=[...ephemeral.values()].reverse().filter(p=>p.k.startsWith('poi')||/^am\d/.test(p.k)||p.k.startsWith('mark'))
    for(const p of [...areaItems,...candidates,...Object.values(state.custom),...Object.values(POI)]){
      if(occupied.length>Math.max(8,w*h/(view.zoom>=16?15000:32000)))break
      if(!p.k.startsWith('gps')&&(pick||category==='grid'||category===p.kind))pin(p,'','local')
    }
    pins.innerHTML=html.join('')
  }
  const base=$('.amap-frame')
  let nativeMode=false,lookup=0
  const menu=document.createElement('button')
  menu.className='primary'
  menu.textContent='搜索此处周边'
  menu.hidden=true
  menu.style.cssText='position:absolute;z-index:20;padding:10px 16px;box-shadow:var(--pop)'
  glass.after(menu)
  function contextAt(pt){
    if(!pt||!view||view.leg||pick||!shade.hidden)return
    const [x,y]=projectPoint(pt)
    menu.hidden=false
    menu.style.left=Math.max(0,Math.min(x,glass.clientWidth-menu.offsetWidth))+'px'
    menu.style.top=Math.max(0,Math.min(y,glass.clientHeight-menu.offsetHeight))+'px'
    menu.onclick=()=>{menu.hidden=true;inspect(pt)}
  }
  document.addEventListener('pointerdown',e=>{if(e.target!==menu)menu.hidden=true},true)
  document.addEventListener('keydown',e=>{if(e.key==='Escape')menu.hidden=true})
  glass.addEventListener('contextmenu',e=>{
    e.preventDefault()
    const r=glass.getBoundingClientRect()
    if(view)contextAt(atOffset(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2))
  })
  function native(on){
    nativeMode=on
    glass.style.pointerEvents=on&&!pick?'none':''
    const iframe=base.querySelector('iframe[src="./src/sdk.html"]')
    if(iframe)iframe.inert=!on||!!pick
  }
  function selectRoad(pt){
    if(!focused||!pt||!view.leg)return
    if(focused.pickingVia)return roadLookup(pt)
    const r=view.leg.r
    if(!r.alternatives?.length)return
    const q=projected(pt)
    function distance(road){
      let a,best=Infinity
      for(const [x,y] of road.pts){
        const b=project(...amapCoord({x,y}))
        if(a){
          const dx=b.x-a.x,dy=b.y-a.y
          const t=Math.min(1,Math.max(0,((q.x-a.x)*dx+(q.y-a.y)*dy)/(dx*dx+dy*dy||1)))
          best=Math.min(best,Math.hypot(q.x-a.x-t*dx,q.y-a.y-t*dy))
        }
        a=b
      }
      return best*view.scale
    }
    const distances=r.alternatives.map(distance),nearest=Math.min(...distances)
    if(nearest<=12&&nearest+.5<distance(r))chooseRoute(distances.indexOf(nearest))
  }
  function receive({type,lng,lat,zoom,name,id}){
    if(!nativeMode||!view||pick||!Number.isFinite(lng)||!Number.isFinite(lat)||Math.abs(lng)>180||Math.abs(lat)>85)return
    if(type==='context')return contextAt(fromAmap(lng,lat))
    menu.hidden=true
    if(type==='tap'){
      if(view.leg)return selectRoad(fromAmap(lng,lat))
      if(view.leg||routeOnly||!shade.hidden)return
      const pt=fromAmap(lng,lat)
      if(typeof name==='string'&&name.trim()){
        lookup++
        const k='amap'+(String(id||'').replace(/[^a-zA-Z0-9]/g,'').slice(0,48)||Date.now())
        if(!point(k))tempPoint({...pt,k,name:name.trim().slice(0,48),kind:/咖啡|奶茶/.test(name)?'cafe':/餐|馆|面|饭|烧烤|火锅/.test(name)?'eats':'fun',area:'高德地图标注'})
        return use(k)
      }
      return
    }
    if(!Number.isFinite(zoom)||zoom<4||zoom>18)return
    const q=project(lng,lat),s=scale(zoom)
    if(type==='moving'){
      const css='translate('+((view.x-q.x)*s)+'px,'+((view.y-q.y)*s)+'px) scale('+s/view.scale+')'
      pins.style.transform=path.style.transform=css
      return
    }
    if(type!=='idle')return
    pins.style.transform=path.style.transform=''
    const z=zoom
    if(Math.abs(view.x-q.x)*s<.5&&Math.abs(view.y-q.y)*s<.5&&Math.abs(view.zoom-z)<1e-7)return
    if(view.leg)amap.moveLeg({lng:lng.toFixed(6),lat:lat.toFixed(6),zoom:z})
    else amap.recenter({...fromAmap(lng,lat),scale:scale(z),exact:true})
  }
  const hits=new Map()
  async function inspect(pt){
    if(!pt||!view||!shade.hidden)return
    const token=++lookup,key=view.key
    const near=p=>meters(pt,p)
    const rows=items=>items.slice().sort((a,b)=>near(a)-near(b)).slice(0,12)
      .map(p=>action('amapPoint:'+p.k,dot(p)+'<span>'+safe(p.name)+'</span><small>'+Math.round(near(p))+' 米</small>','keyrow')).join('')
    const local=rows(areaItems.filter(p=>near(p)<120))
    const valid=()=>token===lookup&&view?.key===key&&!glass.hidden
    if(!maps.keyed){
      if(local)show('点击位置附近',local,'mapHits')
      else toast('识别附近商户需要在地图设置中填写高德 Key')
      return
    }
    show('点击位置附近','<div class="map-hits">'+local+'<p class="faint">正在查找附近商户…</p></div>','mapHits')
    const box=$('.map-hits')
    try{
      const id=[maps.version,Math.round(pt.x/32),Math.round(pt.y/32)].join('/')
      if(!hits.has(id)){
        if(hits.size>=40)hits.delete(hits.keys().next().value)
        hits.set(id,maps.api('nearby',{location:encodePoint(pt),category:'grid',radius:120})
          .catch(e=>{hits.delete(id);throw e}))
      }
      const data=await hits.get(id)
      if(!valid()||!box.isConnected)return
      box.innerHTML=rows(merchants(data))||local||'<p>120 米内没有找到商户，可尝试搜索店名。</p>'
    }catch(e){
      if(valid()&&box.isConnected)box.innerHTML=local+'<p>'+safe(e.message)+'</p>'+action('networkSettings','地图设置','link')
    }
  }
  for(const layer of [base,pins,path])layer.style.willChange='transform'
  let wheelTimer,wheelZoom=0,anchor=null,frame=0,preview=0,remainder=0
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
  function transform(css){
    base.style.transform=pins.style.transform=path.style.transform=css
    cross.style.transform=css+' translate(-50%,-50%)'
  }
  function resetMotion(){
    cancelAnimationFrame(frame);frame=preview=remainder=0
    clearTimeout(wheelTimer);wheelZoom=0;anchor=null
    gesture=null;glass.classList.remove('moving')
    transform('')
  }
  function bind(item){
    if(nativeMode&&(glass.style.pointerEvents==='none')===!!pick)native(true)
    const active=!!item?.leg||item?.id==='area'&&!focused
    glass.hidden=!active
    if(!active){resetMotion();view=null;cross.hidden=true;return}
    const {lng,lat,zoom}=item.params
    const key=[lng,lat,zoom].join('/')
    if(key!==view?.key){resetMotion();cross.hidden=true}
    if(!pick)cross.hidden=true
    view={...project(+lng,+lat),scale:scale(+zoom),zoom:+zoom,key,leg:item.leg}
    render()
  }
  new ResizeObserver(render).observe(glass)
  function move(dx,dy,delta=0){
    if(!view)return
    const pt=atOffset(dx,dy)
    if(!pt)return toast('已超出地图范围')
    const zoom=Math.min(18,Math.max(4,view.zoom+delta))
    if(view.leg)amap.moveLeg({...Object.fromEntries(['lng','lat'].map((k,i)=>[k,amapCoord(pt)[i].toFixed(6)])),zoom})
    else amap.recenter({...pt,scale:scale(zoom),exact:true})
  }
  function choose(p){
    if(!p)return toast('这个位置超出了地图范围')
    if(!pick)beginPick('p','search')
    chooseCoordinate(p.x,p.y,true)
  }
  function use(k){
    if(!point(k)||focused)return
    if(pick)return pick.correcting||pick.source==='manual'?finishManual(point(k)):endPick(k)
    detail(k)
  }
  function selectAt(x,y){
    if(!view)return
    if(view.zoom<12)return move(x-glass.clientWidth/2,y-glass.clientHeight/2,Math.min(4,14-view.zoom))
    const p=atOffset(x-glass.clientWidth/2,y-glass.clientHeight/2)
    Object.assign(cross.style,{left:x+'px',top:y+'px'})
    cross.hidden=false
    choose(p)
  }
  function finishWheel(){
    if(!anchor)return
    const {x,y}=anchor,delta=wheelZoom,f=1-2**(-delta)
    resetMotion()
    if(delta)move(x*f,y*f,delta)
  }
  function animateZoom(){
    frame=0
    if(!anchor)return
    const remaining=wheelZoom-preview
    if(reduceMotion.matches||Math.abs(remaining)<.015)preview=wheelZoom
    else{
      preview+=remaining*.48
      frame=requestAnimationFrame(animateZoom)
    }
    const factor=2**preview
    transform('translate('+anchor.x*(1-factor)+'px,'+anchor.y*(1-factor)+'px) scale('+factor+')')
  }
  glass.addEventListener('wheel',e=>{
    if(!view||gesture||!e.deltaY)return
    e.preventDefault()
    if(!anchor){
      const r=glass.getBoundingClientRect()
      anchor={x:e.clientX-r.left-r.width/2,y:e.clientY-r.top-r.height/2}
    }
    // A touchpad sends many small pixel deltas for a single gesture.
    remainder-=e.deltaMode?Math.sign(e.deltaY):Math.max(-1,Math.min(1,e.deltaY/80))
    const direction=Math.trunc(remainder)
    remainder-=direction
    wheelZoom=Math.min(18-view.zoom,3,Math.max(4-view.zoom,-3,wheelZoom+direction))
    if(direction&&!frame)frame=requestAnimationFrame(animateZoom)
    clearTimeout(wheelTimer)
    wheelTimer=setTimeout(finishWheel,190)
  },{passive:false})
  glass.addEventListener('pointerdown',e=>{
    if(!view||e.button!==0||!e.isPrimary)return
    finishWheel()
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,button:e.target.closest('button')}
    if(!gesture.button)glass.setPointerCapture(e.pointerId)
  })
  glass.addEventListener('pointermove',e=>{
    if(gesture?.id!==e.pointerId)return
    const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y
    if(gesture.moved||Math.hypot(dx,dy)>5){
      gesture.moved=true
      if(!glass.hasPointerCapture(e.pointerId))glass.setPointerCapture(e.pointerId)
      glass.classList.add('moving')
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(()=>transform('translate('+dx+'px,'+dy+'px)'))
    }
  })
  glass.addEventListener('lostpointercapture',e=>{if(gesture?.id===e.pointerId)resetMotion()})
  glass.addEventListener('pointercancel',resetMotion)
  glass.addEventListener('pointerup',e=>{
    if(!view||gesture?.id!==e.pointerId)return
    const {x,y,button,moved}=gesture
    const bounds=glass.getBoundingClientRect()
    resetMotion()
    if(moved||Math.hypot(x-e.clientX,y-e.clientY)>5)return move(x-e.clientX,y-e.clientY)
    if(button)return
    const px=e.clientX-bounds.left,py=e.clientY-bounds.top
    if(view.leg)return selectRoad(atOffset(px-bounds.width/2,py-bounds.height/2))
    if(pick)return selectAt(px,py)
  })

  // The official optional component returns the selected POI via postMessage.
  function configure(){
    show('高德商户选址',form('<p class="faint">需要高德 Web 端的 Key 和安全密钥。选中店铺后，可自动带回店名和地址。只想标记位置时，请点「新增点位」后在地图上选点。</p>'+
      input('Web 端 Key','amKey','','password','autocomplete="off" required maxlength="128"')+
      input('安全密钥（jscode）','amCode','','password','autocomplete="off" required maxlength="128"')+
      '<p class="faint">通过本机服务使用时，选址凭据将由 Windows 加密保存。凭据会随选址组件网址发送给高德。</p>'+
      footer('启用商户选址')),'amapConfig')
  }
  async function save(f){
    const key=f.amKey.trim(),jscode=f.amCode.trim()
    if(![key,jscode].every(v=>/^[a-zA-Z0-9_-]{6,128}$/.test(v)))return fail('请检查 Key 和安全密钥。')
    try{await credentialFile({picker:{key,jscode}})}catch(e){return fail(e.message)}
    credentials={key,jscode}
    closePanel()
    amap.merchants()
  }
  function url(params){
    return 'https://m.amap.com/picker/?'+new URLSearchParams({...params,...credentials})
  }
  function handshake(iframe){
    activePicker=iframe
    iframe.contentWindow.postMessage('hello','https://m.amap.com')
  }
  window.addEventListener('message',e=>{
    if(!activePicker?.isConnected||e.origin!=='https://m.amap.com'||e.source!==activePicker.contentWindow||!shade.hidden)return
    const data=e.data
    if(!data||typeof data.location!=='string'||!/^\d{1,3}(?:\.\d+)?,\d{1,2}(?:\.\d+)?$/.test(data.location))return
    const [lng,lat]=data.location.split(',').map(Number)
    if(lng<72||lng>138||lat<0.8||lat>56)return
    const pos=fromAmap(lng,lat)
    const name=typeof data.name==='string'?data.name.trim().slice(0,48):''
    const area=typeof data.address==='string'?data.address.slice(0,100):''
    if(pick?.correcting||pick?.source==='manual')return finishManual(pos)
    if(!name)return choose(pos)
    const existing=allOptions().find(p=>p.name===name&&meters(p,pos)<25)
    const k=existing?.k||tempPoint({...pos,k:'am'+Date.now(),name,area:area||'高德选址',kind:'sight'})
    use(k)
  })
  return {native,receive,get moving(){return !!anchor||!!gesture?.moved},get zoom(){return view?.zoom||14},render,bind,move,configure,save,url,handshake,use,restore(value){credentials=value},
    async reset(){
      try{await credentialFile({picker:null})}catch(e){return toast(e.message)}
      credentials=null;activePicker=null;amap.toArea()
    },
    center:()=>{if(view)selectAt(glass.clientWidth/2,glass.clientHeight/2)},get enabled(){return !!credentials}}
})()

