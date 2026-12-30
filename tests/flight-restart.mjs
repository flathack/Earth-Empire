import test from 'node:test'
import {chromium} from 'playwright'
import {gunzipSync} from 'node:zlib'
import {room,setup} from './helpers/lobby.js'
import assert from 'node:assert/strict'
import {createGame,command,step} from '../src/sim.js'
import {equip} from '../src/army.js'
import {catalogue} from '../web/army.js'
import {buildingHealth} from '../web/building-stats.js'
import {buildTicks} from '../web/construction.js'
import {updateVision} from '../src/visibility.js'
import {checksum,recordFrom,replay} from '../src/replay.js'
import {checkSave} from '../src/saves.js'

function scenario(profile,rescue){
  const game=createGame(2,{profile,startEpoch:10,stock:'deathmatch'})
  const owner=0,player=game.players[owner]
  function field(x,z){
    const type='airfield',id=game.nextId++,maxHp=buildingHealth(type,player)
    game.entities.push({type,id,owner,x,z,hp:maxHp,maxHp,queue:[],
      buildTotal:buildTicks(type,player),buildLeft:0})
    return id
  }
  const home=field(-20.54213,8.95762)
  const alternate=rescue?field(-35,15):null
  const train={type:'train',kind:'fighter',ids:[home]}
  for(let n=0;n<2;n++){
    assert.equal(command(game,owner,train),null)
    for(let i=0;i<100;i++)step(game)
  }
  assert.equal(command(game,owner,{type:'dispatch',ids:[home],plane:1,x:-9,z:9}),null)
  for(let i=0;i<20;i++)step(game)
  assert.equal(command(game,owner,train),null)
  const gun=game.entities.find(e=>e.owner===1&&e.type==='soldier')
  equip(gun,catalogue(profile).byId.get('trench-mortar'))
  Object.assign(gun,{x:-10,z:9,order:null})
  game.entities.find(e=>e.id===home).hp=1
  const fog=updateVision(game)
  const data={version:1,seats:[null,null],game,fog,replay:recordFrom(game,fog)}
  return {data,home,alternate,attack:{type:'attack',ids:[gun.id],target:home}}
}

async function snapshot(server){
  await server.stop()
  const data=JSON.parse(await server.snapshot())
  checkSave(data)
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
  return data
}

async function until(client,accept){
  for(let i=0;i<300;i++){
    const {game}=await client.state()
    if(accept(game))return game
  }
  assert.fail('No matching flight state in 300 broadcasts')
}

// Use the real browser client after restart. Capture the first snapshot even
// if Chromium has already processed additional frames by the time it renders.
async function resume(origin,token,rescue,profile){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage()
    await page.addInitScript(({room,token})=>localStorage.setItem('earth:'+room,token),{room,token})
    const errors=[]
    let resumed,end
    page.on('pageerror',e=>errors.push(e.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload))
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type!=='state')return
      const {game}=packet
      resumed??=game
      if(rescue?game.flight?.planes[0]?.phase==='Hangar':game.flight?.planes.length===0)end??=game
    }))
    const de=profile==='EE'
    await page.goto(origin+'/?room='+room+'&lite=1&fps=2&lang='+(de?'de':'en'))
    await page.locator('#status').getByText(/online/).waitFor()
    const history=page.locator('#history-list li p')
    if(!rescue){
      await page.keyboard.press('PageUp')
      await page.locator('#message-history[open]').waitFor()
      assert.deepEqual(await history.allTextContents(),[de?'Kein erreichbarer freier Landeplatz · #2':'No free landing slot within reach · #2'])
    }
    const limit=Date.now()+45000
    while(!end&&!errors.length&&Date.now()<limit)await page.waitForTimeout(100)
    assert.deepEqual(errors,[])
    assert.ok(end,'Flight did not finish in Chromium')
    if(!rescue){
      await history.nth(1).waitFor()
      assert.equal(await history.count(),2)
      assert.equal(await history.nth(1).textContent(),de?'Jäger ohne Landeplatz verloren · #2':'Fighters lost without a landing slot · #2')
    }else assert.equal(await history.count(),0)
    return {resumed,end}
  }finally{await browser.close()}
}

for(const profile of ['EE','AoC'])for(const rescue of [true,false]){
  test(profile+' airfield destroyed during training, restart '+(rescue?'with':'without')+' alternate',async t=>{
    const {data,home,alternate,attack}=scenario(profile,rescue)
    checkSave(data)
    const server=await setup(t,data)
    const pilot=await server.connect()
    const {token,player}=await pilot.join()
    assert.equal(player,0)
    const first=(await pilot.state()).game
    assert.deepEqual(first.flight.planes.map(p=>p.phase),['Hangar','Patrol'])
    assert.equal(first.flight.jobs[0].base,home)
    const enemy=await server.connect()
    assert.equal((await enemy.join()).player,1)
    const view=(await enemy.state()).game
    assert.ok(view.entities.some(e=>e.id===home))
    assert.deepEqual(view.flight.planes,[])
    assert.deepEqual(view.flight.jobs,[])
    assert.equal(view.wings,undefined)
    assert.ok(view.aircraft.some(p=>p.owner===player&&!('home' in p)&&!('fuel' in p)))
    enemy.send({type:'command',seq:1,cmd:attack})
    const after=await until(pilot,g=>!g.entities.some(e=>e.id===home))
    assert.deepEqual(after.flight.jobs,[])
    assert.deepEqual(after.flight.planes.map(p=>[p.id,p.home,p.phase]),[[1,alternate,'Return']])
    await enemy.close()
    await pilot.close()
    const saved=await snapshot(server)
    assert.deepEqual(saved.replay.orders.map(o=>o.cmd),[attack])
    const state=saved.game.wings[0]
    assert.deepEqual(state.ids,rescue?[alternate]:[])
    assert.equal(state.wing.planes[0].phase,'Return')
    await server.start()
    const {resumed,end}=await resume(server.origin(),token,rescue,profile)
    assert.equal(resumed.flight.owner,player)
    assert.equal(resumed.tick,saved.game.tick)
    const plane=resumed.flight.planes[0]
    assert.equal(plane.id,1)
    assert.equal(plane.home,alternate)
    assert.equal(plane.fuel,state.wing.planes[0].fuel)
    assert.deepEqual(end.aircraft,[])
    if(rescue){
      const landed=end.flight.planes[0]
      const base=end.entities.find(e=>e.id===alternate)
      assert.deepEqual([landed.id,landed.home,landed.x,landed.z],[1,alternate,base.x,base.z])
    }else assert.equal(end.tick-resumed.tick,plane.fuel+1)
    const final=await snapshot(server)
    assert.equal(final.game.wings[0].wing.planes.length,Number(rescue))
    console.log(profile,{rescue,hit:after.tick,resumed:resumed.tick,end:end.tick})
  })
}
