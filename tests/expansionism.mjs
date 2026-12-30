import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/expansionism'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU==='1'?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

async function check(profile,preset,lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(process.env.LITE?90000:45000)
  await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
  const active=profile==='AoC'&&preset===19
  const hint=lang==='de'?/Expansionismus/:/Expansionism/
  const errors=[]
  let game
  const snap=id=>page.screenshot({path:dir+'/'+profile+'-'+preset+'-'+lang+'-'+id+'.jpg',quality:94})
  const owner=()=>game?.players[0]
  const workers=()=>game?.entities.filter(e=>e.owner===0&&e.type==='villager')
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
    await page.goto(origin+'/?room=Expansion'+Date.now()+'&lang='+lang+(process.env.LITE?'&lite=1&fps=2':''))
    await page.locator('#room').filter({hasText:'Expansion'}).click()
    await page.selectOption('#lobby [name=profile]',profile)
    await page.selectOption('#lobby [name=startEpoch]','1')
    await page.selectOption('#lobby [name=stock]','river')
    await page.selectOption('#lobby [name=difficulty]','easy')
    await page.selectOption('#lobby [name=speed]','2')
    await page.click('#solo-pick')
    await page.selectOption('#civ-presets',String(preset))
    const note=await page.innerText('#civ-note')
    assert.equal(hint.test(note),active)
    if(active)await snap('choice')
    await page.click('#civ-apply')
    await page.click('#solo-civ-choices [data-seat="1"]')
    await page.selectOption('#civ-presets','2')
    assert.doesNotMatch(await page.innerText('#civ-note'),hint)
    await page.click('#civ-apply')
    await page.click('#solo')
    await page.waitForURL(/solo=1/)
    await page.locator('#heritage-open').waitFor()
    await wait(()=>owner()?.civilization?.preset===preset)
    assert.equal(game.construction===3,active)
    await page.click('#heritage-open')
    assert.equal(await page.isVisible('#heritage-expansion'),active)
    if(active)assert.match(await page.innerText('#heritage-expansion'),hint)
    await page.click('#heritage-close')
    const stage=active?'town':'settlement'
    const site=()=>game?.entities.find(e=>e.owner===0&&e.type===stage&&e.buildTotal)
    await page.mouse.move(490,290)
    await page.mouse.down()
    await page.mouse.move(670,405,{steps:6})
    await page.mouse.up()
    const action=page.locator('#actions [data-command='+stage+']')
    await action.waitFor({timeout:5000})
    assert.match(await action.innerText(),/100/)
    const before=owner().wood
    await action.click()
    await page.mouse.move(280,399)
    await page.waitForTimeout(300)
    await snap('preview')
    await page.mouse.click(280,399)
    await wait(()=>site()?.buildLeft)
    const {id,x,z}=site()
    assert.equal(owner().wood,before-100)
    assert.equal(site().maxHp,active?4000:2000)
    await page.mouse.click(280,399)
    await wait(()=>!site().buildLeft)
    assert.equal(site().staff,active?5:0)
    assert.equal(workers().length,4)
    await page.mouse.click(280,399)
    await page.locator('#info').filter({hasText:active?'5/15':'0/5'}).waitFor({timeout:5000})
    await snap('site')
    if(active){
      await page.click('#actions [data-command=villager]',{timeout:5000})
      await wait(()=>workers().length===5)
    }
    game=undefined
    await page.reload()
    await wait(()=>site()?.id===id)
    assert.deepEqual([site().x,site().z],[x,z])
    assert.equal(site().staff,active?5:0)
    assert.deepEqual(errors,[])
    console.log(profile,preset,lang,stage,x,z,'built and reloaded')
  }catch(error){
    console.error(errors,game?.tick)
    await snap('failure')
    throw error
  }finally{await page.close()}
}
try{
  for(const [profile,lang] of [['AoC','de'],['EE','en'],['AoC','en']])await check(profile,19,lang)
}finally{await browser.close()}
