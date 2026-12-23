const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true})
 try{
  const p=await browser.newPage({viewport:{width:1200,height:840},permissions:[]})
  let requests=0,tiles=0,loads=0,images=0,delayNext=false,deny=false
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',c=>{if(c.type()==='error')console.log(c.text().slice(0,160))})
  await p.route('https://**/*',r=>{
    if(r.request().url().startsWith('https://webapi.amap.com/maps?')){
      loads++
      return r.fulfill({contentType:'text/javascript',body:`window.AMap={Polyline:class {
        constructor(options){this.path=options.path}
        setMap(map){
          if(!map){delete document.body.dataset.path;return}
          document.body.dataset.path=JSON.stringify(this.path)
          document.body.dataset.draws=1+Number(document.body.dataset.draws||0)
        }
      },Map:class {
        constructor(el,opts){
          if(!opts.dragEnable||!opts.scrollWheel||!opts.isHotspot)throw Error('disabled')
          document.body.dataset.count="0"
          this.events={}
          const coord={getLng:()=>116.481028,getLat:()=>39.989643}
          this.getCenter=()=>coord
          this.getZoom=()=>this.level
          document.onwheel=e=>{this.level=e.deltaY<0?16.375:14.625;this.events.zoomchange()}
          document.onclick=()=>this.events.hotspotclick({name:'测试咖啡',id:'C123',lnglat:coord})
        }
        on(k,fn){this.events[k]=fn;if(k==='complete')fn()}
        setZoomAndCenter(z,c){document.body.dataset.zoom=z;document.body.dataset.count++}
      }}`})
    }
    tiles++
    return r.fulfill({contentType:'text/html',body:'<main>test</main>'})
  })
  await p.route('**/amap',async r=>{
    if(r.request().postDataJSON().operation==='basemap'){
      const {zoom,scale}=r.request().postDataJSON()
      assert.ok(scale===1||zoom<=16,'HD must not use AMap level 17')
      images++
      if(deny)return r.fulfill({status:502,body:''})
      if(delayNext){
        delayNext=false
        await new Promise(resolve=>setTimeout(resolve,800))
      }
      return r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')})
    }
    requests++
    return r.fulfill({json:{status:'1',pois:[{id:'TEST',typecode:'050101',name:'模拟餐馆',location:r.request().postDataJSON().location}]}})
  })
  await p.route('**/plans',r=>r.fulfill({json:{revision:null}}))
  const fakeVault={}
  await p.route('**/credentials',r=>r.fulfill({json:Object.assign(fakeVault,r.request().postDataJSON())}))
  await p.goto('http://127.0.0.1:8765/')
  p.setDefaultTimeout(4200)
  const click=k=>p.locator('[data-act="'+k+'"]:visible').first().click()
  await click('networkSettings')
  await p.fill('[name=serviceKey]','testonly')
  await p.uncheck('[name=roads]')
  await p.click('.sheet [type=submit]')
  const ready=()=>p.waitForFunction(()=>document.querySelector('.amap-frame img[data-target]')?.style.opacity==='1')
  await ready()
  const initial=tiles,start=images
  for(let i=0;i<3;i++){
    await click('amapPlus');await p.waitForTimeout(520)
    await click('amapMinus');await p.waitForTimeout(520)
  }
  assert.equal(requests,0)
  assert.equal(tiles-initial,0)
  assert.equal(images-start,1)
  console.log('PASS 6 zoom changes: 0 new POI calls, 1 new image')
  const g=await p.locator('.amap-glass').boundingBox()
  const x=g.x+g.width/2,y=g.y+g.height/2
  await p.mouse.move(x,y)
  const before=images
  for(let i=0;i<3;i++){
    await p.mouse.wheel(0,-120)
    await p.waitForTimeout(55)
  }
  await p.waitForTimeout(380)
  await ready()
  assert.equal(images-before,1)
  for(let i=0;i<3;i++){
    await p.mouse.move(x,y)
    await p.mouse.down()
    await p.mouse.move(x+70,y+20,{steps:5})
    await p.mouse.up()
    await ready()
  }
  assert.equal(images-before,4)
  assert.equal(await p.locator('.amap-frame iframe').count(),0)
  assert.equal(tiles,initial)
  console.log('PASS 3 wheel events + 3 pans: 4 images, no embedded pages')
  await p.mouse.click(x+130,y+60)
  await p.waitForTimeout(1100)
  assert.equal(requests,0)
  await p.mouse.click(x+130,y+60,{button:'right'})
  assert.equal(requests,0)
  await p.getByText('搜索此处周边',{exact:true}).click()
  await p.locator('.map-hits button').first().click()
  assert.equal(requests,1)
  console.log('PASS no auto searches, one explicit context action')
  await p.locator('.sheet .vname').waitFor()
  await click('close')
  delayNext=true
  const slow=p.waitForRequest(r=>r.url().endsWith('/amap')&&r.postDataJSON().operation==='basemap')
  await click('amapMinus')
  await slow
  await click('amapPlus')
  await ready()
  const src=()=>p.locator('.amap-frame img:visible').getAttribute('src')
  const latest=await src()
  await p.waitForTimeout(900)
  assert.equal(await src(),latest)
  deny=true
  await click('amapMinus')
  await p.waitForSelector('.amap-frame iframe[data-target][src]')
  await p.waitForFunction(()=>document.querySelector('.amap-frame iframe[data-target]')?.style.opacity==='1')
  const failed=images
  await click('amapMinus')
  await p.waitForTimeout(550)
  assert.equal(images,failed)
  console.log('PASS stale response ignored, unavailable images fall back without repeated calls')
  await click('continuous')
  await p.fill('[name=sdkKey]','mockedKey')
  await p.fill('[name=sdkCode]','mockedCode')
  await p.click('.sheet [type=submit]')
  const f=p.frameLocator('iframe[src="./src/sdk.html"]')
  await f.locator('body[data-count]').waitFor()
  const expected=await p.evaluate(()=>{
    const [a,b]=stops(),start=point(a.p),end=point(b.p)
    const pts=[[start.x,start.y],[start.x,end.y],[end.x,end.y]]
    b.road={source:'高德',network:true,key:roadKey(start,end,b.mode),pts}
    mapPicker.render()
    return pts.map(([x,y])=>amapCoord({x,y}))
  })
  await f.locator('body[data-path]').waitFor()
  assert.equal(await p.locator('.amap-glass polyline').count(),0)
  for(let i=0;i<3;i++){await click('amapPlus');await click('amapMinus')}
  await p.waitForTimeout(250)
  assert.equal(loads,1)
  assert.ok(Number(await f.locator('body').getAttribute('data-count'))>=6)
  await p.mouse.move(x+110,y+75)
  const commands=await f.locator('body').getAttribute('data-count')
  await p.mouse.wheel(0,-110)
  await p.waitForFunction(()=>Math.abs(mapPicker.zoom-16.375)<1e-7&&Math.abs(amapCoord(currentCenter())[0]-116.481028)<.00001)
  await p.waitForTimeout(300)
  await p.mouse.move(x-95,y-60)
  await p.mouse.wheel(0,110)
  await p.waitForFunction(()=>Math.abs(mapPicker.zoom-14.625)<1e-7)
  assert.deepEqual(JSON.parse(await f.locator('body').getAttribute('data-path')),expected)
  assert.equal(await f.locator('body').getAttribute('data-draws'),'1')
  console.log('PASS native road coordinates unchanged across off-center fractional zoom in and out')
  // This covers a settled view. Edge can drop input immediately after a
  // synthetic wheel in a sandboxed frame, before either page gets pointerdown.
  await p.waitForTimeout(300)
  await p.mouse.move(x+118,y+75)
  await p.mouse.click(x+118,y+75,{delay:45})
  assert.equal(await f.locator('body').getAttribute('data-count'),commands)
  await p.locator('.sheet .vname').waitFor()
  assert.equal(await p.locator('.sheet .vname').innerText(),'测试咖啡')
  assert.equal(loads,1)
  console.log('PASS actual pointer input to SDK mock, camera synchronization and hotspot details')
  await click('close')
  await p.evaluate(()=>{
    const road=stops()[1].road
    const turn=fromAmap(116.481028,39.989643)
    Object.assign(road,{length:4200,len:12,alternatives:[{length:4500,len:14,pts:[road.pts[0],[turn.x,turn.y],road.pts[2]]}]})
    editRoad(1)
  })
  await f.locator('body[data-draws="3"]').waitFor()
  await p.waitForTimeout(350)
  await f.locator('body').click({position:{x:80,y:150}})
  await p.waitForFunction(()=>draft.road.length===4500)
  console.log('PASS SDK branch selection')
  assert.deepEqual(errors,[])
  console.log('PASS isolated JS SDK renderer, 6 zoom changes on 1 map instance')
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,650));process.exitCode=1})

