'use strict'
function drawPlan(){
  const a=stops(),d=state.day,sum=tripCost(a)
  a.forEach((v,i)=>{
    if(i&&v.reestimate){
      v.len=estimate(point(a[i-1].p),point(v.p),v.mode).len
      delete v.reestimate
    }
  })
  const days=[today,shift(today,1),[today,shift(today,1)].includes(d)?shift(today,2):d]
  const details=a.length?a.length+' 站 · '+duration(Math.max(...a.map(o=>o.end))-a[0].at):d.slice(0,4)+'年'
  $('.planhead').innerHTML=`<div class="between">
    ${action('name',safe(state.name)+I('edit',15),'edit-title',aria('修改计划名称，'+state.name))}
    <span class="summary">${details}</span></div>
    <div class="dates">${days.map(x=>action('day:'+x,dayName(x)+'<span class="date-num">'+(+x.slice(5,7))+'.'+x.slice(-2)+'</span>','','aria-pressed="'+(x===d)+'" '+aria(x+' '+dayName(x)))).join('')}
    ${action('calendar',I('cal',17),'cal',aria('选择其他日期'))}</div>`
  $('.lineup').innerHTML=a.map((v,i)=>{
    const p=point(v.p),next=a[i+1]
    const note=v.deal?v.item:(v.item||v.note||p.area)
    const extraNote=v.note&&(v.deal||v.item)
    const times=hm(v.at)+(v.end>v.at?' – '+hm(v.end):'')
    const body=`<span class="between"><span class="when">${times}</span><span class="money ${v.amount?'':'zero'}">${v.amount?money(v.amount):'免费'}</span></span>
      <span class="info">${picture(p)}<span class="txt"><span class="vname">${safe(p.name)}</span><span class="sub">${v.deal?'<span class="ticket">团购</span>':v.note&&!v.item?I('note',13):''}${safe(note)}</span></span></span>
      ${extraNote?'<span class="sub note">'+I('note',13)+safe(v.note)+'</span>':''}`
    let road=''
    if(next){
      const end=arrive(next,v),start=departure(next,v),issue=conflicts(a,i+1)
      const route=`${I(next.mode,16)}${methods[next.mode]} ${next.len} 分钟<span class="dots">·</span><span class="legtime">${hm(start)} ${I('arrow',13)} ${hm(end)}</span><span class="push">${next.fee?money(next.fee):''}</span>${I('right',13)}`
      const network=next.road?.source==='高德'&&next.road.key===roadKey(p,point(next.p),next.mode)?next.road:null
      const distance=network?showKM(network.length)+(network.len!==next.len?' · 道路预计 '+network.len+' 分钟':''):next.dep==null?'时间为估算':''
      const extra=(distance||issue||next.roadNote)?`<span style="width:100%;text-align:left;overflow-wrap:anywhere">${[distance,issue,safe(next.roadNote)].filter(Boolean).join(' · ')}</span>`:''
      road=action('leg:'+(i+1),route+extra,'transfer'+(issue?' warn':''),aria('编辑路程，'+p.name+'到'+nameOf(next)+'，'+hm(start)+'出发，'+hm(end)+'预计到达，'+methods[next.mode]+next.len+'分钟'))
    }
    return `<div class="stop"><span class="badge">${i+1}</span><div style="min-width:0">${action('visit:'+i,body,'visit','data-spot="'+p.k+'"')}${road}</div></div>`
  }).join('')||`<div class="empty">${I('route',38)}<b>${short(d)}还没有安排</b><span>从地图选个想去的地方，或添加一段路程</span></div>`
  $('.checkout').innerHTML=`${action('budget','<span>预计花费 '+I('right',13)+'</span><strong>'+money(sum)+'</strong>'+(state.budgets[d]&&sum>state.budgets[d]?'<small class="money">已超预算</small>':''),'total',aria('费用明细，预计花费'+money(sum)))}${action('new',I('plus',19)+'添加计划','primary')}`
  $('.reader').textContent=d+' '+a.length+'站，共'+money(sum)
}
function render(reset=false){
  if(reset)changeView()
  hovering=null
  drawPlan();filters();drawMap()
}
function commit(msg,reset=true){
  closePanel();render(reset);persist();if(msg)toast(msg)
}
const dayChange=d=>{state.day=d;commit()}
function show(title,body,type=''){
  hideSearch()
  if(shade.hidden)focusBefore=document.activeElement
  shade.hidden=false
  const dock=type==='editor'&&draft.type==='road'
  routeEditor(dock)
  desk.inert=!dock
  panel.innerHTML='<div class="between sheethead"><h2 id="gc-pop-title">'+safe(title)+'</h2>'+action('close',I('x',18),'close',aria('关闭'))+'</div>'+body
  dialog=type
  adjustPanel()
  $('.close').focus({preventScroll:true})
}
function adjustPanel(){
  if(shade.hidden||focused)return
  const mobile=root.clientWidth<=690,H=panel.offsetHeight
  root.style.minHeight=(H+60)+'px'
  const top=root.getBoundingClientRect().top
  const suggested=mobile?(focusBefore?.closest?.('.plan')?atlas.clientHeight+35:45):Math.min(100,(root.offsetHeight-H)/2)
  shade.style.paddingTop=Math.max(12,Math.min(root.offsetHeight-H-12,Math.max(suggested,-top+14)))+'px'
}
new ResizeObserver(adjustPanel).observe(panel)
let restoringFocus=false
function closePanel(){
  shade.hidden=true;desk.inert=false;root.style.minHeight=''
  routeEditor(false)
  panel.innerHTML='';dialog=''
  restoringFocus=true
  try{if(focusBefore?.isConnected)focusBefore.focus({preventScroll:true})}
  finally{restoringFocus=false}
}
function dismissPanel(){
  const keepPick=dialog==='amapConfig'||(dialog==='custom'&&pick?.source==='editor')
  closePanel()
  if(pick&&!keepPick)endPick()
}
const input=(label,name,value,type='text',extra='')=>`<label>${label}<input name="${name}" type="${type}" value="${safe(value)}" ${extra}></label>`
const currency=(label,name,v)=>input(label,name,v,'number','min="0" max="999999" step="0.01" inputmode="decimal" required')
const choice=(k,active,text,act)=>action(act+':'+k,text,'','aria-pressed="'+(active===k)+'"')
const pair=(a,b)=>'<div class="pair">'+a+b+'</div>'
const submit=text=>'<button type="submit" class="primary">'+text+'</button>'
const footer=(text,remove='')=>'<div class="formfoot">'+remove+submit(text)+'</div>'
const problem='<div class="warn" role="alert" hidden></div>'
const form=body=>'<form class="stack">'+body+problem+'</form>'
function fail(msg){
  const n=$('.sheet [role=alert]')
  if(n){n.hidden=false;n.textContent=msg;adjustPanel()}else toast(msg)
}
function calendar(d=state.day){
  const base=d.slice(0,7)+'-01',first=new Date(base+'T12:00:00'),last=new Date(first.getFullYear(),first.getMonth()+1,0).getDate()
  const month=base.slice(0,4)+'年'+(+base.slice(5,7))+'月'
  const cell=i=>{
    const key=base.slice(0,8)+fmt(i+1)
    return action('day:'+key,i+1,[state.days[key]?.length?'hasday':'',key===today?'today':''].join(' '),'aria-pressed="'+(key===state.day)+'" '+aria(key+(state.days[key]?.length?' 有计划':'')))
  }
  show('选择日期',`<div class="stack"><div class="between">${action('month:'+shift(base,-1),I('left'),'close',aria('上个月'))}<strong>${month}</strong>${action('month:'+shift(base,last),I('right'),'close',aria('下个月'))}</div>
    <div class="daygrid">${Array.from('一二三四五六日',c=>'<span>'+c+'</span>').join('')}${'<span></span>'.repeat((first.getDay()+6)%7)}${repeat(last,cell)}</div>
    <div class="between"><span class="faint">圆点表示当天已有计划</span>${action('day:'+today,'回到今天','link')}</div></div>`,'calendar')
}
function showBudget(){
  const arr=stops(),sum=tripCost(arr),limit=state.budgets[state.day]||0
  const parts=[['eats','餐饮'],['cafe','咖啡'],['fun','玩乐'],['sight','景点'],['grid','交通']].map(([c,t])=>[c,t,arr.reduce((v,o,i)=>v+(c==='grid'?(i?o.fee:0):point(o.p).kind===c?o.amount:0),0)]).filter(a=>a[2])
  show('费用明细 · '+short(state.day),form(`
    <div class="between"><span class="faint">预计花费（含交通）</span><b class="money" style="font-size:22px">${money(sum)}</b></div>
    ${sum?'<div class="spendline">'+parts.map(([k,t,n])=>'<i style="--tone:'+tint(k)+';flex:'+n+'"></i>').join('')+'</div>':''}
    ${parts.map(([c,t,v])=>`<div class="between"><span class="key" style="--tone:${tint(c)}">${t}</span><b>${money(v)}</b></div>`).join('')}
    <hr>${input('当天预算（元）','budget',limit||'','number','min="0" max="99999999" step=".01" placeholder="不设上限"')}
    <span class="sub" id="gc-balance"></span>${footer('保存预算')}`),'budget')
  const limitBox=$('input[name=budget]')
  limitBox.oninput=()=>{
    const n=+limitBox.value
    $('#gc-balance').textContent=n>0?(sum>n?'超出预算 ':'预算剩余 ')+money(Math.abs(n-sum)):'可留空'
    $('#gc-balance').style.color=sum>n&&n>0?'var(--price)':'var(--quiet)'
  }
  limitBox.oninput()
}
function share(){
  const list=stops().flatMap((v,i,a)=>{
    const rows=[]
    if(i)rows.push(hm(departure(v,a[i-1]))+' 出发 → '+hm(arrive(v,a[i-1]))+' 预计到达 · '+methods[v.mode]+' '+money(v.fee)+(v.roadNote?' · '+v.roadNote:''))
    rows.push((i+1)+'. '+hm(v.at)+(v.end!==v.at?'–'+hm(v.end):'')+' '+nameOf(v)+' '+money(v.amount))
    if(v.item||v.note)rows.push('   '+[v.item,v.note].filter(Boolean).join(' · '))
    return rows
  })
  const text=[state.name+' | '+state.day+' '+weekday(state.day),...list,'预计花费 '+money(tripCost(stops()))+'（含交通）','交通时间为估算，团购价格仅供参考'].join(String.fromCharCode(10))
  show('分享当天计划','<div class="stack"><textarea aria-label="计划文本" class="sharetext" readonly>'+safe(text)+'</textarea>'+action('copy',I('copy',17)+'复制计划','primary')+'</div>','share')
}
async function copy(){
  const el=$('.sharetext')
  try{await navigator.clipboard.writeText(el.value);toast('已复制计划')}
  catch{el.select();try{if(document.execCommand('copy'))return toast('已复制计划')}catch{}toast('已选中计划，可手动复制')}
}
let detailId=''
function detail(k){
  detailId=k
  const p=point(k),saved=state.fav.includes(k)
  const offers=offersFor(k).filter(o=>o[1]>0)
  const found=stops().findIndex(v=>v.p===k),visit=stops()[found]
  show('地点详情',`<div class="info">${picture(p)}<div class="txt"><strong class="vname">${safe(p.name)}</strong><span class="sub">${kinds[p.kind]} · ${safe(p.area)}</span></div>
    ${action('fav:'+k,I('heart',21,saved),'push '+(saved?'chosen':''),aria(saved?'取消收藏':'收藏地点')+' aria-pressed="'+saved+'"')}</div>
    <div class="between"><span class="sub">${I('clock',15)}${visit?'已安排 '+hm(visit.at)+(visit.end!==visit.at?' – '+hm(visit.end):''):'建议停留 '+duration(p.dur)}</span>${visit?action('visit:'+found,'编辑这一站','link'):offers.length?action('place:'+k,'仅添加地点','link'):''}</div>
    ${p.business?`<p class="faint">${safe(p.business)}</p>`:''}
    <div class="amap-link">${action('amapPlace:'+k,I('pin',15)+'在高德地图查看','link')}</div>
    <hr style="margin:17px 0 13px"><div class="between"><h3>套餐与团购</h3>${action('dealEntry',I('plus',15)+'记录团购','link')}</div>
    ${!p.offers.length&&packageExamples(p).length?'<p class="faint">示例价格仅用于做预算，商户未提供真实团购信息。</p>':''}${!offers.length?'<p class="faint">可以把找到的套餐和价格记在这里。</p>':''}
    ${offersFor(k).map(([title,price],i)=>price?`<div class="deal"><div><strong>${safe(title)}</strong><span class="money">${money(price)}</span><span class="faint">/ 份 · ${i<packageExamples(p).length?'示例套餐 · 预算参考':'我的记录'}</span></div>${action('deal:'+i,visit?(visit.item===title?'编辑计划':'选用套餐'):I('plus',14)+'加入计划','primary plusdeal')}</div>`:'').join('')}
    ${visit?'<div style="display:grid;margin-top:14px">'+action('place:'+k,I('plus',15)+'另加一次到访','minor')+'</div>':!offers.length?'<div style="display:grid;margin-top:16px">'+action('place:'+k,I('plus')+'添加到计划','primary')+'</div>':''}`,'detail')
}
function poiRow(p,desc=''){
  return action('poi:'+p.k,dot(p)+'<span>'+safe(p.name.slice(0,16))+'</span><span class="sub">'+safe((desc||kinds[p.kind]).slice(0,14))+I('right',13)+'</span>','keyrow')
}
function showSaved(){
  show('我的收藏',state.fav.length?state.fav.map(k=>poiRow(point(k))).join(''):'<div class="empty">'+I('heart',31)+'打开地点详情，点爱心收藏</div>','favorites')
}
function hideSearch(){$('.results').hidden=true}
function find(){
  const q=query.value.trim().toLowerCase(),res=$('.results')
  $('[data-act="clear"]').hidden=!q
  const items=allOptions().filter(p=>[p.name,p.area,kinds[p.kind],...offersFor(p.k).flat()].join(' ').toLowerCase().includes(q))
  const sorted=items.sort((a,b)=>Number(b.name.toLowerCase().includes(q))-Number(a.name.toLowerCase().includes(q)))
  res.innerHTML=sorted.slice(0,5).map(p=>poiRow(p)).join('')+
    (q?action('searchRemote',I('search')+'联网搜索「'+safe(q.slice(0,14))+'」','keyrow link'):'')+
    (q?amap.searchAction():'')+
    action('findpin',I('pin')+'地图选点','keyrow')
  res.hidden=false
}
query.addEventListener('input',find)
query.addEventListener('focus',find)
query.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)$('.results button')?.click()})
root.addEventListener('pointerdown',e=>{if(!e.target.closest('.find'))hideSearch()})
shade.addEventListener('click',e=>{if(e.target===shade)dismissPanel()})
root.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return
  if(!$('.results').hidden){hideSearch();query.blur();return}
  if(!shade.hidden){dismissPanel();return}
  if(pick)endPick()
  else if(!info.hidden){stopLocating();info.hidden=true}
  query.blur()
})
for(const name of ['pointerover','pointerout','focusin','focusout']){
  root.addEventListener(name,e=>{
    const el=e.target.closest('[data-spot]')
    if(!el)return
    const flag=name==='pointerover'||name==='focusin'
    $$('.visit,.pins .seq,.amap-pin').filter(b=>b.dataset.spot===el.dataset.spot).forEach(b=>b.classList.toggle(b.classList.contains('visit')?'lit':'glow',flag))
  })
}
