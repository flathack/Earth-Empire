import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const dir='build/forts'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[],games=[],sockets=[]
const connectTimeout=process.env.LITE?90000:30000
const profile=process.env.PROFILE==='EE'?'EE':'AoC'
const kind='wall'
const url=origin+'/?room=forts-'+profile+'-'+Date.now()+'&profile='+profile+'&startEpoch=14&stock=deathmatch'+(process.env.LITE?'&lite=1&fps=2':'')
async function join(i){
  const p=await browser.newPage({viewport:{width:1280,height:800}})
  p.setDefaultTimeout(30000)
  await p.addInitScript(lang=>localStorage.setItem('language',lang),i===0?(profile==='EE'?'de':'en'):(profile==='EE'?'en':'de'))
  p.on('pageerror',err=>errors.push(err.message))
  p.on('websocket',s=>{
    sockets[i]=(sockets[i]??0)+1
    const generation=sockets[i]
    s.on('framereceived',({payload})=>{
      if(generation!==sockets[i])return
      const packet=JSON.parse(payload)
      if(packet.type==='state')games[i]=packet.game
      if(packet.type==='error')errors.push(packet.message)
    })
  })
  // The second client checks live visibility via WebSocket. Keep both
  // connections active but leave CPU rendering time for the captured view.
  await p.goto(i&&process.env.LITE?url.replace('fps=2','fps=0.25'):url)
  await p.locator('#status').getByText(/online/).waitFor({timeout:connectTimeout})
  return p
}
const a=await join(0)
const snap=name=>a.screenshot({path:dir+'/'+profile+'-'+name+'.jpg',quality:92,timeout:connectTimeout})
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
  await join(1)
  await until(()=>games[0]?.forts===4&&games[1]?.forts===4)
  await a.mouse.move(510,330)
  await a.mouse.down()
  await a.mouse.move(650,398,{steps:3})
  await a.mouse.up()
  await a.click('[data-command=forts]')
  assert.equal(await a.locator('[data-fort]').count(),3)
  await snap('picker')
  await a.click('[data-fort=wall]')
  await a.locator('#map').click({position:{x:45,y:103}})
  await a.waitForTimeout(500)
  await a.mouse.move(640,400)
  await a.mouse.down()
  await a.mouse.move(818,400,{steps:4})
  await snap('preview')
  await a.mouse.up()
  await until(()=>site())
  const walls=g=>g.entities.filter(e=>e.type==='wall')
  const points=walls(games[0]).map(e=>[e.x,e.z])
  console.log(profile,points)
  assert.equal(points.length,5)
  assert.equal(walls(games[1]).length,0)
  await until(()=>walls(games[0]).every(e=>!e.buildLeft),60000)
  for(const [type,x,y] of [['gate',550,400],['tower',650,500]]){
    await a.click('[data-command=forts]')
    await a.click('[data-fort='+type+']')
    await a.mouse.click(x,y)
    await until(()=>games[0].entities.some(e=>e.type===type&&!e.buildLeft),60000)
    assert.ok(!games[1].entities.some(e=>e.type===type))
  }
  const center=walls(games[0])[2]
  const beforeGate=games[0].players[0]
  const convert=a.locator('[data-command=openGate]')
  await a.mouse.click(818,400)
  await convert.waitFor({timeout:connectTimeout})
  assert.ok(await convert.isDisabled())
  assert.match(await convert.getAttribute('title'),profile==='EE'?/fünf fertigen/:/five completed/)
  await convert.hover()
  await a.locator('#action-help').getByText(/fünf fertigen|five completed/).waitFor({timeout:connectTimeout})
  await snap('end')
  await a.mouse.click(729,400)
  await a.locator('[data-command=openGate]:enabled').waitFor({timeout:connectTimeout})
  assert.match(await convert.textContent(),profile==='EE'?/kostenlos/:/free/)
  await convert.click()
  await until(()=>games[0].entities.some(e=>e.id===center.id&&e.type==='gate'))
  const converted=games[0].entities.find(e=>e.id===center.id)
  assert.deepEqual([converted.x,converted.z,converted.buildLeft],[center.x,center.z,0])
  for(const key of ['wood','stone'])assert.equal(games[0].players[0][key],beforeGate[key])
  assert.equal(walls(games[0]).length,4)
  assert.equal(games[0].entities.filter(e=>e.type==='gate').length,2)
  await snap('converted')
  await a.click('#sight-mode')
  await a.click('#sight-mode')
  await a.locator('#sight-mode[data-mode=solid]').waitFor()
  await snap('built')
  await a.mouse.move(640,400)
  await a.mouse.wheel(0,-1000)
  await a.waitForTimeout(300)
  await snap('near')
  await a.mouse.wheel(0,1400)
  await a.waitForTimeout(300)
  await snap('strategic')
  const forts=g=>g.entities.filter(e=>['wall','gate','tower'].includes(e.type))
    .map(({id,type,owner,x,z,buildLeft})=>({id,type,owner,x,z,buildLeft}))
  const saved=forts(games[0]),before=games[0].tick
  // Invalidate the previous socket before navigation, including in-flight frames.
  sockets[0]++
  games[0]=null
  await a.reload({waitUntil:'domcontentloaded',timeout:connectTimeout})
  await until(()=>games[0]?.tick>before&&games[1]?.tick>before,connectTimeout)
  await a.locator('#status').getByText(/2\/2 online/).waitFor({timeout:connectTimeout})
  assert.deepEqual(forts(games[0]),saved)
  assert.deepEqual(forts(games[1]),[])
  if(!process.env.LITE){
    const fps=await a.evaluate(async()=>{
      const frame=()=>new Promise(requestAnimationFrame)
      const start=await frame()
      for(let i=1;i<60;i++)await frame()
      return (60000/(await frame()-start)).toFixed(1)
    })
    console.log('FPS',fps)
  }
  await snap('complete')
  assert.deepEqual(errors,[])
} catch(error){
  console.log(errors)
  await snap('error').catch(e=>console.error('Diagnostic screenshot failed',e.message))
  throw error
} finally {await browser.close()}
