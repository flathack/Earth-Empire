import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/wonders'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[],games=[]
const profile=process.env.PROFILE==='EE'?'EE':'AoC'
const kind=profile==='EE'?'alexandria':'babel'
const url=origin+'/?room=wonder-'+Date.now()+'&profile='+profile+'&startEpoch=14&stock=deathmatch&wonderTarget=1&wonderSeconds=60'
async function join(i){
  const p=await browser.newPage({viewport:{width:1280,height:800}})
  p.setDefaultTimeout(15000)
  await p.addInitScript(lang=>localStorage.setItem('language',lang),i?'en':'de')
  p.on('pageerror',err=>errors.push(err.message))
  p.on('websocket',s=>s.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='state')games[i]=packet.game
    if(packet.type==='error')errors.push(packet.message)
  }))
  await p.goto(url)
  await p.locator('#status').getByText(/online/).waitFor()
  return p
}
const a=await join(0)
const snap=name=>a.screenshot({path:dir+'/'+profile+'-'+name+'.jpg',quality:92})
const site=()=>games[0]?.entities.find(e=>e.type===kind)
async function until(test,ms=12000){
  const deadline=Date.now()+ms
  while(!test()){
    assert.deepEqual(errors,[])
    if(Date.now()>deadline)throw Error('Timeout '+test+' '+JSON.stringify(site()))
    await a.waitForTimeout(100)
  }
}
try{
  const b=await join(1)
  await a.mouse.move(510,330)
  await a.mouse.down()
  await a.mouse.move(650,398,{steps:6})
  await a.mouse.up()
  await a.click('[data-command=wonders]')
  assert.equal(await a.locator('[data-wonder]').count(),6)
  await snap('picker')
  await a.click('[data-wonder='+kind+']')
  await a.locator('#map').click({position:{x:45,y:103}})
  await a.waitForTimeout(500)
  await a.mouse.click(640,400)
  await until(()=>site())
  const {x,z}=site()
  assert.ok(!Number.isInteger(x)&&!Number.isInteger(z))
  console.log('Site',x,z,site().buildLeft)
  await until(()=>site().buildLeft<900,110000)
  await snap('construction')
  await until(()=>site().buildLeft===0,120000)
  await a.locator('#wonder-clock').waitFor()
  await b.locator('#wonder-clock').getByText(/Wonder victory/).waitFor()
  assert.ok(!games[1].entities.some(e=>e.type===kind))
  assert.equal(site().maxHp,3500)
  if(kind==='alexandria'){
    assert.ok(games[0].entities.some(e=>e.owner===1&&e.type==='town'&&e.wonderContact&&!e.queue))
    assert.ok(!games[0].entities.some(e=>e.owner===1&&e.type==='villager'))
  }
  const fps=await a.evaluate(async()=>{
    const frame=()=>new Promise(requestAnimationFrame)
    const start=await frame()
    for(let i=1;i<60;i++)await frame()
    return (60000/(await frame()-start)).toFixed(1)
  })
  await snap('completed')
  console.log('Clock running',games[0].tick,fps,'FPS')
  const elapsed=games[0].wonderClocks[0].elapsed
  await a.reload()
  await a.locator('#wonder-clock').waitFor()
  await until(()=>games[0].wonderClocks[0]?.elapsed>elapsed)
  assert.deepEqual([site().x,site().z],[x,z])
  await until(()=>games.every(g=>g.winner===0&&g.wonderVictory),75000)
  await b.locator('#notice').getByText(/Wonder victory/).waitFor()
  await snap('victory')
  assert.deepEqual(errors,[])
  console.log('Two clients after reconnect',games[0].tick,games[0].wonderClocks)
}catch(e){
  await snap('error')
  console.log(errors)
  throw e
}finally{await browser.close()}
