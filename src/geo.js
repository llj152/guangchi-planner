'use strict'
// One coordinate space for the bundled Shanghai vectors, GPS fixes, and online map tiles.
const WORLD=2**26, WEST=13721*4096, NORTH=6694*4096
const rad=Math.PI/180
function project(lon,lat){
  return {x:(lon+180)/360*WORLD-WEST,y:(1-Math.asinh(Math.tan(Math.max(-85,Math.min(85,lat))*rad))/Math.PI)*WORLD/2-NORTH}
}
function coords({x,y}){
  return [(x+WEST)/WORLD*360-180,Math.atan(Math.sinh(Math.PI*(1-2*(y+NORTH)/WORLD)))/rad]
}
function meters(a,b){
  const [lon1,lat1]=coords(a),[lon2,lat2]=coords(b)
  const t=Math.sin((lat2-lat1)*rad/2)**2+Math.cos(lat1*rad)*Math.cos(lat2*rad)*Math.sin((lon2-lon1)*rad/2)**2
  return 12742000*Math.asin(Math.min(1,Math.sqrt(t)))
}
const inShanghai=p=>p.x>=-6410&&p.x<5340&&p.y>=-3760&&p.y<6500
const cities=[
  ['上海',121.483,31.234],['北京',116.397,39.908],['广州',113.264,23.129],['深圳',114.057,22.543],
  ['杭州',120.157,30.255],['成都',104.065,30.658],['南京',118.784,32.043],['武汉',114.305,30.594],
  ['重庆',106.571,29.558],['西安',108.943,34.26],['长沙',112.972,28.193],['厦门',118.083,24.479]
].map(([name,lon,lat])=>({name,...project(lon,lat)}))
let camera=null,gps=null,watchID=null,fixEpoch=0,fixTimer,focused=null,priorView=null
const info=$('.geo-info')
function changeView(p=null){
  amap.context()
  if(watchID!==null)stopLocating()
  camera=p;offset=[0,0];zoom=1
  info.hidden=true
}
function currentCenter(){
  if(!projection)return cities[0]
  const {w,h,x,y,scale}=projection
  return {x:(w/2-x)/scale,y:(h/2-y)/scale}
}
function locationName(p){
  if(inShanghai(p))return '上海'
  return cities.find(c=>meters(c,p)<30000)?.name||'地图'
}
function centerAt(p){
  changeView(p);category='grid';routeOnly=false;filters();drawMap()
}
function cityDialog(){
  show('选择位置','<div class="stack">'+action('locate',I('locate')+'使用设备定位','primary')+
    '<div class="citygrid">'+cities.map((c,i)=>action('citygo:'+i,c.name,'minor')).join('')+'</div>'+
    action('manual',I('pin')+'在地图上手动定位','minor')+
    '<p class="faint">地图和地点查询需要联网，搜索栏可查找更多城市和地点。</p></div>','city')
}
function geoMessage(title,desc,actions=''){
  info.innerHTML='<div class="between"><strong>'+safe(title)+'</strong>'+action('geoClose',I('x',16),'',aria('关闭定位提示'))+'</div>'+
    (desc?'<div class="faint">'+safe(desc)+'</div>':'')+(actions?'<div class="geo-actions">'+actions+'</div>':'')
  info.hidden=false
}
function stopLocating(){
  fixEpoch++
  clearTimeout(fixTimer)
  if(watchID!==null){navigator.geolocation.clearWatch(watchID);watchID=null}
  atlas.classList.remove('locating')
  $$('[data-act="locate"],[data-act="amapLocate"],[data-act="pickLocate"]').forEach(b=>b.disabled=false)
}
function failLocation(code){
  stopLocating()
  const reason={
    0:'浏览器没有开启定位功能，请使用本机服务链接打开。',
    1:'请在地址栏的网站权限和系统设置中允许定位，或手动选择位置。',
    2:'系统无法提供位置，请检查设备定位服务或手动选点。',
    3:'暂时没有收到定位结果，请重试或手动选点。'
  }
  geoMessage('暂时无法定位',reason[code]||reason[2],action('locate','重试','link')+action('manual','手动选点','link')+(pick?'':action('city','选择城市','link')))
}
function describeFix(){
  if(!gps)return
  const d=gps.accuracy,precision=d?'精度约 '+(d<1000?Math.round(d)+' 米':(d/1000).toFixed(1)+' 公里'):'地图手动选点'
  const add=pick?action('usegps','选用此位置','link'):action('startgps','从这里出发','link')
  const view=pick?'':amap.visible?action('place:'+gps.k,'加入计划','link'):action('amapPlace:'+gps.k,'高德查看','link',aria('把定位坐标发给高德查看'))
  geoMessage('我的位置',precision+(d>150?'，建议手动校准':'')+' · '+gps.time,add+action('manual','校准位置','link')+view)
}
function recordFix(p,accuracy){
  if(pick){
    pick.correcting=false
    $('.pickbar strong').textContent=pick.name
  }
  const key='gps'+Date.now()
  gps={...p,k:key,accuracy,name:'我的位置',time:new Date().toTimeString().slice(0,5),area:accuracy?'定位快照':'手动定位',dur:0,kind:'sight',offers:[],temporary:true}
  ephemeral.set(key,gps)
  centerAt(amap.visible?{...gps,exact:true}:gps)
  describeFix()
}
function locate(){
  if(!shade.hidden)closePanel()
  if(!navigator.geolocation||!window.isSecureContext)return failLocation(0)
  stopLocating()
  hideSearch()
  const epoch=fixEpoch
  let best=null,waitingForRefinement=false
  atlas.classList.add('locating')
  $$('[data-act="locate"],[data-act="amapLocate"],[data-act="pickLocate"]').forEach(b=>b.disabled=true)
  geoMessage('正在定位','请在浏览器中允许位置访问。将使用高德地图显示位置。',action('manual','手动选点','link'))
  const finish=code=>{
    if(epoch!==fixEpoch)return
    if(!best||code===1)return failLocation(code)
    stopLocating()
    recordFix(project(best.longitude,best.latitude),best.accuracy)
  }
  fixTimer=setTimeout(()=>finish(3),15000)
  try{
    const id=navigator.geolocation.watchPosition(pos=>{
      if(epoch!==fixEpoch)return
      const c=pos.coords
      if(![c.longitude,c.latitude,c.accuracy].every(Number.isFinite)||c.accuracy<0||Math.abs(c.latitude)>85||Math.abs(c.longitude)>180)return finish(2)
      if(!best||best.accuracy>c.accuracy)best=c
      if(best.accuracy<=65)return finish()
      // Frequent coarse fixes must not keep postponing the deadline.
      if(waitingForRefinement)return
      waitingForRefinement=true
      clearTimeout(fixTimer)
      fixTimer=setTimeout(()=>finish(),2200)
    },err=>finish(err.code),{enableHighAccuracy:true,maximumAge:0,timeout:12000})
    if(epoch===fixEpoch)watchID=id
    else navigator.geolocation.clearWatch(id)
  }catch{finish(2)}
}
function startFromGPS(){
  if(!gps)return
  const same=stops().find(v=>v.p===gps.k)
  if(same)return editLocation(stops().indexOf(same))
  if(stops().length){
    const far=meters(point(stops()[0].p),gps)>50000
    show('从我的位置出发','<div class="stack"><p>当天已有 '+stops().length+' 站安排。可以新建计划，也可以把这次定位插在第一站前。</p>'+
      (far?'<div class="warn">当前位置离第一站较远，建议另建计划。</div>':'')+
      action('gpsNew','新建计划并设为起点','primary')+action('gpsBefore','加入当前计划','minor')+'</div>','startgps')
  }else setOrigin()
}
function setOrigin(newPlan=false){
  const first=newPlan?null:stops()[0]
  const duration=first?estimate(gps,point(first.p)).len:0
  if(first&&first.at<duration){toast('当天没有足够出发时间，请新建计划');return}
  const now=new Date()
  const day=newPlan?today:state.day
  const at=first?first.at-duration:day===today?now.getHours()*60+now.getMinutes():540
  draft={...makeStop(gps.k,at,at,'出发'),type:'place',day,i:-1,tab:false,newPlan}
  editor()
}
function nearestChoice(exclude){
  const center=currentCenter()
  const data=allOptions().filter(p=>p.k!==exclude&&meters(p,center)<20000)
  return data.sort((a,b)=>meters(a,center)-meters(b,center))[0]?.k
}
function tempPoint(p){
  ephemeral.set(p.k,{...p,dur:60,offers:[],temporary:true})
  return p.k
}
function centerChoice(){
  return tempPoint({k:'center'+Date.now(),...currentCenter(),name:'地图中心',kind:'sight',area:'地图选点'})
}



