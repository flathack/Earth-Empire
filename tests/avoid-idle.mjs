import {chromium} from 'playwright'
import {installPilot} from './helpers/orders.js'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
try{
  for(const profile of ['EE','AoC']){
    const page=await browser.newPage()
    const errors=[]
    let game
    await page.addInitScript(installPilot)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type==='state')game=packet.game
    }))
    await page.goto(origin+'/?room=idle-'+profile+'-'+Date.now()+'&profile='+profile)
    await page.waitForFunction(()=>window.pilotReady)
    assert.equal(game.settings.profile,profile)
    const [walker,stationary]=game.entities.filter(e=>e.type==='villager'&&e.owner===0)
    const {x,z}=stationary
    const current=id=>game.entities.find(e=>e.id===id)
    const stopped=()=>{
      const u=current(walker.id)
      return !u.order&&u.x!==walker.x
    }
    await page.evaluate(cmd=>window.play([cmd]),{type:'move',ids:[walker.id],x,z})
    const deadline=Date.now()+10000
    while(!stopped()){
      assert.deepEqual(errors,[])
      assert.ok(Date.now()<deadline,'occupied destination did not stop the march')
      await page.waitForTimeout(50)
    }
    const last=current(walker.id)
    const distance=Math.hypot(last.x-x,last.z-z)
    assert.ok(distance>=.7&&distance<1.16)
    await page.reload()
    await page.waitForFunction(()=>window.pilotReady)
    const restored=current(walker.id),idle=current(stationary.id)
    assert.deepEqual([restored.x,restored.z,idle.x,idle.z],[last.x,last.z,x,z])
    assert.ok(!restored.order)
    assert.deepEqual(errors,[])
    console.log(profile,'stopped and resumed at distance',distance)
    await page.close()
  }
}finally{await browser.close()}
