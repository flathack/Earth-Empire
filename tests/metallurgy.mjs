import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/metallurgy'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU==='1'?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

async function check(profile,preset,lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(process.env.LITE?90000:45000)
  await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
  const active=profile==='AoC'&&preset===16
  const hint=lang==='de'?/Metallurgie/:/Metallurgy/
  const iron=lang==='de'?'Eisen':'Iron'
  const errors=[]
  let game
  const snap=id=>page.screenshot({path:dir+'/'+profile+'-'+preset+'-'+lang+'-'+id+'.jpg',quality:94})
  const owner=()=>game?.players[0]
  const temple=()=>game?.entities.find(e=>e.owner===0&&e.type==='temple')
  const stock=()=>[owner().food,owner().gold,owner().iron]
  const wait=async check=>{
    const limit=Date.now()+45000
    while(!check()){
      assert.deepEqual(errors,[])
      if(Date.now()>limit)throw Error('Missing state for '+check)
      await page.waitForTimeout(70)
    }
  }
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload).toString())
    if(packet.type==='error')errors.push(packet.message)
    if(packet.type==='state')game=packet.game
  }))
  try{
    await page.goto(origin+'/?room=Metals'+Date.now()+'&lang='+lang+(process.env.LITE?'&lite=1&fps=2':''))
    await page.locator('#room').filter({hasText:'Metals'}).click()
    await page.selectOption('#lobby [name=profile]',profile)
    await page.selectOption('#lobby [name=startEpoch]','4')
    await page.selectOption('#lobby [name=stock]','river')
    await page.selectOption('#lobby [name=difficulty]','easy')
    await page.click('#solo-pick')
    await page.selectOption('#civ-presets',String(preset))
    const note=await page.innerText('#civ-note')
    assert.equal(hint.test(note),active)
    if(active){
      assert.match(note,/1:1/)
      await snap('choice')
    }
    await page.click('#civ-apply')
    await page.click('#solo-civ-choices [data-seat="1"]')
    await page.selectOption('#civ-presets','2')
    assert.doesNotMatch(await page.innerText('#civ-note'),/Metallurg/)
    await page.click('#civ-apply')
    await page.click('#solo')
    await page.waitForURL(/solo=1/)
    await page.locator('#heritage-open').waitFor()
    await wait(()=>owner()?.civilization?.preset===preset)
    assert.equal(game.settings.profile,profile)
    assert.equal(owner().metallurgy===1,active)
    assert.deepEqual(stock(),[1200,500,650])
    await page.click('#heritage-open')
    await page.locator('#heritage[open]').waitFor()
    assert.equal(await page.isVisible('#heritage-metallurgy'),active)
    if(active)assert.match(await page.innerText('#heritage-metallurgy'),hint)
    await page.click('#heritage-close')
    for(const n of [4,5]){
      const title=await page.locator('#stock span:nth-child('+n+')').getAttribute('title')
      assert.equal(hint.test(title),active)
    }

    // Build on the river map using the same real selection gesture as town-production.
    await page.mouse.move(510,330)
    await page.mouse.down()
    await page.mouse.move(650,398,{steps:6})
    await page.mouse.up()
    await page.getByRole('button',{name:/^Temp(el|le) ·/}).click()
    await page.mouse.click(280,399)
    await wait(()=>temple()?.buildLeft===0)
    await page.mouse.click(280,399)
    const train='#actions [data-command=prophet]'
    const prophet=page.locator(train)
    await prophet.evaluate(b=>{b.click();b.click()})
    await wait(()=>owner().gold===100)
    assert.deepEqual(stock(),[800,100,650])
    if(active){
      await page.locator(train+'[data-metallurgy]:enabled').waitFor()
      const payment=await prophet.getAttribute('data-metallurgy')
      assert.ok(payment.includes('100 Gold')&&payment.includes('100 '+iron),payment)
      assert.match(await prophet.getAttribute('title'),hint)
      assert.ok((await prophet.getAttribute('aria-description')).includes(payment))
      await prophet.hover()
      await snap('payment')
      await prophet.click()
      await wait(()=>owner().gold===0)
      assert.deepEqual(stock(),[600,0,550])
      await page.locator(train+'[data-metallurgy*="200 '+iron+'"]').waitFor()
      // Refund the last queue entry, which used both metals. The first
      // prophet can finish while Chromium captures the previous frame.
      await page.locator('#production-queue [data-job=prophet] button').last().click()
      await wait(()=>owner().gold===100)
      assert.deepEqual(stock(),[800,100,650])
      game=undefined
      await page.reload()
      await page.locator('#heritage-open').waitFor()
      await wait(()=>owner()?.civilization?.preset===16)
      assert.equal(owner().metallurgy,1)
      assert.deepEqual(stock(),[800,100,650])
    }else{
      await page.locator(train+'[data-blocked=resources]:disabled').waitFor()
      assert.equal(await prophet.getAttribute('data-metallurgy'),null)
      assert.match(await prophet.getAttribute('title'),/100 Gold/)
    }
    assert.deepEqual(errors,[])
    console.log(profile,preset,lang,active?'mixed purchase, refund and reload passed':'ordinary gold shortage passed')
  }catch(error){
    await snap('failure').catch(()=>{})
    console.error(profile,preset,lang,errors,owner()&&stock())
    throw error
  }finally{await page.close()}
}

try{
  for(const [profile,preset,lang] of [['AoC',16,'de'],['AoC',16,'en'],['EE',16,'de'],['AoC',15,'en']])
    await check(profile,preset,lang)
}finally{await browser.close()}
