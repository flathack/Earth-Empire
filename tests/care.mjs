// Exercise a real server healing pulse after a skirmish between two seats.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {installPilot} from './helpers/orders.js'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.GPU?['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
    ['--enable-unsafe-swiftshader','--disable-gpu-compositing']})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
async function battle(profile){
  const url=origin+'/?room=care-'+profile+'-'+Date.now()+'&startEpoch=5&profile='+profile
  const views=[],errors=[],pages=[]
  async function until(predicate,label){
    for(let i=0;i<600;i++){
      assert.deepEqual(errors,[])
      if(predicate())return
      await delay(50)
    }
    throw Error(profile+' timeout '+label)
  }
  for(const seat of [0,1]){
    const page=await browser.newPage()
    pages.push(page)
    await page.addInitScript(installPilot)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='state')views[seat]=packet.game
      if(packet.type==='error')errors.push(packet.message)
    }))
    await page.goto(url)
    await until(()=>views[seat],'join')
  }
  const workers=seat=>views[seat].entities.filter(e=>e.owner===seat&&e.type==='villager').map(e=>e.id)
  const [patient,...crew]=workers(0),[enemy]=workers(1)
  const entity=(seat,id)=>views[seat].entities.find(e=>e.id===id)
  const citizen=()=>entity(0,patient)
  const send=(seat,...orders)=>pages[seat].evaluate(batch=>window.play(batch),orders)
  const move=(id,x,z)=>({type:'move',ids:[id],x,z})
  await send(0,{type:'build',kind:'hospital',ids:crew,x:-10.125,z:8.25},move(patient,-7.5,8.25))
  await send(1,move(enemy,-6.5,8.25))
  await until(()=>views[0].entities.some(e=>e.type==='hospital'&&!e.buildLeft)&&
    entity(1,patient)&&!entity(1,enemy).order&&!citizen().order,'ready')
  const full=citizen().hp
  // Retreat on the attacker's first report of damage. The two clients may
  // receive the same server tick at different wall-clock times.
  const strike=views[1].tick
  await send(1,{type:'attack',ids:[enemy],target:patient})
  await until(()=>views[1].tick>strike&&entity(1,patient)?.hp<full,'first wound')
  await send(1,move(enemy,2,-8))
  await until(()=>entity(1,enemy).order?.type==='move','retreat')
  const retreat=views[1].tick
  await until(()=>views[0].tick>=retreat&&citizen()?.hp<full,'wound after retreat')
  const start=views[0].tick,hp=citizen().hp
  assert.ok(hp>0&&hp<full)
  await until(()=>views[0].tick>=start+21,'healing')
  const pulses=Math.floor(views[0].tick/10)-Math.floor(start/10)
  assert.equal(citizen().hp,Math.min(full,hp+3*pulses))
  console.log(profile,'HP',hp,'→',citizen().hp,'in',pulses,'pulses')
  for(const page of pages)await page.close()
}
try{
  for(const profile of ['EE','AoC'])await battle(profile)
}finally{await browser.close()}
