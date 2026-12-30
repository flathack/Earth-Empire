import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {installPilot} from './helpers/orders.js'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU==='1'?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

async function run(profile){
  const pages=[],games=[],shots=[],losses=[],errors=[]
  const url=origin+'/?room=tower-fire-'+profile+'-'+Date.now()+'&profile='+profile+'&startEpoch=3&stock=deathmatch'
  let target,health
  for(const seat of [0,1]){
    const page=await browser.newPage()
    pages.push(page)
    await page.addInitScript(installPilot)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type!=='state')return
      const {tick,entities}=games[seat]=packet.game
      if(!seat){
        const shot=entities.find(e=>e.type==='tower')?.shot
        if(shot)shots.push(shot)
      }else if(target){
        const defender=entities.find(e=>e.id===target.id)
        if(defender&&defender.hp<health){
          losses.push({tick,damage:health-defender.hp})
          health=defender.hp
        }
      }
    }))
    await page.goto(url)
    await page.locator('#status').getByText(/online/).waitFor()
    await page.waitForFunction(()=>window.pilotReady)
  }
  async function wait(condition){
    const limit=Date.now()+35000
    while(!condition()){
      assert.deepEqual(errors,[])
      if(Date.now()>limit)throw Error(JSON.stringify({profile,shots,losses,condition:String(condition)}))
      await pages[0].waitForTimeout(50)
    }
  }
  const ids=games[0].entities.filter(e=>e.type==='villager'&&e.owner===0).map(e=>e.id)
  const x=-5.125,z=6.125
  await pages[0].evaluate(cmd=>window.play([cmd]),{type:'build',kind:'tower',ids,x,z})
  const tower=()=>games[0].entities.find(e=>e.type==='tower')
  await wait(()=>tower()&&!tower().buildLeft)
  assert.deepEqual([tower().x,tower().z],[x,z])
  assert.equal(games[1].entities.some(e=>e.type==='tower'),false)
  target=games[1].entities.find(e=>e.type==='soldier'&&e.owner===1)
  health=target.hp
  await pages[1].evaluate(cmd=>window.play([cmd]),{type:'move',ids:[target.id],x:x+2,z})
  await wait(()=>shots.length>=3&&losses.length>=3)
  for(let i=0;i<3;i++){
    assert.deepEqual(shots[i],{tick:shots[0].tick+10*i,target:target.id})
    assert.deepEqual(losses[i],{tick:shots[i].tick,damage:12})
  }
  assert.deepEqual(errors,[])
  console.log(profile,shots.slice(0,3),losses.slice(0,3))
  for(const page of pages)await page.close()
}
try{
  for(const profile of ['EE','AoC'])await run(profile)
}finally{await browser.close()}
