'use strict'
let drag=null,hovering=null
function estimate(a,b,method){
  const raw=routeFor(a,b,method),m=raw.length
  const mode=method||(m<1700?'walk':'car')
  const r=routeFor(a,b,mode)
  const distance=r.direct?r.length*1.28:r.length
  const minutes={walk:distance/70,bike:distance/190+3,car:distance/310+7,train:distance/540+12}[mode]
  return {mode,len:r.len||Math.max(5,Math.ceil(minutes/5)*5),
    fee:mode==='car'?Math.max(16,Math.round(11+.0035*distance)):mode==='train'?4:mode==='bike'?2:0}
}
let projection
function projectionBounds(w,h){
  if(camera&&!focused)return [camera.x,camera.y,camera.scale||Math.min(.26,w/2300)]
  const base=Math.min(Math.max(w/6600,h/7000),w/5440,h/5350)
  const a=stops()
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  function extend([x,y]){
    left=Math.min(x,left);top=Math.min(y,top);right=Math.max(x,right);bottom=Math.max(y,bottom)
  }
  if(focused)routeOf(focused).pts.forEach(extend)
  else{
    a.forEach((v,i)=>{
      const p=point(v.p)
      extend([p.x,p.y])
      if(i)routeFor(point(a[i-1].p),p,v.mode,v.road).pts.forEach(extend)
    })
    if(!a.length&&gps)return [gps.x,gps.y,base*1.8]
    if(!a.length||(a.length>1&&(right-left>=2350||bottom-top>=2900)&&a.every(v=>inShanghai(point(v.p))))){
      extend([-3050,-650]);extend([1560,2730])
    }
  }
  const size=focused ? .67 : (right-left<3150?base*2.35:base)
  const k=Math.min(size,(w-126)/Math.max(1,right-left),Math.max(60,h-(focused?152:168))/Math.max(1,bottom-top))
  return [(left+right)/2,(top+bottom)/2,k]
}
function updateProjection(){
  const w=$('.amap-stage').clientWidth||atlas.clientWidth,h=($('.amap-stage').clientHeight+$('.amap-near').offsetHeight)||atlas.clientHeight
  if(!w||!h)return
  const compact=w<470||h<510
  const [centerX,centerY,k]=projectionBounds(w,h)
  const scale=Math.max(.00002,Math.min(1.8,k*zoom))
  const cx=centerX+offset[0],cy=centerY+offset[1]
  const x=Math.min(WEST*scale,Math.max(w-(WORLD-WEST)*scale,w*.5-cx*scale))
  const y=Math.min(NORTH*scale,Math.max(h-(WORLD-NORTH)*scale,h*.5-cy*scale))
  const xy=([u,v])=>[Math.round(x+u*scale),Math.round(y+v*scale)]
  projection={w,h,x,y,scale,xy,compact,k}
}
function routeEditor(on){
  if(focused)focused.pickingVia=false
  if(on){
    if(!focused){
      priorView={camera,zoom,offset}
      $('.work').append(shade)
    }
    stopLocating()
    hovering=null;focused=draft
    changeView()
    root.classList.add('editing-road')
    $('.top').inert=true
    shade.setAttribute('aria-label','路程详情')
    panel.setAttribute('aria-modal','false')
    root.style.minHeight=''
    drawMap()
    if(root.clientWidth<=690)root.scrollIntoView({block:'start'})
  }else if(focused){
    focused=null;hovering=null
    root.classList.remove('editing-road')
    $('.top').inert=!!pick
    root.append(shade)
    panel.setAttribute('aria-modal','true')
    ;({camera,zoom,offset}=priorView)
    priorView=null
    amap.context()
    drawMap()
  }
}
for(const [event,enter] of [['pointerover',true],['pointerout',false],['focusin',true],['focusout',false]]){
  $('.lineup').addEventListener(event,e=>{
    const row=e.target.closest('.transfer')
    if(!row||focused||row.contains(e.relatedTarget)||restoringFocus)return
    hovering=enter?Number(row.dataset.act.split(':')[1]):null
    mapPicker.render()
  })
}
function drawMap(){
  updateProjection()
  if(!projection)return
  $('#city-name').textContent=locationName(currentCenter())
  $('.tabs').hidden=!!pick||!!focused
  if(!amap.visible)amap.open()
  else amap.sync()
  maps.sync()
}
function filters(){
  $('.tabs').innerHTML=Object.entries(kinds).map(([k,t])=>action('cat:'+k,'<span style="color:'+(category===k&&!routeOnly?'inherit':tint(k))+'">'+I(k,16)+'</span>'+t,'filter','aria-pressed="'+(category===k&&!routeOnly)+'"')).join('')
}
function fit(){
  changeView()
  drawMap()
}
function revealStop(k){
  const p=point(k),{xy,w,h,scale}=projection
  const [X,Y]=xy([p.x,p.y])
  if(X<65||X>w-65||Y<92||Y>h-75){
    offset[0]+=(X-w/2)/scale;offset[1]+=(Y-h/2)/scale
    drawMap()
  }
}

