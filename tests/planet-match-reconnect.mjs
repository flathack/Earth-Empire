import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtemp,readFile,rm,stat} from 'node:fs/promises'
import net from 'node:net'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {launch} from '../tools/bench/launch.js'

function freePort(){
  return new Promise((resolve,reject)=>{
    const srv=net.createServer()
    srv.listen(0,'127.0.0.1',()=>{
      const {port}=srv.address()
      srv.close(()=>resolve(port))
    })
    srv.on('error',reject)
  })
}

async function waitHealth(base,timeoutMs=20000){
  const start=Date.now()
  while(Date.now()-start<timeoutMs){
    try{
      const r=await fetch(base+'/health')
      if(r.ok)return
    }catch{}
    await new Promise(r=>setTimeout(r,100))
  }
  throw new Error('Server did not become healthy at '+base)
}

function startServer(port,saveDir){
  const bin=process.env.EARTH_WEB_BIN||'target/debug/earth-web'
  const child=spawn(bin,[],{
    env:{...process.env,PORT:String(port),SAVE_DIR:saveDir},
    detached:true, // private Unix process group includes the simulation worker
    stdio:['ignore','pipe','pipe']
  })
  let stderr=''
  child.stderr.on('data',d=>{stderr+=d})
  return {child,getStderr:()=>stderr}
}

async function stopServer(child,signal='SIGTERM'){
  if(child.exitCode!==null||child.signalCode!==null)return
  const exited=new Promise(resolve=>child.once('exit',resolve))
  if(signal==='SIGKILL')process.kill(-child.pid,signal)
  else child.kill(signal)
  await exited
}

async function attachHooks(page,errors){
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await page.addInitScript(()=>{
    window.WebSocket=class extends WebSocket{
      constructor(...args){
        super(...args)
        if(!this.url.endsWith('/planet-match'))return
        window.connection=this
        this.addEventListener('message',({data})=>{
          const m=JSON.parse(data)
          if(m.bodies)window.matchConfig=m
          if(m.player)window.frameData=m
          if(m.player&&window.matchConfig?.reconnected&&m.flights.length)window.resumedFlight??=m.flights[0]
          if(m.player){
            const body=m.player.viewed_body
            window.maps??=new Map()
            if(m.explored?.reset)maps.set(body,[])
            if(m.explored)maps.get(body).push(...m.explored.cm)
            window.baseline=maps.get(body)
          }
          if(m.saved)window.lastSaved=m
          if(m.rejected)window.rejects=(window.rejects||0)+1
        })
      }
    }
  })
}

const saveDir=await mkdtemp(join(tmpdir(),'earth-planet-match-'))
const port=await freePort()
const radius=Number(process.env.PLANET_RADIUS||2048)
const base=`http://127.0.0.1:${port}`
const browser=await launch(process.env.GPU?'hardware':'software')
const errors=[]
let server=startServer(port,saveDir)

try{
  await waitHealth(base)
  const options={viewport:{width:1440,height:940},deviceScaleFactor:process.env.GPU?1:0.375}
  const ctxA=await browser.newContext(options)
  const ctxB=await browser.newContext(options)
  const a=await ctxA.newPage()
  const b=await ctxB.newPage()
  await attachHooks(a,errors)
  await attachHooks(b,errors)

  await a.goto(base+'/planet.html?seed=42&atlas=1&radius='+radius)
  // The modules load after the page itself. Count once the controls appear.
  await a.waitForSelector('#startAge')
  assert.equal(await a.locator('#startAge option').count(),15)
  await a.selectOption('#startAge','14')
  await a.click('#duel')
  await a.waitForSelector('#invite[href]')
  const invite=await a.locator('#invite').getAttribute('href')
  await b.goto(invite.replace('?seed=42','?lang=en&seed=7'))

  await a.waitForSelector('#controls')
  await b.waitForSelector('#controls')
  for(const page of [a,b])assert.deepEqual(await page.evaluate(()=>matchConfig.bodies.map(b=>b.radius)),[radius,384,radius])

  const infoA=await a.evaluate(()=>({
    hash:location.hash,
    room:window.matchConfig.room,
    token:window.matchConfig.token,
    seat:window.matchConfig.seat
  }))
  const infoB=await b.evaluate(()=>({
    hash:location.hash,
    room:window.matchConfig.room,
    token:window.matchConfig.token,
    seat:window.matchConfig.seat
  }))
  assert.equal(infoA.room,infoB.room)
  assert.equal(infoA.seat,0)
  assert.equal(infoB.seat,1)
  assert.equal(infoA.hash,'#match='+infoA.room)
  assert.equal(infoB.hash,'#match='+infoB.room)
  assert.ok(!infoA.hash.includes(infoA.token))
  assert.ok(!infoB.hash.includes(infoB.token))

  a.once('dialog',dialog=>dialog.dismiss())
  await a.click('#exitMatch')
  assert.equal(await a.isVisible('#controls'),true)

  // The main menu lists this tab's seat without opening a socket or echoing its token.
  for(const [page,info,label] of [[a,infoA,'Kugelpartie fortsetzen'],[b,infoB,'Resume globe match']]){
    let opened=0
    const onSocket=()=>opened++
    page.on('websocket',onSocket)
    await page.click('#matchHome')
    await page.waitForSelector('#home[open]')
    const link=page.locator('#resume-matches a')
    assert.equal(await link.count(),1)
    assert.ok((await link.innerText()).includes(label))
    assert.ok((await link.innerText()).includes('42'))
    assert.ok(!(await page.content()).includes(info.token))
    assert.equal(new URL(await link.evaluate(el=>el.href)).hash,'#match='+info.room)
    assert.equal(opened,0)
    page.off('websocket',onSocket)
    if(process.env.MENU_CAPTURE&&info.seat===0)await page.screenshot({path:process.env.MENU_CAPTURE})
    await link.click()
    await page.waitForSelector('#controls')
    await page.waitForFunction(seat=>window.matchConfig?.reconnected===true&&window.frameData?.player.seat===seat,info.seat)
  }

  // Wrong token must be rejected without leaking state.
  const badRejected=await a.evaluate(room=>new Promise(resolve=>{
    const ws=new WebSocket('/planet-match')
    ws.onopen=()=>ws.send(JSON.stringify({v:1,room,token:'wrong-secret-token'}))
    ws.onmessage=()=>resolve(false)
    ws.onclose=()=>resolve(true)
  }),infoA.room)
  assert.equal(badRejected,true)

  // Send a scout away just before looking at another world. Its trail must
  // be recorded by the server while neither client watches this seat's camp.
  const original=await b.evaluate(()=>baseline)
  assert.ok(original.length>0)
  const field=await b.locator('#localMap').boundingBox()
  await b.mouse.click(field.x+field.width*.16,field.y+field.height*.5,{button:'right'})
  await b.selectOption('#orbit','2')
  await b.waitForFunction(()=>frameData?.player?.viewed_body===2&&!frameData.entities.length)
  assert.equal(await b.evaluate(()=>location.hash),'#match='+infoB.room)
  assert.deepEqual(await b.evaluate(()=>baseline),[])

  const villager=await a.evaluate(()=>frameData.entities.find(e=>e.kind==='Villager').id)
  await a.selectOption('#unit',String(villager))
  async function construct(kind,distance){
    await a.selectOption('#action',kind)
    await a.locator('#localMap').scrollIntoViewIfNeeded()
    const box=await a.locator('#localMap').boundingBox()
    const initial=await a.evaluate(k=>frameData.entities.filter(e=>e.kind===k).length,kind)
    for(let i=0;i<16;i++){
      const n=await a.evaluate(()=>window.rejects||0)
      const angle=i*Math.PI/8
      await a.mouse.click(box.x+box.width*(.5+distance*Math.cos(angle)),box.y+box.height*(.5+distance*Math.sin(angle)))
      await a.waitForFunction(n=>(window.rejects||0)>n||frameData.entities.some(e=>e.order?.FoundBuilding),n)
      if(await a.evaluate(()=>frameData.entities.some(e=>e.order?.FoundBuilding)))break
    }
    await a.waitForFunction(([k,n])=>frameData.entities.filter(e=>e.kind===k).length>n,[kind,initial],{timeout:25000})
  }
  assert.equal(await a.isDisabled('#advance'),true)
  assert.equal(await a.locator('#action option[value=Launchpad]').count(),0)
  assert.match(await b.innerText('#intro'),/Nano Age/)
  const miner=await a.evaluate(()=>frameData.entities.filter(e=>e.kind==='Villager')[1].id)
  await a.selectOption('#unit',String(miner))
  await a.selectOption('#action','gather-Gold')
  await a.click('#execute')
  await a.waitForFunction(()=>frameData.player.stock.gold>10000)
  await a.selectOption('#unit',String(villager))
  await construct('Barracks',.26)
  const cycle=a.locator('[data-facility=Barracks]')
  await a.waitForFunction(()=>document.querySelector('[data-facility=Barracks]').textContent==='2')
  await a.click('#squad')
  assert.ok(await a.locator('#contacts .selected').count()>1)
  await cycle.click()
  const firstHall=await a.inputValue('#unit')
  assert.equal(await a.locator('#contacts .selected').count(),1)
  assert.equal(await cycle.getAttribute('aria-pressed'),'true')
  await a.keyboard.press('b')
  const secondHall=await a.inputValue('#unit')
  assert.notEqual(firstHall,secondHall)
  await a.keyboard.press('b')
  assert.equal(await a.inputValue('#unit'),firstHall)
  await a.keyboard.press('h')
  assert.equal(await a.inputValue('#unit'),await a.getAttribute('#contacts [data-kind=TownCentre]','data-contact'))
  await a.click('#advance')
  await a.waitForFunction(()=>frameData.advance?.remaining>0)
  assert.equal(await a.evaluate(()=>frameData.player.stock.food),12000)
  const town=await a.evaluate(()=>frameData.entities.find(e=>e.kind==='TownCentre').id)
  await a.selectOption('#unit',String(town))
  const cancelAge=a.locator('#jobs button').first()
  await cancelAge.focus()
  assert.match(await a.innerText('#tip'),/Abbrechen .*Aufstieg .*3000 Nahrung.*1500 Gold.*1500 Eisen/)
  if(process.env.CANCEL_CAPTURE)await a.screenshot({path:process.env.CANCEL_CAPTURE,fullPage:true})
  await a.keyboard.press('Enter')
  await a.waitForFunction(()=>frameData.advance.remaining===null&&frameData.player.stock.food===15000)
  await a.click('#advance')
  await a.waitForFunction(()=>frameData.advance.remaining>0)
  const barracks=await a.evaluate(()=>frameData.entities.find(e=>e.kind==='Barracks').id)
  const soldiers=await a.evaluate(()=>frameData.entities.filter(e=>e.kind==='Soldier').length)
  await a.selectOption('#unit',String(barracks))
  assert.ok(await a.isHidden('[data-train=Villager]'))
  await a.click('#rally')
  assert.match(await a.innerText('#tip'),/Esc/)
  await a.keyboard.press('Escape')
  assert.equal(await a.getAttribute('#rally','aria-pressed'),'false')
  await a.click('#rally')
  const map=await a.locator('#localMap').boundingBox()
  await a.mouse.click(map.x+map.width*.5,map.y+map.height*.3)
  await a.waitForSelector('#rallyFlag:visible')
  const flag=await a.evaluate(id=>frameData.entities.find(e=>e.id===id).order.Rally.target_up,barracks)
  const existing=await a.evaluate(()=>frameData.entities.filter(e=>e.kind==='Soldier').map(e=>e.id))
  const recruit=a.locator('[data-train=Soldier][data-unit=guardian]')
  await recruit.hover()
  assert.match(await a.innerText('#tip'),/Wächter.*40 Nahrung.*40 Eisen/)
  assert.match(await a.innerText('#tip'),/Umschalt .*5 × Wächter .*200 Nahrung.*200 Eisen/)
  await recruit.focus()
  await a.keyboard.press('Shift+Enter')
  await a.waitForFunction(id=>frameData.entities.find(e=>e.id===id).queue.length===5,barracks)
  assert.ok(await a.isVisible('#jobs'))
  if(process.env.AGE_CAPTURE)await a.screenshot({path:process.env.AGE_CAPTURE,fullPage:true})
  await a.click('#saveMatch')
  await a.waitForFunction(()=>window.lastSaved?.saved===true)
  await stopServer(server.child)
  await a.waitForSelector('#reconnectMatch:not([hidden])')
  server=startServer(port,saveDir)
  await waitHealth(base)
  await Promise.all([a.reload(),b.reload()])
  await a.waitForFunction(()=>window.frameData?.advance?.remaining>0)
  await b.waitForFunction(()=>window.frameData?.player.viewed_body===2)
  async function checkTrail(){
    assert.equal(await b.evaluate(()=>matchConfig.bodies[2].radius),radius)
    assert.deepEqual(await b.evaluate(()=>baseline),[])
    await b.selectOption('#orbit','0')
    await b.waitForFunction(()=>frameData.player.viewed_body===0&&baseline.length>0)
    const stamps=await b.evaluate(()=>baseline)
    assert.deepEqual(stamps.slice(0,original.length),original)
    assert.ok(stamps.length>original.length+10)
    assert.ok(stamps.every(row=>row.length===4&&row.every(Number.isInteger)))
    await b.selectOption('#orbit','2')
    await b.waitForFunction(()=>frameData.player.viewed_body===2&&baseline.length===0)
    return stamps
  }
  await a.waitForFunction(n=>frameData.entities.filter(e=>e.kind==='Soldier').length===n+5,soldiers,{timeout:45000})
  assert.equal(await a.evaluate(id=>frameData.entities.find(e=>e.id===id).queue.length,barracks),0)
  await a.selectOption('#unit',String(barracks))
  await a.waitForSelector('#rallyFlag:visible')
  assert.deepEqual(await a.evaluate(id=>frameData.entities.find(e=>e.id===id).order.Rally.target_up,barracks),flag)
  await a.waitForFunction(({flag,existing})=>frameData.entities.filter(e=>e.kind==='Soldier'&&!existing.includes(e.id))
    .every(e=>e.order==='Idle'&&Math.hypot(...e.up.map((v,i)=>v-flag[i]))*matchConfig.bodies[0].radius<3),{flag,existing})
  if(process.env.RALLY_CAPTURE)await a.screenshot({path:process.env.RALLY_CAPTURE,fullPage:true})
  await a.click('#clearRally')
  await a.waitForFunction(id=>frameData.entities.find(e=>e.id===id).order==='Idle',barracks)
  assert.ok(await a.isHidden('#rallyFlag'))
  const recovered=await checkTrail()
  await a.waitForFunction(()=>frameData.player.space_flight,null,{timeout:55000})
  assert.equal(await a.evaluate(()=>frameData.player.stock.food),11800)
  const promotion=a.locator('[data-train=Upgrade][data-unit=watchman]')
  await promotion.hover()
  assert.match(await a.innerText('#tip'),/Aufwertung .*Wachmann/)
  const top=await promotion.boundingBox(),bottom=await recruit.boundingBox()
  assert.ok(top.y<bottom.y&&Math.abs(top.x-bottom.x)<1)
  if(process.env.UPGRADE_CAPTURE)await a.screenshot({path:process.env.UPGRADE_CAPTURE})
  await promotion.click()
  await a.waitForSelector('[data-train=Upgrade][aria-disabled=true]')
  await a.waitForFunction(()=>frameData.entities.filter(e=>e.kind==='Soldier').every(e=>e.troop===788),null,{timeout:60000})
  await a.waitForSelector('[data-train=Soldier][data-unit=watchman]:visible')
  assert.equal(await recruit.count(),0)
  assert.equal(await b.evaluate(()=>frameData.player.epoch),14)
  assert.equal(await a.isVisible('#advance'),false)
  await a.selectOption('#unit',String(villager))
  await construct('Launchpad',.125)

  // Phase A: Live reload reconnect for Seat 1 while Seat 0 stays active.
  await b.reload()
  await b.waitForSelector('#controls')
  await b.waitForFunction(()=>window.matchConfig?.reconnected===true&&frameData?.player?.seat===1&&frameData.player.viewed_body===2)
  assert.equal(await b.locator('#notice').textContent(),'Reconnected.')
  assert.deepEqual(await checkTrail(),recovered)

  // The trip lasts 25 ticks. Trigger the real save control on the first flight
  // frame, without waiting for another render or Playwright actionability check.
  await a.selectOption('#action','fly1')
  await a.evaluate(()=>{
    delete window.lastSaved
    connection.addEventListener('message',function saveFlight({data}){
      const frame=JSON.parse(data)
      if(!frame.flights?.length)return
      connection.removeEventListener('message',saveFlight)
      window.departure=frame.flights[0]
      window.launchpad=frame.entities.find(e=>e.kind==='Launchpad').id
      document.querySelector('#saveMatch').click()
    })
  })
  await a.click('#execute')
  await a.waitForFunction(()=>window.lastSaved?.saved===true,null,{polling:25})
  // A graceful shutdown writes another snapshot. Simulate a crash here so
  // only the acknowledged save can restore the flight (earlier restart is graceful).
  await stopServer(server.child,'SIGKILL')
  const {departure,launchpad,saved}=await a.evaluate(()=>({
    departure:window.departure,launchpad:window.launchpad,saved:window.lastSaved
  }))
  assert.deepEqual(departure.pads,[launchpad])
  const savedNotice=await a.locator('#notice').textContent()
  assert.equal(savedNotice,`Gespeichert · Takt ${saved.tick} · Replay ${saved.replay_orders}`)

  // Verify persisted file on disk: 0600 mode, no plaintext tokens, active transfer recorded.
  const saveFile=join(saveDir,'planet-matches',infoA.room+'.json')
  const fileStat=await stat(saveFile)
  assert.equal(fileStat.mode&0o077,0)
  const rawSave=await readFile(saveFile,'utf8')
  assert.ok(!rawSave.includes(infoA.token))
  assert.ok(!rawSave.includes(infoB.token))
  const parsedSave=JSON.parse(rawSave)
  assert.equal(parsedSave.payload.version,1)
  assert.equal(parsedSave.payload.snapshot.tick,saved.tick)
  assert.equal(parsedSave.payload.sim_hash,saved.sim_hash)
  assert.equal(parsedSave.payload.replay.length,saved.replay_orders)
  assert.equal(parsedSave.payload.snapshot.transfers.length,1)
  const [flight]=parsedSave.payload.snapshot.transfers
  assert.ok(flight.ticks_left>0&&flight.ticks_left<flight.total_ticks)
  assert.deepEqual(flight.passengers.map(p=>p.id),[villager])
  assert.ok(parsedSave.payload.replay.length>=3)

  // Phase B: Full server restart mid-transfer!
  await a.waitForSelector('#reconnectMatch:not([hidden])')
  await b.waitForSelector('#reconnectMatch:not([hidden])')
  await a.evaluate(()=>{delete window.resumedFlight})

  server=startServer(port,saveDir)
  await waitHealth(base)

  // Seat 0 reconnects via button, Seat 1 reconnects via full page reload.
  await Promise.all([
    a.click('#reconnectMatch'),
    b.reload()
  ])
  await a.waitForSelector('#controls')
  await b.waitForSelector('#controls')
  await a.waitForFunction(()=>window.matchConfig?.reconnected===true&&frameData?.player?.seat===0)
  await b.waitForFunction(()=>window.matchConfig?.reconnected===true&&frameData?.player?.seat===1)

  const resumed=await a.evaluate(()=>window.resumedFlight)
  assert.deepEqual(resumed.pads,departure.pads)
  assert.equal(resumed.passenger,villager)
  assert.deepEqual(resumed.up,departure.up)
  assert.deepEqual(resumed.forward,departure.forward)
  assert.ok(resumed.elapsed>=departure.elapsed)
  assert.ok(resumed.elapsed>=flight.total_ticks-flight.ticks_left)
  // Verify visibility isolation and Moon landing after server restart.
  assert.equal(await b.inputValue('#orbit'),'2')
  assert.deepEqual(await b.evaluate(()=>frameData.flights),[])
  assert.deepEqual(await checkTrail(),recovered)
  await a.selectOption('#orbit','1')
  await a.waitForFunction(id=>frameData.player.viewed_body===1&&frameData.entities.some(e=>e.id===id),villager)
  assert.ok(await a.evaluate(()=>frameData.entities.every(e=>e.owner===null||e.owner===0)))

  assert.match(await a.innerText('#legend'),/Nahrungskisten/)
  assert.match(await a.innerText('#legend'),/Holzpalette/)
  await a.selectOption('#action','gather-Berries')
  await a.click('#execute')
  await a.waitForFunction(id=>frameData.entities.find(e=>e.id===id)?.carry===10,villager)
  assert.ok(await a.evaluate(()=>frameData.entities.some(e=>e.kind==='Berries'&&e.hp===e.max_hp-10)))

  // Conclude match and verify final victory is persisted and replayed.
  b.once('dialog',dialog=>dialog.accept())
  await b.click('#resign')
  await a.getByText('Sieg',{exact:true}).waitFor()
  await b.getByText('Defeat',{exact:true}).waitFor()

  // Wait briefly for final atomic flush and verify saved victory & Resign in replay.
  await new Promise(r=>setTimeout(r,200))
  const finalSave=JSON.parse(await readFile(saveFile,'utf8'))
  assert.deepEqual(finalSave.payload.snapshot.victory,{TeamWon:0})
  assert.equal(finalSave.payload.replay.at(-1).command,'Resign')
  for(const page of [a,b]){
    await page.click('#matchHome')
    await page.waitForSelector('#home[open]')
    assert.equal(await page.locator('#resume-matches a').count(),0)
  }
  assert.deepEqual(errors,[])
  console.log('Planet match reconnect passed: age XIV to XV across restart, live reload, mid-transfer save, server restart, replay check, Moon landing and victory')
}finally{
  await browser.close()
  await stopServer(server.child)
  await rm(saveDir,{recursive:true,force:true})
}
