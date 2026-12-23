'use strict'
// Isolated map renderer. Only the parent can initialize the private message port.
window.addEventListener('message',function start(e){
  if(e.source!==parent||!e.ports[0]||e.data?.type!=='start')return
  window.removeEventListener('message',start)
  const port=e.ports[0]
  let view=e.data.view,map,frame,settle,tap,revision=0
  let roads=[]
  function drawRoads(paths,alternatives){
    for(const road of roads)road.setMap(null)
    roads=[]
    for(const path of paths){
      const alt=roads.length<alternatives
      const road=new AMap.Polyline({path,strokeColor:alt?'#ed8524':'#315fe4',strokeWeight:alt?5:4,zIndex:alt?40:50,
        strokeOpacity:.85,lineJoin:'round',lineCap:'round',bubble:true})
      road.setMap(map)
      roads.push(road)
    }
  }
  function position(){
    const c=map.getCenter()
    return {lng:c.getLng(),lat:c.getLat(),zoom:map.getZoom(),revision}
  }
  function track(){
    if(!frame)frame=requestAnimationFrame(()=>{
      frame=0
      port.postMessage({...position(),type:'moving'})
    })
    clearTimeout(settle)
    settle=setTimeout(()=>{
      cancelAnimationFrame(frame);frame=0
      port.postMessage({...position(),type:'idle'})
    },135)
  }
  function click(e,hot){
    clearTimeout(tap)
    const p=e.lnglat
    if(!p)return
    const data={type:'tap',revision,lng:p.getLng(),lat:p.getLat(),name:hot?e.name:'',id:hot?e.id:''}
    if(hot)port.postMessage(data)
    else tap=setTimeout(()=>port.postMessage(data),160)
  }
  const error=()=>port.postMessage('error')
  port.onmessage=event=>{
    if(event.data.type==='roads'){
      try{drawRoads(event.data.paths,event.data.alternatives)}catch{error()}
      return
    }
    cancelAnimationFrame(frame);frame=0
    view=event.data
    revision=view.revision
    clearTimeout(settle);clearTimeout(tap)
    if(map)map.setZoomAndCenter(view.zoom,[+view.lng,+view.lat],true)
  }
  window._AMapSecurityConfig={securityJsCode:e.data.code}
  const script=document.createElement('script')
  script.src='https://webapi.amap.com/maps?v=2.0&key='+encodeURIComponent(e.data.key)
  script.onerror=error
  script.onload=()=>{
    try{
      map=new AMap.Map('map',{viewMode:'2D',zoom:view.zoom,center:[+view.lng,+view.lat],
        resizeEnable:true,dragEnable:true,zoomEnable:true,scrollWheel:true,isHotspot:true,
        zooms:[4,18],rotateEnable:false,pitchEnable:false,keyboardEnable:false})
      map.on('mapmove',track)
      map.on('zoomchange',track)
      map.on('zoomend',track)
      map.on('moveend',track)
      map.on('click',e=>click(e,false))
      document.addEventListener('contextmenu',e=>e.preventDefault())
      map.on('rightclick',e=>{
        clearTimeout(tap)
        port.postMessage({type:'context',revision,lng:e.lnglat.getLng(),lat:e.lnglat.getLat()})
      })
      map.on('hotspotclick',e=>click(e,true))
      map.on('complete',()=>port.postMessage('ready'))
      map.on('error',error)
    }catch{error()}
  }
  document.head.appendChild(script)
})
