import {gunzipSync} from 'node:zlib'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {terrainHeight} from '../web/terrain-rules.js'

// Build two neighbouring continental buildings by mouse in a real two-player
// room. The second click first hits the enlarged footprint of the first.
const origin=process.env.EARTH_URL||'http://127.0.0.1:8081'
const profile=process.env.PROFILE||'EE'
const kind=process.env.HALL??(process.env.BARRACKS?'barracks':'house')
const tag=kind==='house'?1:2
const room=kind+'-'+profile+'-'+Date.now()
const url=origin+'/?room='+room+'&profile='+profile+'&stock=deathmatch&speed=2&count=2&frameProbe=1&mapType=generated&terrainKind=3&mapSize=8&startEpoch='+(kind==='siege'?4:3)+'&seed=42'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const errors=[],orders=[],rejected=[]
const sites=g=>g.entities.filter(e=>e.type===kind&&e.owner===0&&e.id!==2)
async function wait(fn,label){
  const deadline=Date.now()+60000
  while(!fn()){
    assert.deepEqual(errors,[])
    if(Date.now()>deadline)throw Error('Timeout '+label+' '+JSON.stringify({orders,rejected}))
    await new Promise(resolve=>setTimeout(resolve,100))
  }
}
async function join(){
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const client={page}
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',socket=>{
    client.socket=socket
    socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload).toString())
      if(packet.type==='error')(packet.message==='occupied'?rejected:errors).push(packet.message)
      if(packet.type==='state'&&client.socket===socket){client.game=packet.game;client.source=socket}
    })
    socket.on('framesent',({payload})=>{
      const {cmd}=JSON.parse(payload)
      if(cmd?.type==='build')orders.push(cmd)
    })
  })
  await page.goto(url)
  await wait(()=>client.game?.tick>0,'first state')
  assert.equal(client.game.housing,8)
  return client
}
try{
  await mkdir('build/continental',{recursive:true})
  const host=await join(),guest=await join(),{page}=host
  await page.bringToFront()
  const snap=name=>page.screenshot({path:'build/continental/'+profile+'-'+kind+'-'+name+'.jpg',quality:94})
  await page.locator('#idle').click()
  for(let i=0;i<3;i++)await page.locator('#idle').click({modifiers:['Shift']})
  await page.locator('button[data-command="'+kind+'"]').click()
  await page.mouse.move(960,535)
  await page.mouse.wheel(0,700)
  await page.waitForTimeout(500)
  const {settings}=host.game
  const project=points=>page.evaluate(async points=>{
    const {Scene,Vector3}=await import('three')
    const old=Scene.prototype.onAfterRender
    return new Promise(resolve=>{
      Scene.prototype.onAfterRender=function(renderer,scene,camera){
        old.call(this,renderer,scene,camera)
        if(renderer.getRenderTarget()||!camera.isPerspectiveCamera)return
        Scene.prototype.onAfterRender=old
        resolve(points.map(p=>{
          const v=new Vector3(...p).project(camera)
          return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2]
        }))
      }
    })
  },points)
  const at=(x,z)=>project([[x,terrainHeight(settings,x,z),z]]).then(([p])=>p)
  // Choose free sites from the player's own view with the shared Rust check.
  const {checkSite}=await import('../web/construction.js')
  const check=(x,z)=>{
    const g=host.game
    return checkSite(g.entities,0,kind,{x,z},g.settings,Infinity,g.aviation,g.wonders,g.housing).error
  }
  const inside=([u,v])=>u>250&&u<1670&&v>160&&v<760
  const town=host.game.entities.find(e=>e.type==='town'||e.type==='settlement'||e.type==='capital')??host.game.entities.find(e=>e.owner===0)
  // Leave room for the 35 cm between a projected pixel and its ground point.
  const free=(x,z)=>[[0,0],[.4,0],[-.4,0],[0,.4],[0,-.4]].every(([u,v])=>!check(x+u,z+v))
  async function pick(){
    for(let r=9;r<40;r+=1.5)for(let i=0;i<24;i++){
      const x=town.x+r*Math.cos(i*Math.PI/12)+.137,z=town.z+r*Math.sin(i*Math.PI/12)+.291
      if(free(x,z)&&inside(await at(x,z)))return [x,z]
    }
    throw Error('no free site in view')
  }
  const [x,z]=await pick()
  const start=await at(x,z)
  await page.mouse.move(...start)
  await page.waitForTimeout(300)
  await snap('preview')
  await page.mouse.click(...start)
  await wait(()=>sites(host.game).length===1,'foundation')
  const site=sites(host.game)[0]
  assert.equal(site.housing,tag)
  assert.ok(Math.hypot(site.x-x,site.z-z)<.35,JSON.stringify([site.x,site.z,x,z]))
  assert.ok(site.x%1!==0&&site.z%1!==0,'site snapped to a grid')
  await snap('foundation')
  // Six metres apart leaves a gap only for the compact models.
  assert.equal(check(site.x+6,site.z),'occupied')
  const build=page.locator('button[data-command="'+kind+'"]')
  if(await build.isVisible())await build.click()
  const near=await at(site.x+6,site.z)
  await page.mouse.move(...near)
  await page.waitForTimeout(300)
  await snap('blocked')
  const wood=host.game.players[0].wood
  await page.mouse.click(...near)
  // The client paints the preview red. The server has the final say.
  await wait(()=>rejected.length===1,'server rejection')
  await page.waitForTimeout(300)
  assert.equal(sites(host.game).length,1)
  assert.equal(host.game.players[0].wood,wood)
  if(await build.isVisible())await build.click()
  const second=await at(...await pick())
  await page.mouse.move(...second)
  await page.waitForTimeout(300)
  await page.mouse.click(...second)
  await wait(()=>sites(host.game).length===2,'second foundation')
  assert.equal(rejected.length,1)
  await wait(()=>sites(host.game).every(e=>!e.buildLeft),'construction')
  assert.ok(sites(host.game).every(e=>e.housing===tag))
  assert.equal(guest.game.entities.filter(e=>e.type===kind&&e.owner===0).length,0,'fog leaked a building')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  if(kind==='granary'){
    await page.mouse.click(...await at(site.x,site.z))
    await page.locator('#info').filter({hasText:/0[/]8 · 10[.,]25–13[.,]5 m/}).waitFor({timeout:5000})
  }
  if(kind==='hospital'){
    await page.mouse.click(...await at(site.x,site.z))
    await page.locator('#info').filter({hasText:/\b8 m\b/}).waitFor({timeout:5000})
  }
  const recruit=kind==='stable'?'horseman':kind==='siege'?'ram':null
  const trained=()=>host.game.entities.find(e=>e.owner===0&&e.unit===recruit)
  if(recruit){
    await page.mouse.click(...await at(site.x,site.z))
    await page.locator('#actions [data-unit="'+recruit+'"][data-command=soldier]').click({timeout:5000})
    await wait(trained,'recruitment')
    const unit=trained()
    assert.ok(Math.hypot(unit.x-site.x,unit.z-site.z)>=6)
    assert.ok(!guest.game.entities.some(e=>e.id===unit.id),'fog leaked recruit')
  }
  await snap('complete')
  if(kind==='granary'){
    await page.locator('#idle').click()
    await page.locator('button[data-command="farm"]').click()
    const g=host.game
    let pos
    for(let i=0;i<32;i++){
      const angle=Math.PI/2+i*Math.PI/16
      const x=site.x+12.5*Math.cos(angle),z=site.z+12.5*Math.sin(angle)
      const check=checkSite(g.entities,0,'farm',{x,z},g.settings,Infinity,g.aviation,g.wonders,g.housing)
      if(check.granary?.id===site.id&&inside(await at(x,z))){
        pos=await at(x,z)
        break
      }
    }
    assert.ok(pos,'free field visible')
    await page.mouse.move(...pos)
    await page.waitForTimeout(300)
    await snap('field-preview')
    await page.mouse.click(...pos)
    const field=()=>host.game.entities.find(e=>e.granary===site.id)
    await wait(()=>field()?.hp&&!field().buildLeft,'finished field')
    await page.keyboard.press('Escape')
    await page.mouse.click(...await at(site.x,site.z))
    await page.locator('#info').filter({hasText:/1[/]8 · 10[.,]25–13[.,]5 m/}).waitFor({timeout:5000})
    await snap('field')
    assert.equal(field().housing,1)
    const food=host.game.players[0].food
    await wait(()=>host.game.players[0].food>food,'grain delivered to granary')
  }
  if(kind==='settlement'){
    const base=()=>host.game.entities.find(e=>e.id===town.id)
    assert.equal(base().housing,2)
    await page.keyboard.press('Space')
    const train=page.locator('button[data-command="villager"]')
    await train.waitFor({timeout:5000})
    for(let i=0;i<6;i++)await train.click()
    await wait(()=>host.game.entities.filter(e=>e.type==='villager'&&e.owner===0).length===10,'ten citizens')
    await page.locator('#idle').click()
    for(let i=1;i<10;i++)await page.locator('#idle').click({modifiers:['Shift']})
    await page.locator('button[data-command="populate"]').click()
    await page.mouse.click(...await at(town.x,town.z))
    await wait(()=>base()?.type==='capital','capital')
    assert.deepEqual([base().staff,base().housing,base().x,base().z],[15,2,town.x,town.z])
    await page.keyboard.press('Space')
    await page.locator('#info').filter({hasText:'15/50'}).waitFor({timeout:5000})
    await page.waitForTimeout(300)
    await snap('capital')
  }
  const fps=await page.locator('#world').evaluate(canvas=>new Promise(resolve=>{
    let frames=0
    const begin=performance.now()
    canvas.addEventListener('earth-render',function frame(){
      if(++frames<90)return
      canvas.removeEventListener('earth-render',frame)
      resolve(90000/(performance.now()-begin))
    })
  }))
  console.log('Full HD',fps.toFixed(1),'FPS')
  const {tick}=host.game,ids=sites(host.game).map(e=>e.id),previous=host.source
  await page.reload()
  await wait(()=>host.source!==previous&&host.game.tick>tick,'reconnect')
  assert.equal(host.game.housing,8)
  if(recruit)assert.ok(trained(),'lost recruit on reconnect')
  assert.deepEqual(sites(host.game).map(e=>[e.id,e.housing]),ids.map(id=>[id,tag]))
  if(kind==='settlement')assert.ok(host.game.entities.some(e=>e.id===town.id&&e.type==='capital'&&e.housing===2&&e.staff===15))
  if(kind==='granary')assert.ok(host.game.entities.some(e=>e.granary===site.id&&e.housing===1&&!e.buildLeft))
  assert.deepEqual(errors,[])
  console.log(browser.version(),room,'free placement, spacing, fog and reconnect passed',orders)
}finally{await browser.close()}
