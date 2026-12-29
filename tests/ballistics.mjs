import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {installPilot} from './helpers/orders.js'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
const dir='build/ballistics'
await mkdir(dir,{recursive:true})

async function run(profile){
  const room='shell-'+profile+'-'+Date.now()
  const url=(process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?room='+room+
    '&profile='+profile+'&stock=deathmatch&startEpoch=10'
  const pages=[],views=[],errors=[],history=[[],[]]
  for(const seat of [0,1]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    pages.push(page)
    page.on('pageerror',err=>errors.push(err.message))
    await page.addInitScript(installPilot)
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type!=='state')return
      const state=views[seat]=packet.game
      if(state.projectiles)errors.push('private projectile queue')
      const gun=state.entities.find(e=>e.unit==='trench-mortar')
      const target=state.entities.find(e=>e.owner===1&&e.unit==='doughboy')
      if(gun&&target)history[seat].push({tick:state.tick,shot:gun.shot,hp:target.hp})
    }))
    await page.goto(url)
    await page.locator('#status').getByText(/online/).waitFor()
    await page.locator('#map').click({position:{x:86,y:86}})
  }
  async function wait(condition){
    const limit=Date.now()+35000
    while(!condition()){
      assert.deepEqual(errors,[])
      if(Date.now()>limit)throw Error('Timeout '+condition+' '+JSON.stringify(
        views.map(v=>[v.tick,v.entities.filter(e=>e.unit).map(e=>[e.id,e.unit,e.x,e.z])])))
      await pages[0].waitForTimeout(20)
    }
  }
  const order=(seat,unit,cmd)=>pages[seat].evaluate(c=>window.play([c]),{...cmd,ids:[unit.id]})
  await wait(()=>views[0]&&views[1])
  const target=views[1].entities.find(e=>e.owner===1&&e.unit==='doughboy')
  await order(0,views[0].entities.find(e=>e.owner===0&&e.type==='barracks'),{type:'train',kind:'trench-mortar'})
  await order(1,target,{type:'move',x:0,z:-4.6})
  const mortar=()=>views[0].entities.find(e=>e.unit==='trench-mortar')
  await wait(()=>mortar())
  await order(0,mortar(),{type:'move',x:0,z:4.6})
  await wait(()=>!mortar().order&&views[0].entities.some(e=>e.id===target.id))
  const screenshot=phase=>pages[0].screenshot({path:dir+'/'+profile+'-'+phase+'.jpg',quality:90})
  await screenshot('before')
  await order(0,mortar(),{type:'attack',target:target.id})
  await wait(()=>history[0].some(r=>r.shot))
  await pages[0].waitForTimeout(165)
  await screenshot('flight')
  await wait(()=>history.every(rows=>rows.some(r=>r.hp<target.hp)))
  await screenshot('impact')
  for(const rows of history){
    const launch=rows.find(r=>r.shot)
    assert.equal(launch.shot.flight,5)
    assert.equal(launch.hp,target.hp)
    const impact=rows.find(r=>r.hp<target.hp)
    assert.equal(impact.tick-launch.tick,5)
    assert.equal(target.hp-impact.hp,90)
  }
  const hardware=await pages[0].evaluate(async()=>{
    const gl=document.querySelector('#world').getContext('webgl2')
    const stamps=[]
    while(stamps.length<31)stamps.push(await new Promise(requestAnimationFrame))
    return {gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      fps:Math.round(30000/(stamps[30]-stamps[0]))}
  })
  console.log(profile,browser.version(),hardware,history[0].find(r=>r.shot),history[0].find(r=>r.hp<target.hp))
  assert.deepEqual(errors,[])
  for(const p of pages)await p.close()
}
try{
  for(const profile of ['EE','AoC'])await run(profile)
}finally{await browser.close()}
