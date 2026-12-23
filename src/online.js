'use strict'

async function credentialFile(change){
  if(location.protocol==='file:')return {}
  const res=await fetch('/credentials',{method:'POST',headers:{'Content-Type':'application/json'},
    cache:'no-store',body:JSON.stringify(change),signal:AbortSignal.timeout(5000)})
  if(!res.ok)throw Error('无法读写高德凭据，请检查 Windows 账户和 data 目录权限')
  return res.json()
}
const maps=(()=>{
  let prefs={}
  try{prefs=JSON.parse(localStorage.getItem('gc-map-options'))||{}}catch{}
  let key='',keyError='',generation=0
  async function restoreKeys(){
    try{
      const values=await credentialFile({})
      key=values.service||''
      if(values.sdk)amap.configureSDK(values.sdk)
      if(values.picker)mapPicker.restore(values.picker)
    }catch{toast('未能读取高德凭据，请检查本机服务和 Windows 账户')}
  }
  const failed=new Set()
  const permitted=(a,b)=>prefs.roads!==false&&(prefs.private===true||
    [a,b].every(p=>POI[p.k]||p.k.startsWith('poi')||p.k.startsWith('amap')||/^am\d+$/.test(p.k)))
  const provider=()=>'高德'
  function savePrefs(){
    persist()
    try{localStorage.setItem('gc-map-options',JSON.stringify(prefs))}catch{}
    generation++
    failed.clear()
    keyError=''
    resetArea()
    amap.listNearby()
    drawMap()
  }
  function enable(){
    prefs.private=true;prefs.roads=true
    savePrefs()
  }
  async function api(operation,params,signal){
    if(!key)throw Error('请在地图设置中填写高德 Web 服务 Key')
    const res=await fetch('/amap',{method:'POST',headers:{'Content-Type':'application/json'},
      credentials:'omit',cache:'no-store',signal:signal||AbortSignal.timeout(11000),
      body:JSON.stringify({operation,key,...params})})
    if(!res.ok)throw new Error('本机高德服务访问失败 HTTP '+res.status)
    if(operation==='basemap'){
      if(!res.headers.get('content-type')?.startsWith('image/'))throw Error('静态地图不可用')
      return res.blob()
    }
    const data=await res.json()
    if(String(data.status)!=='1')throw new Error('高德 '+String(data.infocode||'')+' '+String(data.info||'未返回结果').replace(/[^A-Z_0-9]/g,'').slice(0,48))
    return data
  }
  function settings(){
    const check=(k,text,on)=>'<label class="net-check"><input type="checkbox" name="'+k+'" '+(on?'checked':'')+'>'+text+'</label>'
    const service=location.protocol!=='file:'?
      input('高德 Web 服务 Key（可选）','serviceKey','','password','maxlength="128" autocomplete="off" placeholder="'+(key?'已启用，留空保持':'自动查路和商户需要此 Key')+'"')+
      (key?check('clearKey','清除已保存的 Web 服务 Key',false):'')+
      '<span class="faint">凭据由当前 Windows 用户加密保存，重启后自动恢复。留空保留已保存的配置。</span>':
      '<span class="faint">使用高德 Web 服务 Key 请从本机服务打开。</span>'
    show('地图与联网',form('<p class="faint">周边搜索仅在点击「搜周边」或右键选择「搜索此处周边」时调用。</p>'+
      check('roads','自动查询步行、骑行和驾车路线',prefs.roads!==false)+
      check('private','也自动查询含定位或自定义地点的路段',prefs.private===true)+
      '<p class="faint">仅向高德发送对应的区域、查询关键词或路段坐标。不会发送行程名称、费用或备注。</p>'+
      service+(location.protocol==='file:'?'':check('light','轻量底图（使用 Web 服务 Key 的静态地图配额）',prefs.light!==false)+
        '<details><summary>连续缩放 · 高德 JS API'+(amap.hasSDK?'（已配置）':'（可选）')+'</summary><div class="stack">'+
        '<span class="faint">Web 端凭据用于加载高德连续地图，与 Web 服务 Key 不同。</span>'+
        input('Web 端（JS API）Key','sdkKey','','password','autocomplete="off" maxlength="128"')+
        input('安全密钥 jscode','sdkCode','','password','autocomplete="off" maxlength="128"')+
        (amap.hasSDK?check('clearSdk','清除 JS API 凭据',false):'')+'</div></details>')+footer('保存设置')),'network')
  }
  async function save(f){
    const value=f.serviceKey?.trim()
    if(value&&!/^[a-zA-Z0-9_-]{6,128}$/.test(value))return fail('请核对高德 Web 服务 Key')
    const jsKey=f.sdkKey?.trim(),code=f.sdkCode?.trim()
    const change={}
    if(f.clearKey||value)change.service=f.clearKey?null:value
    if(f.clearSdk)change.sdk=null
    else if(jsKey||code){
      if(![jsKey,code].every(v=>v&&/^[a-zA-Z0-9_-]{6,128}$/.test(v)))return fail('请同时填写 Web 端 Key 和安全密钥')
      change.sdk={key:jsKey,code}
    }
    if(Object.keys(change).length){
      try{await credentialFile(change)}catch(e){return fail(e.message)}
    }
    if('sdk' in change)amap.configureSDK(change.sdk)
    key=f.clearKey?'':value||key
    prefs={roads:!!f.roads,places:!!f.places,private:!!f.private,light:!!f.light}
    closePanel()
    savePrefs()
  }
  function legs(){
    if(focused)return [{v:focused,a:point(focused.from),b:point(focused.p)}]
    const list=stops()
    return list.slice(1).map((v,i)=>({v,a:point(list[i].p),b:point(v.p)}))
  }
  function needs({a,b,v}){
    return v.mode!=='train'&&a.k!==b.k&&meters(a,b)>10&&routeFor(a,b,v.mode,v.road).direct
  }
  let timer,busy=false
  function report(rows){
    const box=$('.map-connection')
    const pending=rows.filter(needs)
    const denied=!!key&&pending.some(r=>!permitted(r.a,r.b))
    const error=pending.some(({a,b,v})=>failed.has(roadKey(a,b,v.mode)))
    const train=rows.some(r=>r.v.mode==='train')
    let label=''
    if(!key)label='请配置高德 Web 服务 Key'
    else if(denied)label='<div class="consent">自动算路会把起终点坐标发送给 '+provider()+'。'+action('enableRoutes','开启自动算路','link')+'</div>'
    else if(error)label='未取得部分道路 '+action('retryRoads','重新算路','link')
    else if(pending.length)label='正在沿道路规划…'
    else if(train)label='地铁路段请在高德查看公交方案'
    else if(rows.some(r=>r.v.road?.source==='高德'))label='高德道路路线'
    const detail=$('.routing-choice .road-result')
    if(detail)detail.innerHTML=label+(keyError?'<div class="net-fail">'+keyError+'</div>':'')
    if(!focused){
      box.innerHTML='<div class="net-line"><span>'+(!denied?label:'')+'</span>'+action('networkSettings','地图设置','link')+'</div>'+(denied?label:'')+
        (keyError?'<div class="net-fail">'+keyError+'</div>':'')
    }
  }
  function sync(){
    clearTimeout(timer)
    const rows=legs()
    report(rows)
    if(key&&!busy&&!pick&&!drag&&prefs.roads!==false){
      const next=rows.find(r=>needs(r)&&permitted(r.a,r.b)&&!failed.has(roadKey(r.a,r.b,r.v.mode)))
      if(next)timer=setTimeout(()=>run(next),360)
    }
    scheduleArea()
  }
  async function run({a,b,v}){
    const plan=state,day=state.day,mode=v.mode,id=roadKey(a,b,mode),epoch=generation,draftLeg=v===focused
    const valid=()=>epoch===generation&&state===plan&&state.day===day&&
      (draftLeg?focused===v:!focused)&&legs().some(r=>r.v===v&&roadKey(r.a,r.b,r.v.mode)===id)
    if(!valid())return
    busy=true
    try{
      const road=await fetchRoad(a,b,mode)
      if(!valid()||!needs({a,b,v}))return
      v.road=road
      if(draftLeg){
        if(v.i<0&&!v.etaEdited){
          v.len=road.len
          getValue('eta').value=hm(cap(numTime('dep')+v.len))
        }
        buildPreview();routeChoices()
      }else{
        if(v.dep==null)v.len=road.len
        persist()
        drawPlan()
      }
      drawMap()
    }catch(e){
      if(valid()){failed.add(id);keyError=safe(e.message)}
    }finally{
      busy=false
      sync()
    }
  }
  return {sync,settings,save,enable,api,provider,restoreKeys,
    get preferences(){return {...prefs}},
    restorePrefs(data){
      prefs=data||{}
      try{localStorage.setItem('gc-map-options',JSON.stringify(prefs))}catch{}
    },
    get light(){return !!key&&prefs.light!==false&&location.protocol!=='file:'},
    retry(){failed.clear();keyError='';sync()},
    get keyed(){return !!key},get version(){return generation},
    warn(message){keyError=safe(message);report(legs())}
  }
})()

