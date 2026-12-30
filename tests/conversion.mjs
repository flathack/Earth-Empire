import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
async function run(profile,emissaries=false){
  const url=origin+'/?room=conversion-'+profile+'-'+Date.now()+'&profile='+profile+'&stock=deathmatch'+(emissaries?'&lobby=1&civilizations=preset':'')
  const pages=[],views=[],errors=[],changes=[]
  let soldier
  for(const seat of [0,1]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    pages.push(page)
    await page.addInitScript(installPilot)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type!=='state')return
      const state=views[seat]=packet.game
      const contact=state.entities.find(e=>e.id===soldier?.id)
      if(contact?.owner===0&&!changes[seat])changes[seat]=state.tick
      if(state.entities.some(e=>e.owner>=0&&e.owner!==seat&&('order'in e||'power'in e||'queue'in e)))
        errors.push('private contact fields')
    }))
    await page.goto(emissaries&&seat?await pages[0].locator('#invite').inputValue():url)
    if(emissaries){
      await page.click('#civ-choices button')
      await page.selectOption('#civ-presets',seat?'2':'15')
      if(!seat)assert.match(await page.innerText('#civ-note'),/Gesandte|Emissaries/)
      await page.click('#civ-apply')
      await page.locator('#ready:enabled').waitFor()
      continue
    }
    await page.locator('#status').getByText(/online/).waitFor()
  }
  if(emissaries){
    for(const page of pages)await page.click('#ready')
    await pages[0].click('#start-match')
    for(const page of pages)await page.locator('#waiting').waitFor({state:'hidden'})
    await pages[0].click('#heritage-open')
    assert.match(await pages[0].innerText('#heritage-emissaries'),/Gesandte|Emissaries/)
    await pages[0].click('#heritage-close')
  }
  async function wait(condition){
    const limit=Date.now()+36000
    while(!condition()){
      assert.deepEqual(errors,[])
      if(Date.now()>limit)throw Error('Timeout '+condition)
      await pages[0].waitForTimeout(50)
    }
  }
  const act=(seat,unit,cmd)=>pages[seat].evaluate(c=>window.play([c]),{...cmd,ids:[unit.id]})
  await wait(()=>views[0]&&views[1])
  const find=(seat,type)=>views[seat].entities.find(e=>e.type===type&&e.owner===seat)
  soldier=find(1,'soldier')
  await act(0,find(0,'villager'),{type:'build',kind:'temple',x:-10.125,z:8.25})
  await act(1,soldier,{type:'move',x:-4.8,z:8.25})
  // A second scout must retain sight after the converted soldier stops revealing terrain.
  await act(1,find(1,'villager'),{type:'move',x:-3,z:9.75})
  await wait(()=>find(0,'temple')?.buildLeft===0)
  await act(0,find(0,'temple'),{type:'train',kind:'priest'})
  const priest=()=>find(0,'priest')
  await wait(()=>priest()&&views[0].entities.some(e=>e.id===soldier.id))
  const spotted=()=>views[1].entities.some(e=>e.id===priest().id)
  assert.equal(spotted(),!emissaries)
  await act(0,priest(),{type:'convert',target:soldier.id})
  await wait(()=>priest().order?.type==='convert')
  assert.equal(spotted(),!emissaries)
  const due=views[0].tick+priest().order.left
  await wait(()=>changes[0]&&changes[1])
  for(const seat of [0,1]){
    assert.ok(changes[seat]>=due&&changes[seat]<=due+2)
    const converted=views[seat].entities.find(e=>e.id===soldier.id)
    assert.equal(converted.hp,soldier.hp)
    assert.equal(converted.owner,0)
    assert.equal('order'in converted,seat===0)
  }
  if(emissaries){
    assert.ok(!spotted())
    const {x,z}=priest()
    await act(1,find(1,'villager'),{type:'move',x:x+1.6,z})
    await wait(spotted)
    await act(1,find(1,'villager'),{type:'move',x:-3,z:9.75})
    await wait(()=>!spotted())
  }
  assert.deepEqual(errors,[])
  console.log(profile,emissaries?'emissaries':'standard','conversion due',due,'seen at',changes,'HP',soldier.hp)
  for(const page of pages)await page.close()
}
try{
  if(process.env.EMISSARIES)await run('AoC',true)
  else for(const profile of ['EE','AoC'])await run(profile)
}finally{
  await browser.close()
}
