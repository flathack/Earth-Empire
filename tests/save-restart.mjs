// Use a private save directory and a fresh container per step. No Compose
// room or volume is touched, even when a migration fails.
import {chromium} from 'playwright'
import {bindUser} from './docker-user.js'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',timeout:30000}).trim()
// Pin the image across restarts. An optional prior build supplies a real
// legacy save. Without one, the same JSON payload gets a v1 envelope.
const image=docker('image','inspect','--format','{{.Id}}',process.env.EARTH_IMAGE||'dawn-to-orbit-earth:latest')
const prior=process.env.EARTH_V1_IMAGE
const user=bindUser(JSON.parse(docker('info','--format','{{json .SecurityOptions}}'))??[],process.getuid(),process.getgid())
const dir=mkdtempSync(join(tmpdir(),'earth-restart-'))
const file=join(dir,'restart.json')
let browser,token
async function start(page,train=false,generated=false){
  const id=docker('run','--rm','--detach','--pull=never','--publish','127.0.0.1::8080',
    '--user',user,'--mount','type=bind,src='+dir+',dst=/data',train&&prior&&!generated?prior:image)
  try{
    const address=docker('port',id,'8080/tcp')
    assert.match(address,/^127\.0\.0\.1:\d+$/)
    const health='http://'+address+'/health'
    for(let i=0;;i++){
      try{
        const response=await fetch(health,{signal:AbortSignal.timeout(1000)})
        if(response.ok&&(await response.json()).ok)break
      }catch{}
      if(i>=50)throw Error('Isolated server did not start')
      await delay(100)
    }
    await page.goto(health)
    return await page.evaluate(({token,train,generated})=>new Promise((resolve,reject)=>{
      const socket=new WebSocket('/ws')
      const timer=setTimeout(()=>reject(Error('Timed out waiting for game state')),10000)
      function finish(result){
        clearTimeout(timer)
        socket.close()
        resolve(result)
      }
      let welcome,sent=false
      socket.onopen=()=>socket.send(JSON.stringify({type:'join',room:'restart',token,
        settings:generated?{profile:'AoC',mapType:'generated',terrainKind:6,mapSize:0,seed:42}:{profile:'AoC',mapType:'plains',seed:42}}))
      socket.onmessage=({data})=>{
        const packet=JSON.parse(data)
        if(packet.type==='error')return finish({error:packet.message})
        if(packet.type==='welcome')welcome=packet
        if(packet.type!=='state')return
        const {player,lastSeq,rules}=welcome
        const {tick,entities,players,settings}=packet.game
        if(train&&!sent){
          const town=entities.find(e=>e.owner===player&&e.type==='town')
          socket.send(JSON.stringify({type:'command',player,tick,rules,seq:lastSeq+1,
            cmd:{type:'train',kind:'villager',ids:[town.id]}}))
          sent=true
          return
        }
        const food=players[player].food
        if(train&&food===1200)return
        finish({token:welcome.token,player,lastSeq,tick,food,profile:settings.profile,seed:settings.seed})
      }
    }),{token,train,generated})
  }finally{
    docker('stop','--time=10',id)
  }
}

function inspect(version=2){
  // Avoid including seat credentials in diagnostic output on failure.
  let saved
  try{saved=JSON.parse(readFileSync(file,'utf8'))}catch{throw Error('Unreadable restart save')}
  assert.equal(saved.version,version)
  if(version===2){
    assert.equal(saved.format.profile,'AoC')
    assert.equal(saved.format.rules,'river-1')
    assert.match(saved.format.checksum,/^[a-f0-9]{64}$/)
    assert.ok(saved.format.components)
  }
  assert.ok(saved.seats[0]===createHash('sha256').update(token).digest('hex'),'Registered seat changed')
  assert.equal(saved.game.players[0].food,1150)
  assert.equal(saved.game.settings.seed,42)
  const [order]=saved.replay.orders
  assert.equal(saved.replay.orders.length,1)
  assert.equal(order.player,0)
  assert.equal(order.seq,1)
  assert.equal(order.cmd.type,'train')
  assert.equal(order.cmd.kind,'villager')
  return saved
}

try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  const page=await browser.newPage()
  const first=await start(page,true)
  token=first.token
  assert.ok(token&&first.player===0)
  assert.equal(first.food,1150)
  const legacy=inspect(prior?1:2)
  if(!prior){
    legacy.version=1
    delete legacy.format
    writeFileSync(file,JSON.stringify(legacy))
  }
  let tick=legacy.game.tick
  for(const version of [1,2]){
    const next=await start(page)
    assert.ok(!next.error,'Server rejected v'+version+' on rejoin')
    assert.ok(next.token===token,'Seat credential changed')
    assert.equal(next.player,0)
    assert.equal(next.lastSeq,1)
    assert.equal(next.food,1150)
    assert.equal(next.profile,'AoC')
    assert.equal(next.seed,42)
    assert.ok(next.tick>=tick)
    tick=inspect().game.tick
    console.log('Docker restart from v'+version+' preserved player, command and debit at tick',tick)
  }
  const inspectable=inspect()
  for(const [mutate,message] of [
    [d=>d.game.settings.profile='EE','Regelprofil passt nicht zum Spielstand'],
    [d=>d.game.players[0].food++,'Spielstand beschädigt. Prüfsumme stimmt nicht überein.'],
  ]){
    const invalid=structuredClone(inspectable)
    mutate(invalid)
    const original=JSON.stringify(invalid)
    writeFileSync(file,original)
    const refused=await start(page)
    assert.equal(refused.error,message)
    assert.ok(readFileSync(file,'utf8')===original,'Rejected save was overwritten')
    console.log('Refused without writing',message)
  }
  // Reopen a generated map with a conflicting plains request. Saved settings win.
  rmSync(file)
  token=undefined
  const created=await start(page,true,true)
  token=created.token
  assert.ok(token&&created.player===0)
  const before=inspect()
  assert.equal(before.game.settings.mapType,'generated')
  assert.equal(before.game.settings.terrainKind,6)
  assert.equal(before.game.settings.mapSize,0)
  const restored=await start(page)
  assert.ok(token===restored.token)
  const after=inspect()
  assert.deepEqual(after.game.mapGenerator,before.game.mapGenerator)
  assert.deepEqual(after.game.settings,before.game.settings)
  const {replay,checksum}=await import('../src/replay.js')
  assert.equal(checksum(replay(after.replay,after.game.tick)),checksum(after.game))
  console.log('Generated tournament islands restored and replayed after container replacement')
}finally{
  rmSync(dir,{recursive:true,force:true})
  await browser?.close()
}
