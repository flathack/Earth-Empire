// Eight-seat mixed battle through a dedicated release gateway on Linux.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomUUID,createHash} from 'node:crypto'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {setTimeout as delay} from 'node:timers/promises'
import {gunzipSync} from 'node:zlib'
import {chromium} from 'playwright'
import {createGame,withRoles,command,step} from '../src/sim.js'
import {launchHunter} from '../src/hunters.js'
import {recordFrom,checksum,replay} from '../src/replay.js'
import {saveMatch,checkSave} from '../src/saves.js'
import {updateVision} from '../src/visibility.js'
import {buildingHealth} from '../web/building-stats.js'
import {buildTicks,checkSite} from '../web/construction.js'
import {stats,readProcessMetrics} from './room-endurance-lib.mjs'

function fixture(profile,file){
  const game=withRoles(createGame(8,{profile,startEpoch:profile==='EE'?14:15,stock:'deathmatch',
    mapType:'generated',terrainKind:1,mapSize:2,seed:42}),['human','human',...Array(6).fill('computer')])
  game.teams=game.players.map((_,i)=>i)
  const bases=[]
  for(const owner of [0,1]){
    const player=game.players[owner],id=game.nextId++,type='airfield'
    const hp=buildingHealth(type,player)
    const base={type,id,owner,x:-68,z:owner?14:-14,hp,maxHp:hp,queue:[],
      buildLeft:0,buildTotal:buildTicks(type,player)}
    assert.ok(!checkSite(game.entities,owner,type,base,game.settings,Infinity,game.aviation).error)
    game.entities.push(base)
    bases.push(id)
    assert.equal(command(game,owner,{type:'train',kind:'fighter',ids:[id]}),null)
  }
  for(let i=0;i<100;i++)step(game)
  for(const owner of [0,1]){
    const boat={type:'boat',owner,id:game.nextId++,x:-46,z:owner?2:-2}
    launchHunter(game,game.players[owner],boat)
    game.entities.push(boat)
  }
  const tokens=[randomUUID(),randomUUID()]
  const seats=[...tokens.map(key=>createHash('sha256').update(key).digest('hex')),...Array(6).fill(null)]
  const fog=updateVision(game),data={version:1,game,seats,fog,replay:recordFrom(game,fog)}
  checkSave(data)
  saveMatch(file,data)
  return {tokens,bases,boats:game.entities.filter(e=>e.hunter).map(e=>e.id)}
}

async function run(profile){
  const dir=await mkdtemp(join(tmpdir(),'earth-mixed-')),room='Mixed'+profile
  const file=join(dir,room+'.json'),ticks=[],errors=[]
  let server,browser,done,port
  try{
    const {tokens,bases,boats}=fixture(profile,file)
    server=spawn(process.env.EARTH_TEST_WEB??'target/release/earth-web',[],{
      env:{...process.env,SAVE_DIR:dir,PORT:'0',EARTH_TICK_METRICS:'1'},stdio:['ignore','pipe','pipe']})
    done=new Promise(resolve=>{
      server.on('error',e=>errors.push(e.message))
      server.on('close',code=>{errors.push('gateway closed '+code);resolve()})
    })
    for(const input of [server.stdout,server.stderr])createInterface({input}).on('line',line=>{
      const match=line.match(/^Dawn to Orbit Rust listening on .*:(\d+)$/)
      if(match)port=match[1]
      else if(line.startsWith('EARTH_TICK '))ticks.push(JSON.parse(line.slice(11)))
      else if(!line.startsWith('EARTH_WS '))console.error(line)
    })
    async function until(test){
      const deadline=performance.now()+30000
      while(!await test()){
        assert.deepEqual(errors,[])
        assert.ok(performance.now()<deadline,'Timeout '+test)
        await delay(25)
      }
    }
    await until(()=>port)
    const worker=(await readFile('/proc/'+server.pid+'/task/'+server.pid+'/children','utf8')).trim()
    assert.match(worker,/^\d+$/)
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
      ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
      ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
    const clients=await Promise.all(bases.map(async(base,i)=>{
      const page=await browser.newPage({viewport:{width:1280,height:800}})
      const client={page,states:[],base}
      page.on('pageerror',err=>errors.push(err.message))
      await page.addInitScript(({room,token})=>{
        localStorage.setItem('earth:'+room,token)
        window.WebSocket=class extends WebSocket{
          constructor(...args){super(...args);window.pilot=this}
        }
        window.framesAt=[]
        document.addEventListener('earth-render',()=>window.framesAt.push(performance.now()),true)
      },{room,token:tokens[i]})
      page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
        const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload))
        if(packet.type==='error')errors.push(packet.message)
        if(packet.type==='welcome')client.welcome=packet
        if(packet.type!=='state')return
        const g=packet.game
        client.states.push({tick:g.tick,bytes:Buffer.byteLength(payload),at:performance.now(),
          air:g.aircraft?.some(p=>p.owner===i&&p.hp<425),
          sea:g.entities.some(e=>e.owner===i&&e.hunter&&e.hp<e.maxHp)})
      }))
      await page.goto('http://127.0.0.1:'+port+'/?count=8&frameProbe=1&room='+room)
      await until(()=>client.states.length)
      assert.equal(client.welcome.player,i)
      await page.waitForFunction(()=>window.framesAt.length>=3)
      return client
    }))
    await Promise.all(clients.map(c=>c.page.evaluate(()=>{window.framesAt=[]})))
    const start=Math.max(...clients.map(c=>c.states.at(-1).tick)),end=start+60
    await Promise.all(clients.map(({page,welcome:{player,rules,lastSeq},base,states})=>
      page.evaluate(orders=>orders.forEach(o=>window.pilot.send(JSON.stringify(o))),[
        {type:'dispatch',ids:[base],plane:0,x:-68,z:0},
        {type:'attack',ids:[boats[player]],target:boats[1-player]}
      ].map((cmd,i)=>({type:'command',player,rules,tick:states.at(-1).tick,seq:lastSeq+i+1,cmd})))))
    const memory=[]
    for(let tick=start;tick<=end;tick+=10){
      await until(()=>clients.every(c=>c.states.at(-1).tick>=tick))
      memory.push(await Promise.all([server.pid,worker].map(async pid=>(await readProcessMetrics(pid)).rssMiB)))
    }
    assert.ok(memory.flat().every(m=>m>0))
    const views=await Promise.all(clients.map(async({states,page})=>{
      const samples=states.filter(s=>s.tick>start&&s.tick<=end)
      assert.deepEqual(samples.map(s=>s.tick),Array.from({length:60},(_,i)=>start+i+1))
      assert.ok(samples.some(s=>s.air&&s.sea),'Expected concurrent air and sea damage')
      const times=await page.evaluate(()=>window.framesAt)
      const bytes=samples.reduce((n,s)=>n+s.bytes,0)
      const seconds=(samples.at(-1).at-states.find(s=>s.tick===start).at)/1000
      return {bytes,bytesPerSecond:Math.round(bytes/seconds),frameMs:stats(times.slice(1).map((t,i)=>t-times[i]))}
    }))
    await until(()=>ticks.at(-1)?.tick>=end)
    const measured=ticks.filter(t=>t.tick>start&&t.tick<=end)
    assert.deepEqual(measured.map(t=>t.tick),Array.from({length:60},(_,i)=>start+i+1))
    await browser.close()
    await until(async()=>JSON.parse(await readFile(file,'utf8')).game.tick>=end)
    const data=JSON.parse(await readFile(file,'utf8'))
    checkSave(data)
    assert.ok(data.game.tick>=end)
    assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
    const bots=new Set(data.replay.orders.filter(o=>o.player>=2&&o.tick>=start&&o.tick<end).map(o=>o.player))
    assert.equal(bots.size,6)
    assert.deepEqual(errors,[])
    console.log(JSON.stringify({profile,browser:browser.version(),start,end,views,memory,
      tickMs:stats(measured.map(t=>t.totalMs)),bots:bots.size,replayTick:data.game.tick}))
  }finally{
    await browser?.close().catch(()=>{})
    server?.kill()
    await done
    await rm(dir,{recursive:true,force:true})
  }
}
for(const profile of ['EE','AoC'])await run(profile)
