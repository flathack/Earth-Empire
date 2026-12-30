import {orderPacket} from '../web/protocol.js'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/mining'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU==='1'?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

async function check(profile,preset,lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(process.env.LITE?90000:45000)
  await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
  const active=profile==='AoC'&&preset===21
  const hint=lang==='de'?/Fortgeschrittener Bergbau/:/Advanced Mining/
  await page.addInitScript(()=>{
    window.WebSocket=class extends WebSocket{
      constructor(...args){super(...args);window.matchSocket=this}
    }
  })
  const errors=[]
  let game
  const snap=id=>page.screenshot({path:dir+'/'+profile+'-'+preset+'-'+lang+'-'+id+'.jpg',quality:94})
  const owner=()=>game?.players[0]
  const workers=()=>game?.entities.filter(e=>e.owner===0&&e.type==='villager')
  let seq=0
  const send=cmd=>page.evaluate(packet=>window.matchSocket.send(JSON.stringify(packet)),orderPacket(0,game.tick,++seq,cmd))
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
    if(packet.type==='welcome')seq=packet.lastSeq
    if(packet.type==='error')errors.push(packet.message)
    if(packet.type==='state')game=packet.game
  }))
  try{
    await page.goto(origin+'/?room=Mining'+Date.now()+'&lang='+lang+(process.env.LITE?'&lite=1&fps=2':''))
    await page.locator('#room').filter({hasText:'Mining'}).click()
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
    assert.equal(game.settings.profile,profile)
    assert.equal(game.harvest,2)
    assert.equal(game.players[1],null)
    await page.click('#heritage-open')
    assert.equal(await page.isVisible('#heritage-mining'),active)
    if(active)assert.match(await page.innerText('#heritage-mining'),hint)
    await page.click('#heritage-close')
    for(const n of [1,2,3,4,5]){
      const title=await page.locator('#stock span:nth-child('+n+')').getAttribute('title')
      assert.equal(hint.test(title),active&&n!==2)
    }
    const town=game.entities.find(e=>e.owner===0&&e.type==='town')
    for(let i=0;i<4;i++)await send({type:'train',kind:'villager',ids:[town.id]})
    await wait(()=>workers().length===8)
    const limit=active?7:6
    const target=game.entities.find(e=>e.type==='berries').id
    const ids=workers().map(w=>w.id)
    const assigned=()=>workers().filter(w=>w.order?.target===target).length
    await send({type:'gather',target,ids:ids.slice(0,limit)})
    await wait(()=>assigned()===limit)
    await send({type:'gather',target,ids:[ids[limit]]})
    await page.locator('#notice').filter({hasText:lang==='de'?'Höchstens '+limit:'Up to '+limit}).waitFor({timeout:5000})
    assert.equal(errors.shift(),'gatherFull')
    assert.equal(assigned(),limit)
    game=undefined
    await page.reload()
    await wait(()=>owner()?.civilization?.preset===preset)
    assert.equal(assigned(),limit)
    assert.deepEqual(errors,[])
    console.log(profile,preset,lang,limit,'workers, rejection and reload passed')
  }catch(error){
    console.error(errors,game?.tick)
    await snap('error')
    throw error
  }finally{await page.close()}
}
try{
  for(const [profile,lang] of [['AoC','de'],['EE','en'],['AoC','en']])await check(profile,21,lang)
}finally{await browser.close()}
