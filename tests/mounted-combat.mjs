import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {installPilot} from './helpers/orders.js'

const dir='build/mounted-combat'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:process.env.GPU==='1'?['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

async function run(profile,epoch){
  const name=profile+'-'+epoch
  const url=(process.env.EARTH_URL||'http://127.0.0.1:8080')+'/?room=mounted-'+name+'-'+Date.now()+
    '&profile='+profile+'&stock=deathmatch&startEpoch='+epoch
  const pages=[],views=[],errors=[]
  const pairs=epoch===4?[['elephant-archer',25,-1.8],['chariot-archer',17,1.8]]:[['cavalry-archer',23,0]]
  const rows=[[],[]]
  const find=(seat,unit)=>views[seat].entities.find(e=>e.unit===unit&&e.owner===0)
  for(const seat of [0,1]){
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    pages.push(page)
    page.on('pageerror',err=>errors.push(err.message))
    await page.addInitScript(installPilot)
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type!=='state')return
      const state=views[seat]=packet.game
      for(const [unit,,,target] of pairs){
        const a=find(seat,unit),b=state.entities.find(e=>e.id===target?.id)
        if(a&&b)rows[seat].push({unit,tick:state.tick,hp:b.hp,shot:a.shot,d:Math.hypot(a.x-b.x,a.z-b.z)})
      }
    }))
    await page.goto(url)
    await page.locator('#status').getByText(/online/).waitFor()
    await page.locator('#map').click({position:{x:86,y:86}})
  }
  async function wait(condition){
    const limit=Date.now()+35000
    while(!condition()){
      assert.deepEqual(errors,[])
      if(Date.now()>limit)throw Error(name+' '+condition+' '+JSON.stringify(rows.map(r=>r.slice(-3))))
      await pages[0].waitForTimeout(20)
    }
  }
  const play=(seat,orders)=>pages[seat].evaluate(c=>window.play(c),orders)
  await wait(()=>views[0]&&views[1])
  const workers=seat=>views[seat].entities.filter(e=>e.owner===seat&&e.type==='villager')
  pairs.forEach((pair,i)=>pair.push(workers(1)[i]))
  await play(0,[{type:'build',ids:workers(0).map(e=>e.id),kind:'archery',x:-16,z:9}])
  await play(1,pairs.map(([,,x,t])=>({type:'move',ids:[t.id],x,z:-4.8})))
  const site=()=>views[0].entities.find(e=>e.type==='archery'&&e.owner===0)
  await wait(()=>site()&&!site().buildLeft)
  await play(0,pairs.map(([kind])=>({type:'train',ids:[site().id],kind})))
  await wait(()=>pairs.every(([unit])=>find(0,unit)))
  await play(0,pairs.map(([unit,,x])=>({type:'move',ids:[find(0,unit).id],x,z:4.8})))
  await wait(()=>pairs.every(([unit,,,t])=>!find(0,unit).order&&find(0,unit).z<5.3&&
    views[0].entities.some(e=>e.id===t.id)&&!workers(1).find(e=>e.id===t.id)?.order))
  if(process.env.CLOSEUP){
    await pages[0].locator('#map').click({position:{x:86,y:82}})
    await pages[0].mouse.move(960,490)
    await pages[0].mouse.wheel(0,-1000)
  }
  const shots=(seat,unit)=>rows[seat].filter(r=>r.unit===unit&&r.shot)
  await play(0,pairs.map(([unit,,,t])=>({type:'attack',ids:[find(0,unit).id],target:t.id})))
  await wait(()=>rows[0].some(r=>r.shot))
  await pages[0].screenshot({path:dir+'/'+name+(process.env.CLOSEUP?'-near':'')+'.png'})
  await wait(()=>pairs.every(([unit])=>shots(0,unit).length>=2&&shots(1,unit).length>=2))
  for(const [unit,damage,,target] of pairs){
    const [a,b]=shots(0,unit),reach=epoch===4?4.35:5.35
    assert.deepEqual(shots(1,unit).slice(0,2),[a,b])
    for(const seat of [0,1]){
      const before=rows[seat].filter(r=>r.unit===unit&&r.tick<a.tick)
      assert.ok(before.some(r=>r.d>reach))
      assert.ok(before.every(r=>r.hp===target.hp))
    }
    assert.ok(Math.abs(a.d-reach)<1e-8)
    assert.deepEqual(a.shot,{tick:a.tick,target:target.id})
    assert.equal(b.tick-a.tick,4)
    assert.deepEqual([a.hp,b.hp],[target.hp-damage,target.hp-2*damage])
    console.log(name,unit,a.d,a.hp,b.hp)
  }
  const perf=await pages[0].evaluate(async()=>{
    const gl=document.querySelector('#world').getContext('webgl2')
    const stamps=[]
    while(stamps.length<61)stamps.push(await new Promise(requestAnimationFrame))
    return [gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      Math.round(60000/(stamps[60]-stamps[0]))]
  })
  console.log(name,browser.version(),perf)
  assert.deepEqual(errors,[])
  for(const p of pages)await p.close()
}
try{
  for(const profile of (process.env.CLOSEUP?['EE']:['EE','AoC']))for(const epoch of [4,6])await run(profile,epoch)
}finally{await browser.close()}
