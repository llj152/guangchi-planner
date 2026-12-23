'use strict'
const root=document.getElementById('gc-ui')
const $=s=>root.querySelector(s), $$=s=>Array.from(root.querySelectorAll(s))
const atlas=$('.atlas'),panel=$('.sheet'),shade=$('.veil'),desk=$('.desk'),query=$('.query input')
const fmt=n=>String(n).padStart(2,'0')
const iso=d=>[d.getFullYear(),fmt(d.getMonth()+1),fmt(d.getDate())].join('-')
const now=new Date(), today=iso(now)
const shift=(d,n)=>{const t=new Date(d+'T12:00:00');t.setDate(t.getDate()+n);return iso(t)}
const weekday=d=>'周'+'日一二三四五六'[new Date(d+'T12:00:00').getDay()]
const dayName=d=>d===today?'今天':d===shift(today,1)?'明天':weekday(d)
const short=d=>+d.slice(5,7)+'月'+(+d.slice(-2))+'日'
const hm=m=>(m>=1440?'次日 ':'')+fmt(Math.floor(m/60)%24)+':'+fmt(m%60)
const timeval=s=>s?+s.slice(0,2)*60+(+s.slice(3,5)):0
const duration=m=>m<60?m+' 分钟':Math.floor(m/60)+' 小时'+(m%60?' '+m%60+' 分':'')
const money=n=>'¥'+Number(n.toFixed(2)).toLocaleString('zh-CN',{maximumFractionDigits:2})
const safe=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const kinds={grid:'全部',eats:'美食',cafe:'咖啡',fun:'玩乐',sight:'景点'}
const methods={walk:'步行',bike:'骑行',car:'打车',train:'地铁'}
const regions=[
  ['museum','上海博物馆','sight',-2948,2361,'人民广场馆',120,['常设展参观',0],['双人讲解体验',98]],
  ['shen','沈大成','eats',-2417,730,'南京东路店',60,['招牌点心双人餐',68],['鲜肉小馄饨单人餐',26]],
  ['yu','豫园','sight',216,2629,'黄浦区 · 安仁街',120,['园林双人门票',60],['园林单人门票',30]],
  ['bund','外滩','sight',-145,144,'中山东一路',90,['滨江漫步',0],['日落跟拍 30 分钟',128]],
  ['pearl','东方明珠','sight',1644,-425,'陆家嘴',90,['观光单人票',169],['旋转餐厅双人餐',498]],
  ['wheel','大悦城摩天轮','fun',-3593,-1219,'静安大悦城',45,['摩天轮双人票',99],['摩天轮单人票',55]],
  ['bun','小杨生煎','eats',-1417,-43,'南京东路商圈',40,['生煎牛肉汤套餐',28],['虾仁生煎双人餐',58]],
  ['manner','Manner 咖啡','cafe',-1842,1365,'福州路商圈',40,['燕麦拿铁双杯券',36],['冰美式单杯券',15]],
  ['art','外滩美术馆','fun',-708,-478,'外滩源',75,['当季特展双人票',98],['当季特展单人票',55]],
  ['crab','蟹家大院','eats',-263,1114,'外滩店',75,['蟹粉拌面双人餐',168],['蟹黄捞饭单人餐',88]],
  ['boat','浦江游船','fun',1298,2267,'十六铺码头',60,['夜游黄浦江双人票',198],['日间游船单人票',79]],
  ['coffee','太平洋咖啡','cafe',-2244,3142,'淮海中路商圈',45,['双人下午茶',58],['香草拿铁单杯券',22]],
  ['cinema','UME 影城','fun',-3099,4128,'新天地店',125,['双人观影套餐',88],['单人电影票',39]],
  ['park','人民公园','sight',-3358,1521,'人民广场',45,['公园散步',0],['街拍体验',99]],
  ['hotpot','海底捞火锅','eats',-3612,-901,'黄河路商圈',90,['招牌双人套餐',168],['四人欢聚套餐',298]],
  ['star','星巴克','cafe',150,-1341,'北外滩',40,['咖啡甜点单人餐',42],['双人咖啡券',55]],
  ['wax','杜莎夫人蜡像馆','fun',-3322,969,'新世界城',90,['双人门票',258],['单人门票',138]],
  ['bbq','月圆火锅','eats',-1960,2538,'大世界商圈',90,['牛肉锅双人套餐',138],['午市单人餐',48]],
  ['tower','上海中心大厦','sight',2691,1163,'陆家嘴',90,['上海之巅观光票',158],['双人观景套票',299]],
  ['aquarium','海洋水族馆','fun',1951,-362,'陆家嘴',90,['单人参观票',149],['亲子套票',239]],
  ['jazz','林肯爵士乐','fun',-821,193,'南京东路',90,['爵士乐现场单人票',198],['双人演出套票',368]],
  ['xiaolong','南翔馒头店','eats',53,2715,'豫园商城',50,['蟹粉小笼双人餐',98],['鲜肉小笼套餐',32]],
  ['theatre','上海大剧院','fun',-3636,2069,'人民广场',120,['双人演出票',260],['单人演出票',138]],
  ['latte','滨江咖啡','cafe',1650,803,'陆家嘴',45,['江景下午茶双人餐',88],['单杯咖啡券',25]],
  ['puart','浦东美术馆','sight',961,147,'陆家嘴',90,['双人展览票',169],['单人展览票',88]],
  ['bridge','外白渡桥','sight',-198,-944,'苏州河口',30,['漫步拍照',0],['建筑讲解',48]],
  ['square','人民广场','sight',-3126,2073,'黄浦区',30,['城市漫步',0]],
  ['book','上海书城','fun',-1837,1242,'福州路',60,['独立阅读',0],['新书分享会',39]],
  ['tea','初未茶社','cafe',-3781,2255,'人民广场',60,['双人品茶套餐',118],['单人茶点',58]],
  ['noodle','松鹤面馆','eats',-3230,3522,'新天地商圈',45,['本帮面双人餐',58],['浇头单人拌面',32]],
  ['newtown','新天地','sight',-3068,4177,'淮海中路商圈',60,['石库门漫步',0],['建筑导览',88]],
  ['bundtea','江畔咖啡','cafe',1777,3436,'十六铺商圈',45,['双人手冲体验',72],['拿铁单杯券',22]],
  ['south','十六铺码头','sight',1647,2734,'中山东二路',30,['码头观景',0]],
  ['north','福和面馆','eats',-718,-1647,'虹口区',35,['招牌汤面单人餐',26],['双人面食套餐',52]],
  ['rice','陶陶居','eats',-3264,917,'新世界城店',70,['双人早茶',128],['点心拼盘',58]],
  ['hotel','国际饭店','sight',-3651,1226,'南京西路',30,['建筑打卡',0]],
  ['lounge','瑞幸咖啡','cafe',-2494,-58,'南京东路商圈',30,['拿铁双杯券',26],['美式咖啡',12]],
  ['movies','星美国际影城','fun',1553,381,'陆家嘴',120,['双人电影票',76],['单人电影票',39]],
  ['temple','城隍庙','sight',256,2857,'方浜中路',45,['双人参观票',20],['个人参观票',10]],
  ['coast','Costa 咖啡','cafe',2490,-117,'陆家嘴',40,['咖啡加可颂套餐',35],['双杯咖啡券',48]],
  ['ramen','味千拉面','eats',1835,-139,'陆家嘴',45,['招牌拉面双人餐',78],['豚骨拉面午餐',33]],
  ['insect','昆虫馆','fun',1226,-306,'陆家嘴',60,['单人参观票',49],['双人游览套票',89]],
  ['mall','正大广场','fun',1477,509,'陆家嘴',60,['室内电玩体验',69],['双人密室体验',168]],
  ['garden','柳园公园','sight',3050,626,'陆家嘴',45,['园内散步',0]],
  ['costa','咖啡工坊','cafe',3036,-259,'陆家嘴',60,['双人手冲咖啡课',128],['咖啡品鉴',48]],
  ['dine','江景西餐厅','eats',1032,750,'滨江大道',90,['双人西式晚餐',268],['牛排套餐',138]],
  ['finance','环球金融中心','sight',3024,961,'陆家嘴',65,['建筑摄影体验',78]],
  ['riverside','江边咖啡','cafe',1195,899,'陆家嘴',45,['拿铁双杯券',49]],
  ['sky','上海之巅','fun',2693,1178,'上海中心',70,['云端观景单人票',158]]
]
const POI=Object.fromEntries(regions.map(([k,name,kind,x,y,area,dur,...offers])=>[k,{k,name,kind,x,y,area,dur,offers}]))
const ephemeral=new Map()
const point=k=>POI[k]||state.custom[k]||ephemeral.get(k)
function packageExamples(p){
  if(p.offers.length||!/^am(ap|\d)/.test(p.k))return p.offers
  return {
    eats:[['单人招牌餐',38],['双人分享餐',88]],
    cafe:[['单人咖啡甜点',29],['双人下午茶',58]],
    fun:[['单人体验',49],['双人畅玩',89]],
    sight:[['单人讲解体验',30],['双人游览体验',60]]
  }[p.kind]||[]
}
function offersFor(k){
  return [...packageExamples(point(k)),...(state.deals?.[k]||[])]
}
const sample=(p,at,end,mode='walk',len=0,fee=0,note='',offer=0)=>{
  const [item,amount]=POI[p].offers[offer]
  return {p,at,end,item,amount,deal:amount>0,mode,len,fee,note}
}
const initial=()=>({
  version:3,day:today,name:'上海漫游计划',fav:['wheel','manner'],custom:{},budgets:{[today]:300},
  days:{
    [today]:[{...sample('museum',570,690,'walk',0,0,'常设展，带好身份证'),item:''},sample('shen',705,765,'walk',15),sample('yu',780,930,'car',15,18),{...sample('bund',960,1050,'walk',25,0,'沿江散步，看日落'),item:''}],
    [shift(today,1)]:[sample('aquarium',600,710),sample('pearl',725,840,'walk',15,0,'',1),sample('latte',855,900,'walk',15),sample('tower',920,1020,'walk',20)]
  }
})
const STORE='gc-plans-1'
function readPlans(){
  try{
    const saved=JSON.parse(localStorage.getItem(STORE))
    if(saved?.items?.[saved.active]?.days)return saved
    const prev=JSON.parse(localStorage.getItem('gc-plan-v3'))
    if(prev?.version===3&&prev.days&&prev.custom&&prev.budgets&&Array.isArray(prev.fav))return {active:0,items:[prev]}
  }catch{}
  return {active:0,items:[initial()]}
}
const books=readPlans()
let diskRevision,writing=false,queued=null
const pendingKey=STORE+'-pending'
async function fileRequest(body){
  const res=await fetch('/plans',{method:'POST',headers:{'Content-Type':'application/json'},
    body,cache:'no-store',signal:AbortSignal.timeout(8000),
    keepalive:body.length<15000})
  if(!res.ok)throw Error(res.status===409?'其他页面已修改文件，请刷新后核对计划':'本地文件读写失败，已保留浏览器副本')
  return res.json()
}
async function flushPlans(){
  if(writing||diskRevision===undefined||!queued)return
  writing=true
  try{
    while(queued){
      const snapshot=queued
      const result=await fileRequest(JSON.stringify({revision:diskRevision,...snapshot}))
      diskRevision=result.revision
      if(queued===snapshot)queued=null
      try{
        if(queued)localStorage.setItem(pendingKey,JSON.stringify({revision:diskRevision,...queued}))
        else localStorage.removeItem(pendingKey)
      }catch{}
    }
  }catch(e){toast(e.message)}
  finally{writing=false}
}
async function restorePlans(){
  if(location.protocol==='file:')return
  try{
    const saved=await fileRequest('{}')
    diskRevision=saved.revision
    let pending,existing
    try{
      pending=JSON.parse(localStorage.getItem(pendingKey))
      existing=localStorage.getItem(STORE)||localStorage.getItem('gc-plan-v3')
    }catch{}
    const resume=pending&&pending.revision===diskRevision
    const source=resume?pending:saved
    if(source.books){
      Object.assign(books,source.books)
      state=books.items[books.active]
      maps.restorePrefs(source.prefs)
      try{localStorage.setItem(STORE,JSON.stringify(books))}catch{}
    }
    if(resume||(!saved.books&&existing))persist()
  }catch{toast('无法读取本地文件，暂用浏览器副本，请检查本机服务')}
}
for(const book of books.items)for(const stop of Object.values(book.days).flat()){
  if(stop.road&&stop.road.source!=='高德'){
    delete stop.road
    if(stop.dep==null)stop.reestimate=true
  }
}
let state=books.items[books.active],category='grid',routeOnly=false,zoom=1,offset=[0,0],pick=null,dialog='',focusBefore
const stops=()=>state.days[state.day]||[]
const tripCost=a=>a.reduce((s,p,i)=>s+p.amount+(i?p.fee:0),0)
function persist(){
  const used=new Set([...state.fav,...Object.keys(state.deals||{}),...Object.values(state.days).flat().map(v=>v.p)])
  for(const k of used){
    if(!POI[k]&&ephemeral.has(k))state.custom[k]=ephemeral.get(k)
  }
  for(const [key,p] of Object.entries(state.custom)){
    if(!used.has(key)&&p.temporary)delete state.custom[key]
  }
  const json=JSON.stringify(books)
  if(diskRevision!==undefined){
    queued={books:JSON.parse(json),prefs:maps.preferences}
    try{localStorage.setItem(pendingKey,JSON.stringify({revision:diskRevision,...queued}))}catch{}
    flushPlans()
  }
  try{
    localStorage.setItem(STORE,json)
    return true
  }catch{
    if(diskRevision===undefined)setTimeout(()=>toast('浏览器存储不可用，刷新前请复制行程备份'),120)
    return false
  }
}
function switchPlan(i,home=null){
  books.active=i
  state=books.items[i]
  changeView(home||null)
  category='grid';routeOnly=false
  closePanel();render();persist()
}
function createPlan(title,home){
  const current={version:3,name:title,day:today,fav:[],custom:{},budgets:{},days:{}}
  books.items.push(current)
  switchPlan(books.items.length-1,home)
}
function plansDialog(){
  const list=books.items.map((o,i)=>action('book:'+i,I('plans')+safe(o.name)+'<span class="push faint">'+(i===books.active?'当前':Object.keys(o.days).filter(d=>o.days[d].length).length+' 天')+'</span>','keyrow')).join('')
  show('我的计划',form('<div>'+list+'</div><hr>'+input('新计划名称','title','','text','placeholder="例如周末逛吃" required maxlength="18"')+footer('新建空白计划')),'plans')
}
const dim=()=>+state.day.slice(-2)
const nameOf=o=>point(o.p).name
const departure=(v,prev)=>v.dep??prev.end
const arrive=(v,prev)=>departure(v,prev)+v.len
function conflicts(a,i){
  const v=a[i],p=a[i-1]
  if(!p)return ''
  if(departure(v,p)<p.end)return '出发时间早于上一站结束'
  if(arrive(v,p)>v.at)return '预计晚到 '+(arrive(v,p)-v.at)+' 分钟'
  return ''
}
const showKM=n=>n<950?Math.max(10,Math.round(n/10)*10)+' m':(n/1000).toFixed(1)+' km'
const tint=k=>k==='grid'?'var(--main)':'var(--'+k+')'
const picture=p=>`<span class="picture" style="--tone:${tint(p.kind)}">${postcards(p.k)||I(p.kind,25)}</span>`
const dot=p=>`<span class="dot" style="--tone:${tint(p.kind)}">${I(p.kind,15)}</span>`
const action=(key,label,cls='',extra='')=>`<button type="button" data-act="${key}" class="${cls}" ${extra}>${label}</button>`
const aria=(text)=>'aria-label="'+safe(text)+'"'
let toastTimer
function toast(text){
  clearTimeout(toastTimer)
  const el=$('.toast')
  el.textContent=text;el.hidden=false
  if(el.getBoundingClientRect().top>innerHeight)el.style.top='220px'
  toastTimer=setTimeout(()=>{el.hidden=true;el.style.top=''},2600)
}
