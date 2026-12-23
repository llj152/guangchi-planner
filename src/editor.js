'use strict'
let draft
const cap=n=>Math.max(0,Math.min(1439,n))
const makeStop=(p,at,end,item='')=>({p,at,end,item,note:'',amount:0,deal:false,mode:'walk',fee:0,len:0})
const allOptions=()=>[...new Map([...Object.values(POI),...Object.values(state.custom),...ephemeral.values()].map(p=>[p.k,p])).values()].filter(p=>!p.k.startsWith('gps')||p.k===gps?.k||p.k===draft?.from||p.k===draft?.p||state.custom[p.k])
const sel=(key,selected,opts,label)=>'<select required name="'+key+'" '+(label?aria(label):'')+'>'+opts.map(([v,t])=>'<option value="'+safe(v)+'" '+(String(v)===String(selected)?'selected':'')+'>'+safe(t)+'</option>').join('')+'</select>'
function choose(title,key,current){
  let opts=allOptions().map(p=>[p.k,p.k.startsWith('gps')?p.name+' · '+p.time:p.name])
  if(gps)opts.sort(([a],[b])=>Number(b===gps.k)-Number(a===gps.k))
  return `<div><div class="faint" style="margin-bottom:5px">${title}</div><div class="fieldpick">${sel(key,current,opts,title)}${action('mark:'+key,I('pin',15)+'地图选点','link',aria(title+'，定位、搜索或地图选点'))}</div></div>`
}
const clockInput=(label,key,t)=>input(label,key,hm(cap(t)),'time','required')
const notes=(label,key,v)=>`<label>${label}<textarea name="${key}" rows="2" placeholder="例如预约号、集合地点、饮食偏好" maxlength="100">${safe(v)}</textarea></label>`
const fields=()=>Object.fromEntries(new FormData($('.sheet form')))
const getValue=k=>$('.sheet [name="'+k+'"]')
const numTime=k=>timeval(getValue(k).value)
function defaultChoice(){
  if(!camera&&!gps&&inShanghai(currentCenter()))return stops().length?'coffee':'museum'
  return nearestChoice()||centerChoice()
}
function addLocation(k='museum',deal=null,day=state.day,tab=false){
  const p=point(k),a=state.days[day]||[],last=a.at(-1)
  const t=last?cap(last.end+estimate(point(last.p),p).len):600
  const [item,price]=deal===null?['',0]:offersFor(k)[deal]
  draft={...makeStop(k,t,cap(t+p.dur),deal!==null&&!p.offers.length&&deal<packageExamples(p).length?item+'（示例）':item),amount:price,deal:deal!==null,day,i:-1,type:'place',tab}
  editor()
}
function useOffer(k,i){
  const j=stops().findIndex(v=>v.p===k)
  if(j===-1)return addLocation(k,i)
  const [name,amount]=offersFor(k)[i],v=stops()[j],p=point(k)
  const item=!p.offers.length&&i<packageExamples(p).length?name+'（示例）':name
  draft={...v,type:'place',i:j,day:state.day,item,amount:v.item===item?v.amount:amount,deal:true}
  editor()
}
function newLeg(day=state.day){
  const prev=(state.days[day]||[]).at(-1)
  const from=prev?.p||(camera||gps?(nearestChoice()||centerChoice()):'square')
  const p=inShanghai(point(from))?(from==='bund'?'yu':'bund'):(nearestChoice(from)||from)
  const dep=prev?.end??540
  draft={type:'road',tab:true,day,i:-1,from,p,dep,roadNote:'',...estimate(point(from),point(p))}
  editor()
}
function editLocation(i){
  draft={...stops()[i],type:'place',day:state.day,i}
  editor()
}
function editRoad(i){
  const v=stops()[i],prev=stops()[i-1]
  draft={...v,type:'road',day:state.day,i,from:prev.p,dep:departure(v,prev)}
  editor()
}
function buildPreview(){
  if(!draft||!$('.sheet form'))return
  const preview=$('.sheet .tip')
  if(!preview)return
  const f=fields(),day=f.day||draft.day,a=draft.newPlan?[]:state.days[day]||[]
  let msg='',bad=false
  if(draft.type==='place'){
    const at=timeval(f.at),end=timeval(f.end)
    const list=a.filter((_,i)=>!(day===state.day&&draft.i===i)),prev=list.filter(o=>o.at<=at).at(-1),next=list.find(o=>o.at>at)
    if(draft.newPlan)msg='保存后将新建一份计划，原计划保持不变。'
    if(prev&&(f.p||draft.p)){
      const v=draft.i>=0&&day===state.day&&prev===stops()[draft.i-1]?draft:estimate(point(prev.p),point(f.p||draft.p))
      const eta=arrive(v,prev)
      msg='从'+nameOf(prev)+'出发，'+methods[v.mode]+'约 '+v.len+' 分钟，预计 '+hm(eta)+' 到达'
      if(eta>at){msg+='，晚到 '+(eta-at)+' 分钟';bad=true}
    }
    if(next&&next.at<end){msg='与下一站「'+nameOf(next)+'」时间重叠';bad=true}
    if(end<at){msg='结束时间需晚于或等于开始时间';bad=true}
  }else{
    const from=f.from||draft.from,to=f.p||draft.p
    const dep=timeval(f.dep),eta=timeval(f.eta),r=routeFor(point(from),point(to),draft.mode,draft.road)
    draft.previewMinutes=eta-dep

    msg=from===to?'请从地图选取不同的目的地':routeSource(r)+' · '+showKM(r.length)+' · '+(eta>dep?'用时 '+duration(eta-dep):'请检查出发和到达时间')
    if(draft.mode==='train')msg+='，未接入实时班次'
    if(draft.i>0){
      const before=a[draft.i-1],after=a[draft.i]
      if(dep<before.end){msg+='。上一站 '+hm(before.end)+' 结束，出发时间有冲突';bad=true}
      else if(eta>after.at){msg+='。预计晚到 '+(eta-after.at)+' 分钟，可在计划中调整下一站';bad=true}
    }
  }
  preview.hidden=!msg;preview.textContent=msg
  preview.classList.toggle('warn',bad)
  adjustPanel()
}
function editor(){
  const v=draft,old=v.i>=0,place=v.type==='place',p=point(v.p)
  const date=input('计划日期','day',v.day,'date','required min="2000-01-01" max="2099-12-31"')
  const tabs=v.tab?'<div class="seg">'+choice('place',v.type,'添加地点','tab')+choice('road',v.type,'添加路程','tab')+'</div>':''
  let body,button
  if(place){
    const info=v.deal||old||!v.tab?`<div class="between"><div class="info" style="margin:0">${picture(p)}<div class="txt"><b class="vname">${safe(p.name)}</b><span class="sub">${v.deal?'<span class="ticket">团购</span>'+safe(v.item):safe(p.area)}</span></div></div>${v.deal?'':action('mark:p',I('pin',15)+'换地点','link')}</div>`:choose('地点','p',v.p)
    body=info+(!v.deal?input('项目名称（选填）','item',v.item,'text','maxlength="35" placeholder="例如午餐、特展、拍照"'):'')+
      pair(date,currency('预计花费（元）','amount',v.amount))+
      pair(clockInput('开始时间','at',v.at),clockInput('结束时间','end',v.end))+
      '<div class="tip faint" hidden></div>'+notes('备注（选填）','note',v.note)
    button=old?'保存修改':v.newPlan?'新建计划并保存起点':'加入计划'
  }else{
    body=(old?`<div class="between"><b>${safe(point(v.from).name)}</b>${I('arrow',19)}<b>${safe(p.name)}</b></div>`:choose('出发地','from',v.from)+choose('目的地','p',v.p))+
      `<div class="seg">${Object.entries(methods).map(([k,t])=>choice(k,v.mode,I(k,15)+t,'mode')).join('')}</div>`+
      pair(clockInput('出发时间','dep',v.dep),clockInput('预计到达','eta',v.dep+v.len))+
      pair(old?'<label>计划日期<input readonly value="'+v.day+'"></label>':date,currency('交通花费（元）','fee',v.fee))+
      '<div class="tip faint" hidden></div>'+input('路程备注（选填）','roadNote',v.roadNote,'text','maxlength="65" placeholder="例如从 2 号口出站"')
    if(v.mode!=='train'&&v.from!==v.p){
      body+='<div class="routing-choice">'+action('roads',I('route',15)+'重新查询高德路线','link')+'<span class="faint">将起终点发至 '+maps.provider()+'，更新预计到达</span><div class="road-result faint"></div></div>'
    }
    button=old?'保存路程':'添加路程'
  }
  const del=old&&place?action('remove',I('minus',15)+'移除这站','danger'):''
  show(old?(place?'编辑计划':'编辑路程'):v.tab?'添加计划':v.deal?'添加团购项目':'添加地点',form(tabs+body+footer(button,del)),'editor')
  buildPreview()
  if(!place){maps.sync();routeChoices()}
}
function routeChoices(){
  const box=$('.routing-choice')
  if(!box)return
  box.querySelector('.alternatives')?.remove()
  const road=routeOf(draft)
  const opts=(road.alternatives||[]).map((r,i)=>action('chooseRoute:'+i,'备选 '+(i+1)+' · '+showKM(r.length)+' · '+duration(r.len),'minor')).join('')
  const via=draft.mode==='car'&&maps.keyed
  const tips=draft.pickingVia?'点击地图上的目标道路，将途经点和起终点交给高德重新算路。':
    opts?'蓝色为当前路线，点橙色分岔或下方备选切换。':road.direct?'':'高德此次只返回一条路线。'
  box.insertAdjacentHTML('beforeend','<div class="alternatives"><span class="faint">'+tips+'</span>'+opts+
    (via?action('pickVia',draft.pickingVia?'取消选点':road.via?'更换途经点':'指定途经点',draft.pickingVia?'primary':'minor')+
    (road.via?action('clearVia','移除途经点','link'):''):'')+'</div>')
}
function captureDraft(){
  const f=fields()
  if(f.day)draft.day=f.day
  if(f.p)draft.p=f.p
  if(f.from)draft.from=f.from
  if(draft.type==='place')Object.assign(draft,{at:timeval(f.at),end:timeval(f.end),amount:+f.amount,note:f.note,item:f.item??draft.item})
  else Object.assign(draft,{dep:timeval(f.dep),len:timeval(f.eta)-timeval(f.dep),fee:+f.fee,roadNote:f.roadNote})
}
function refreshDraft(k){
  if(draft.type==='road'){
    if(k==='day'&&draft.i<0){
      const last=state.days[draft.day]?.at(-1)
      if(last){draft.from=last.p;draft.dep=last.end}
    }
    if(k!=='dep'){
      const estimateInfo=estimate(point(draft.from),point(draft.p),draft.mode)
      draft.len=routeOf(draft).len||estimateInfo.len
      if(!draft.feeEdited)draft.fee=estimateInfo.fee
    }
  }else{
    if(draft.newPlan)return editor()
    const prev=state.days[draft.day]?.at(-1),p=point(draft.p)
    const len=k==='p'?p.dur:draft.end-draft.at
    draft.at=prev?cap(prev.end+estimate(point(prev.p),p).len):600
    draft.end=cap(draft.at+len)
  }
  editor()
}
panel.addEventListener('input',e=>{
  if(dialog!=='editor')return
  if(e.target.name==='fee')draft.feeEdited=true
  if(e.target.name==='eta')draft.etaEdited=true
  buildPreview()
})
panel.addEventListener('change',e=>{
  if(dialog!=='editor')return
  const k=e.target.name
  if(['p','from','day'].includes(k)&&draft.i<0){captureDraft();refreshDraft(k);return}
  if(k==='dep'&&draft.i<0){getValue('eta').value=hm(cap(numTime('dep')+draft.len))}
  if(k==='at'&&draft.i<0){getValue('end').value=hm(cap(numTime('at')+draft.end-draft.at))}
  buildPreview()
})
function beginPick(key,source='editor'){
  if(source==='editor')captureDraft()
  stopLocating();info.hidden=true
  const name=source==='manual'?'校准位置':source==='editor'?(key==='from'?'选择出发地':draft.type==='place'?'选择地点':'选择目的地'):'标记地点'
  pick={key,source,name,originalQuery:query.value}
  $('.plan').inert=true
  if(!shade.hidden)closePanel()
  $('.top').inert=false;$('.tools').inert=true;$('.city').inert=true
  query.value=''
  query.placeholder='搜索'+name.slice(2)+'或点选地图'
  $('[data-act=clear]').hidden=true
  hideSearch()
  atlas.classList.add('picking')
  const bar=$('.pickbar')
  bar.innerHTML='<strong>'+name+'</strong>'+(source==='manual'?'':action('pickLocate',I('locate',16)+'定位','link'))+action('cancelPick','取消')
  bar.hidden=false
  if(amap.visible&&source!=='search')amap.toArea()
  drawMap()
  if(atlas.getBoundingClientRect().top<0)atlas.scrollIntoView({block:'nearest'})
}
function endPick(k){
  const pending=pick
  stopLocating();info.hidden=true
  hideSearch()
  query.value=k?'':pending.originalQuery
  query.placeholder='搜索地点、店铺或项目'
  $('[data-act=clear]').hidden=!query.value
  $('.tools').inert=false;$('.city').inert=false
  $('.top').inert=false;$('.plan').inert=false
  pick=null;atlas.classList.remove('picking');$('.pickbar').hidden=true;drawMap()
  if(pending.source==='editor'){
    if(k){draft[pending.key]=k;if(draft.i<0)return refreshDraft(pending.key)}
    editor()
  }else if(k)addLocation(k)
}
function finishManual(p){
  if(pick?.source==='manual')endPick()
  recordFix({x:p.x,y:p.y},0)
}
function chooseCoordinate(x,y,highde=false){
  if(pick.correcting||pick.source==='manual')return finishManual({x,y})
  const name=query.value.trim()||(pick.source==='search'?pick.originalQuery:'')
  pick.coords=[x,y]
  const location=highde?'<div class="faint">高德坐标 · '+amapCoord({x,y}).map(n=>n.toFixed(6)).join('，')+'</div>':''
  show(highde?'高德选点':'标记新地点',form(location+input('地点名称','name',name.slice(0,40),'text','maxlength="40" required placeholder="例如酒店、家、集合地点"')+
    '<label>类别'+sel('kind','sight',Object.entries(kinds).slice(1))+'</label>'+footer(pick.source==='search'?'下一步 · 安排时间':'使用这个地点')),'custom')
  getValue('name').focus({preventScroll:true})
}
function arrange(day,mutate){
  const a=state.days[day]??=[]
  const before=new Map(a.map((v,i)=>[v,i?a[i-1].p:null]))
  mutate(a);a.sort((a,b)=>a.at-b.at)
  a.forEach((v,i)=>{
    if(!i){Object.assign(v,{len:0,fee:0,mode:'walk'});delete v.dep;delete v.roadNote;delete v.road}
    else if(before.get(v)!==a[i-1].p||v.recalc){
      const held=v.manual
      if(!held){delete v.road;delete v.dep;delete v.roadNote;Object.assign(v,estimate(point(a[i-1].p),point(v.p)))}
    }
    delete v.recalc;delete v.manual
  })
}
function saveEditor(){
  captureDraft()
  const d=draft,day=d.day,old=d.i>=0
  if(d.type==='place'){
    if(d.end<d.at)return fail('请检查开始和结束时间，跨日活动请分两天添加。')
    if(d.newPlan)createPlan('我的逛吃计划',gps)
    const v={...makeStop(d.p,d.at,d.end,d.item.trim()),amount:d.amount,note:d.note.trim(),deal:d.deal}
    if(old&&day===state.day){
      arrange(day,a=>{const old=a[d.i],changed=old.p!==v.p
        if(changed)old.recalc=true
        const {mode,len,fee,...visit}=v
        Object.assign(old,visit)
      })
    }else{
      if(old)arrange(state.day,a=>a.splice(d.i,1))
      arrange(day,a=>a.push(v))
    }
  }else{
    if(d.p===d.from)return fail('请选择不同的出发地和目的地。')
    if(d.len<=0)return fail('预计到达时间应晚于出发时间。')
    const r=routeOf(d)
    const info={dep:d.dep,len:d.len,mode:d.mode,fee:d.fee,roadNote:d.roadNote.trim(),road:r.network?r:undefined}
    if(old){
      const a=stops(),v=a[d.i],prev=a[d.i-1]
      if(prev.at===prev.end&&prev.item==='出发'&&d.dep>= (a[d.i-2]?.end??0))prev.at=prev.end=d.dep
      if(v.item==='到达'&&v.at===v.end&&d.dep+d.len<=(a[d.i+1]?.at??1440))v.at=v.end=d.dep+d.len
      Object.assign(v,info)
    }else{
      const a=state.days[day]||[],eta=d.dep+d.len
      const prev=a.filter(v=>v.at<=d.dep).at(-1)
      const next=a.find(v=>v.at>d.dep)
      const used=prev?.p===d.from&&prev.end<=d.dep
      if((prev&&prev.end>d.dep)||(next&&next.at<eta))return fail('这段时间已有安排。请修改时间，或直接点击计划中的交通条来编辑。')
      arrange(day,arr=>{
        if(!used)arr.push(makeStop(d.from,d.dep,d.dep,'出发'))
        let dest=next?.p===d.p?next:null
        if(!dest){dest=makeStop(d.p,eta,eta,'到达');arr.push(dest)}
        Object.assign(dest,info,{manual:true})
      })
    }
  }
  state.day=day
  const a=stops()
  commit(a.some((v,i)=>conflicts(a,i))?'已保存，行程中有时间冲突':old?'修改已保存':'已添加至'+short(day)+'的计划')
}
// Custom actions, button clicks and keyboard input share one validation path.
function saveForm(){
  const f=$('.sheet form')
  if(f&&f.reportValidity())f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))
}
panel.addEventListener('click',e=>{
  if(!e.target.closest('button[type="submit"]'))return
  e.preventDefault()
  saveForm()
})
panel.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.matches('input')&&!e.isComposing){
    e.preventDefault()
    saveForm()
  }
})
panel.addEventListener('submit',e=>{
  e.preventDefault()
  const f=fields()
  if(dialog==='network')return maps.save(f)
  if(dialog==='amapConfig')return mapPicker.save(f)
  if(dialog==='editor')return saveEditor()
  if(dialog==='dealEntry'){
    const k=detailId
    if(!f.title.trim())return fail('请填写套餐名称')
    state.deals??={}
    const data=state.deals[k]??=[]
    const existing=data.findIndex(([name])=>name===f.title.trim())
    const i=existing<0?data.length:existing
    data[i]=[f.title.trim(),+f.amount]
    persist()
    return useOffer(k,packageExamples(point(k)).length+i)
  }
  if(dialog==='plans'){
    if(!f.title.trim())return fail('请输入计划名称')
    return createPlan(f.title.trim(),camera||null)
  }
  if(dialog==='custom'){
    if(!f.name.trim())return fail('请填写地点名称。')
    const [x,y]=pick.coords,k='mark'+Date.now()
    tempPoint({k,x,y,name:f.name.trim(),kind:f.kind,area:'自定义地点'})
    closePanel();endPick(k);return
  }
  if(dialog==='budget'){state.budgets[state.day]=+f.budget;return commit('预算已保存',false)}
  if(dialog==='name'){if(!f.name.trim())return fail('请填写计划名称。');state.name=f.name.trim();commit('',false)}
})
root.addEventListener('click',e=>{
  const btn=e.target.closest('[data-act]')
  if(!btn)return
  const [key,arg]=btn.dataset.act.split(':')
  if(pick&&(key==='visit'||key==='poi')){
    const k=key==='visit'?stops()[+arg].p:arg
    hideSearch()
    return pick.source==='manual'||pick.correcting?finishManual(point(k)):endPick(k)
  }
  switch(key){
    case 'networkSettings':maps.settings();break
    case 'continuous':{
      maps.settings()
      const details=panel.querySelector('details')
      if(details){details.open=true;details.querySelector('input').focus()}
      break
    }
    case 'enableRoutes':maps.enable();break
    case 'retryRoads':maps.retry();break
    case 'retryNearby':if(dialog==='areaList')closePanel();nearby(false,true);break
    case 'areaSearch':query.value=category==='grid'?'美食':kinds[category];amap.search();break
    case 'amap':amap.open();break
    case 'chooseRoute':chooseRoute(+arg);break
    case 'pickVia':
      if(!$('[data-act=roads]').disabled){
        draft.pickingVia=!draft.pickingVia
        routeChoices()
        if(draft.pickingVia)toast('请点击要经过的道路中段')
      }
      break
    case 'clearVia':roadLookup(null);break
    case 'amapReload':amap.reload();break
    case 'amapPlace':amap.place(arg);break
    case 'amapSearch':amap.search();break
    case 'amapArea':amap.toArea();break
    case 'amapLocate':amap.locateHere();break
    case 'amapSpot':
    case 'amapPoint':mapPicker.use(arg);break
    case 'amapHideNearby':amap.listNearby();break
    case 'amapPlus':mapPicker.move(0,0,1);break
    case 'amapMinus':mapPicker.move(0,0,-1);break
    case 'newPin':beginPick('p','search');break
    case 'amapCenter':mapPicker.center();break
    case 'amapNearby':nearby();break
    case 'amapMerchants':amap.merchants();break
    case 'amapForget':mapPicker.reset();break
    case 'plans':plansDialog();break
    case 'book':switchPlan(Number(arg));break
    case 'city':if(!shade.hidden)closePanel();stopLocating();info.hidden=true;cityDialog();break
    case 'citygo':closePanel();centerAt(cities[Number(arg)]);break
    case 'pickLocate':amap.visible?amap.locateHere():locate();break
    case 'locate':locate();break
    case 'geoClose':stopLocating();info.hidden=true;break
    case 'usegps':if(pick&&gps)endPick(gps.k);break
    case 'gpsDot':
      if(pick?.correcting||pick?.source==='manual')finishManual(gps)
      else if(pick)endPick(gps.k)
      else describeFix()
      break
    case 'startgps':startFromGPS();break
    case 'gpsNew':setOrigin(true);break
    case 'gpsBefore':closePanel();setOrigin();break
    case 'manual':
      if(pick){
        stopLocating();info.hidden=true;pick.correcting=true
        $('.pickbar strong').textContent='点选正确位置'
      }else{
        if(!shade.hidden)closePanel()
        beginPick('position','manual')
      }
      break
    case 'searchRemote':onlineSearch();break
    case 'nearby':nearby();break
    case 'roads':roadLookup();break
    case 'fit':fit();break
    case 'cat':category=arg;routeOnly=false;filters();drawMap();break
    case 'routeOnly':routeOnly=!routeOnly;filters();drawMap();break
    case 'day':dayChange(arg);break
    case 'calendar':calendar();break
    case 'month':calendar(arg);break
    case 'name':show('修改计划名称',form(input('计划名称','name',state.name,'text','required maxlength="18"')+footer('保存')),'name');break
    case 'budget':showBudget();break
    case 'saved':showSaved();break
    case 'share':share();break
    case 'copy':copy();break
    case 'close':dismissPanel();break
    case 'clear':query.value='';btn.hidden=true;query.focus();hideSearch();break
    case 'findpin':
      if(pick){hideSearch();query.blur();toast('在地图上点击要标记的位置')}
      else beginPick('p','search')
      break
    case 'poi':if(btn.closest('.results')||btn.closest('.sheet')){
      centerAt(point(arg));query.value='';$('[data-act="clear"]').hidden=true
    }
    detail(arg);break
    case 'fav':state.fav=state.fav.includes(arg)?state.fav.filter(x=>x!==arg):[...state.fav,arg];persist();detail(arg);break
    case 'dealEntry':show('记录团购',form('<div>'+safe(point(detailId).name)+'</div>'+input('套餐名称','title','','text','placeholder="例如双人午间套餐" required maxlength="35"')+input('套餐价格（元）','amount','','number','required min="0.01" max="999999" step="0.01"')+'<p class="faint">保存在本机，同名套餐会更新价格。不会发起购买。</p>'+footer('保存套餐并安排时间')),'dealEntry');break
    case 'deal':useOffer(detailId,Number(arg));break
    case 'place':addLocation(arg);break
    case 'visit':{
      const k=stops()[Number(arg)].p
      if(btn.closest('.pins'))detail(k)
      else{revealStop(k);editLocation(+arg)}
      break
    }
    case 'leg':editRoad(+arg);break
    case 'new':addLocation(defaultChoice(),null,state.day,true);break
    case 'mark':beginPick(arg);break
    case 'cancelPick':endPick();break
    case 'tab':if(arg!==draft.type){const d=getValue('day').value||state.day;arg==='road'?newLeg(d):addLocation(defaultChoice(),null,d,true)}break
    case 'mode':captureDraft();draft.mode=arg;refreshDraft('mode');break
    case 'remove':show('移除这站？','<div class="stack"><p>将从'+short(state.day)+'的计划中移除「'+safe(nameOf(stops()[draft.i]))+'」，相邻路程会重新估算。</p>'+pair(action('keep','返回编辑','minor'),action('delete','确认移除','primary'))+'</div>','remove');break
    case 'keep':editor();break
    case 'delete':arrange(state.day,a=>a.splice(draft.i,1));commit('已移除该站');break
  }
})
$$('[data-icon]').forEach(el=>el.innerHTML=I(el.dataset.icon,el.closest('.map-controls')?20:17))
root.inert=true
Promise.all([restorePlans(),maps.restoreKeys()]).finally(()=>{
  root.inert=false
  render()
  new ResizeObserver(drawMap).observe($('.amap-stage'))
})
