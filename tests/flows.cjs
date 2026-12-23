// Run with the local server on port 8765, Playwright and Edge. No screenshots.
const { chromium } = require('playwright')
const assert=require('node:assert/strict')
const url='http://127.0.0.1:8765/'
async function run(){
  const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--disable-component-update','--disable-sync']})
  const errors=[]
  try{
    const shanghai={longitude:121.482,latitude:31.231,accuracy:25}
    const hangzhou={longitude:120.15,latitude:30.247,accuracy:28}
    const ctx=await browser.newContext({viewport:{width:1280,height:820},timezoneId:'Asia/Shanghai',locale:'zh-CN',
      permissions:['geolocation'],geolocation:shanghai})
    const page=await ctx.newPage()
    await page.route('**/plans',r=>r.fulfill({json:{revision:null}}))
    const fakeVault={}
    await page.route('**/credentials',r=>r.fulfill({json:Object.assign(fakeVault,r.request().postDataJSON())}))
    page.setDefaultTimeout(5000)
    page.on('pageerror',e=>{console.error(e.message,e.stack?.slice(0,320));errors.push(e.message)})
    page.on('console',e=>{if(e.type()==='error'&&!e.text().includes('Failed to load resource'))console.log(e.text().slice(0,150))})
    await page.route('https://**/*',r=>r.fulfill({contentType:'text/html',body:'<main>Map</main>'}))
    const l=s=>page.locator(s),click=k=>l('[data-act="'+k+'"]').first().click(),form=(k,v)=>l('.sheet [name="'+k+'"]').fill(v)
    const save=()=>l('.sheet button[type=submit]').click(),dismiss=()=>click('close')
    const ui=async s=>l(s).first().waitFor({state:'visible'})
    // maximumAge: 0 asks for a fresh reading for every watch.
    await page.goto(url)
    const total=()=>l('.total').innerText()
    const days=await l('.dates button').evaluateAll(bs=>bs.slice(0,3).map(b=>b.dataset.act))
    const checkRoute=async()=>{await ui('.amap-frame iframe[data-target],.amap-frame iframe:only-child');assert.equal(await l('.amap-view').inputValue(),'draft')}
    await click('leg:1')
    await click('mode:bike')
    await form('eta','11:55')
    await form('fee','6.50');await form('roadNote','东门集合');await save()
    assert.equal(await l('.endpoint').count(),0)
    assert.match(await l('.lineup').innerText(),/晚到 10 分钟/)
    assert.match(await total(),/152.5/)
    await page.reload()
    await click(days[1]);await click(days[0])
    await click('cat:eats')
    await l('.amap-pin.local').first().click();await l('.plusdeal').first().click()
    await form('amount','99');await form('note','无糖');await save()
    assert.equal(await l('.lineup .stop').count(),5)
    await click('budget');await form('budget','150');await save()
    assert.match(await total(),/超预算/)
    await l('.lineup .visit').last().click()
    await click('remove');await click('delete')
    console.log('PASS itinerary, deals, budget, routing, edits, conflict, persistence')
    for(const width of [1440,768,375,320]){
      await page.setViewportSize({width,height:760})
      await click('leg:1')
      await page.waitForTimeout(60)
      await checkRoute()
      const bounds=await l('.amap-frame iframe[data-target],.amap-frame iframe:only-child').boundingBox()
      assert.ok(bounds.width>=300&&bounds.height>=180,'embedded route has room beside editor')
      assert.ok(await l('.amap-head').evaluate(el=>el.scrollWidth<=el.clientWidth))

      await checkRoute()
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await dismiss()
      console.log('PASS viewport',width)
    }
    await page.addInitScript(()=>Object.defineProperty(navigator,'geolocation',{configurable:true,value:{watchPosition(ok,bad){setTimeout(()=>bad({code:1}),1);return 42},clearWatch(){}}}))
    await page.reload();await click('amapLocate');await ui('.geo-info [data-act=manual]')
    await page.waitForFunction(()=>document.querySelector('.geo-info').textContent.includes('权限'))
    await click('manual')
    await click('amapCenter')
    await ui('.geo-info')
    assert.match(await l('.geo-info').innerText(),/手动选点/)
    await click('geoClose')
    await click('new');await click('tab:road');await click('mark:from')
    await click('pickLocate')
    await page.waitForFunction(()=>document.querySelector('.geo-info').textContent.includes('权限'))
    await click('manual')
    await click('amapCenter')
    await ui('.geo-info [data-act=usegps]')
    await click('usegps')
    await checkRoute()
    assert.match(await l('[name=from] option:checked').innerText(),/我的位置/)
    await dismiss()
    // Repeated low-quality readings should yield the best one within a fixed time.
    await page.evaluate(()=>{
      Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
        watchPosition(ok){
          let i=0
          return setInterval(()=>{
            const accuracy=[900,190,500][Math.min(i++,2)]
            ok({coords:{longitude:121.48,latitude:31.23,accuracy}})
          },100)
        },
        clearWatch(id){clearInterval(id)}
      }})
    })
    await click('amapLocate')
    await page.waitForFunction(()=>document.querySelector('.geo-info').textContent.includes('190 米'),null,{timeout:4200})
    assert.match(await l('.geo-info').innerText(),/建议手动校准/)
    await click('geoClose')
    await page.evaluate(()=>{
      Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
        watchPosition(ok){
          window.late=()=>ok({coords:{longitude:120.15,latitude:30.247,accuracy:5}})
          return 83
        },
        clearWatch(){},
      }})
    })
    await click('amapLocate')
    await click('geoClose')
    await page.evaluate(()=>window.late())
    assert.equal(await l('.geo-info').isVisible(),false)
    assert.match(await l('#city-name').innerText(),/上海/)
    assert.equal(errors.length,0)
    console.log('PASS denied location, correction during editing, coarse accuracy, canceled callback, no page errors')
    const {pathToFileURL}=require('node:url')
    await page.goto(pathToFileURL(require('node:path').resolve(__dirname,'../index.html')).href)
    await click('city');await click('citygo:4')
    await ui('.amap-glass')

    assert.match(await l('#city-name').innerText(),/杭州/)
    assert.equal(errors.length,0)
    console.log('PASS direct file fallback outside Shanghai')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.stack?.slice(0,950));process.exitCode=1})
