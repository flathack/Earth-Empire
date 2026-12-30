import test from 'node:test'
import {mkdtemp,rm,writeFile,readFile,unlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {checkpoint,recordFrom} from '../src/replay.js'
import {saveMatch} from '../src/saves.js'
import assert from 'node:assert/strict'
import {createServer,connect} from 'node:net'
import {readFileSync} from 'node:fs'
import {createGame} from '../src/sim.js'
import {formation} from '../src/traffic.js'
import {landPoint} from '../web/terrain-rules.js'
import {
  verifyAutosaves,
  createLatencyProxy,
  divergingTargets,
  parseProcStatusMemory,
  parseSchedstat,
  splitTicks,
  stats,
} from '../tools/room-endurance-lib.mjs'

test('diverging targets place every seat and wave on distinct walkable inland-sea land',()=>{
  const seats=8,size=16,waves=10
  const game=createGame(seats,{mapType:'generated',terrainKind:1,mapSize:7,seed:42})
  const armies=game.players.map((_,owner)=>{
    const home=game.entities.find(e=>e.owner===owner&&e.type==='town')
    return {x:home.x,z:home.z,ids:Array.from({length:size},(_,i)=>owner*100+i+1)}
  })
  const plan=divergingTargets(game,armies,waves)
  assert.equal(plan.length,seats)
  for(let wave=0;wave<waves;wave++){
    const unique=new Set()
    for(let seat=0;seat<seats;seat++){
      const target=plan[seat][wave]
      const prev=wave?plan[seat][wave-1]:armies[seat]
      assert.ok(Math.hypot(target.x-prev.x,target.z-prev.z)>=140,`short hop seat ${seat} wave ${wave}`)
      assert.ok(landPoint(game.settings,target.x,target.z,6))
      const slot=formation(size,target.x,target.z,game.movement,game.settings)
      for(let i=0;i<size;i++){
        const p=slot(i)
        assert.ok(landPoint(game.settings,p.x,p.z,.5))
      }
      unique.add(`${target.x},${target.z}`)
    }
    assert.equal(unique.size,seats,'all 8 seats diverge in wave '+wave)
  }
})

test('latency proxy preserves byte stream order and applies bidirectional delay',async()=>{
  const echo=createServer(socket=>socket.on('data',chunk=>socket.write(chunk)))
  await new Promise(resolve=>echo.listen(0,'127.0.0.1',resolve))
  const proxy=await createLatencyProxy(echo.address().port,{baseMs:20,jitterMs:6,seed:7})
  try{
    const client=connect(proxy.port,'127.0.0.1')
    await new Promise(resolve=>client.once('connect',resolve))
    const start=performance.now()
    const payload=Buffer.from('earth-empire-329-roundtrip')
    const received=await new Promise((resolve,reject)=>{
      const chunks=[]
      let total=0
      client.on('error',reject)
      client.on('data',chunk=>{
        chunks.push(chunk)
        total+=chunk.length
        if(total>=payload.length)resolve(Buffer.concat(chunks))
      })
      client.write(payload)
    })
    const rtt=performance.now()-start
    assert.deepEqual(received,payload)
    assert.ok(rtt>=35,`expected >=35 ms RTT, got ${rtt}`)
    client.destroy()
  }finally{
    await proxy.close()
    await new Promise(resolve=>echo.close(resolve))
  }
})

test('proc metric parsers and tick split classify checkpoints and overruns accurately',()=>{
  assert.deepEqual(parseSchedstat('125000000 45000000 99\n'),[125,45])
  assert.deepEqual(
    parseProcStatusMemory('Name:\tnode\nVmHWM:\t  184320 kB\nVmRSS:\t  163840 kB\n'),
    {rssKiB:163840,hwmKiB:184320}
  )
  const split=splitTicks([
    {tick:99,totalMs:25},{tick:100,totalMs:112},{tick:101,totalMs:105},{tick:200,totalMs:42},
  ],100)
  assert.equal(split.regular.length,2)
  assert.equal(split.checkpoint.length,2)
  assert.equal(split.over100ms,2)
  assert.equal(split.checkpointOver100ms,1)
  assert.equal(split.regularOver100ms,1)
  assert.deepEqual(stats([10,20,30,40,50]),{n:5,median:30,p95:50,max:50})
})

test('recorded #329 endurance benchmark covers all four scenarios, checkpoints, reconnects and memory',()=>{
  const raw=readFileSync(new URL('../docs/bench/room-endurance-329.jsonl',import.meta.url),'utf8').trim()
  const rows=raw.split('\n').map(line=>JSON.parse(line))
  assert.equal(rows.length,8)
  const expected=[
    ['2r-distributed','shared',2,1,16,0,8],
    ['2r-distributed','separated',2,2,16,0,8],
    ['2r-contended','shared',2,1,16,2,8],
    ['2r-contended','separated',2,2,16,2,8],
    ['4r-distributed','shared',4,1,32,0,16],
    ['4r-distributed','separated',4,4,32,0,16],
    ['4r-contended','shared',4,1,32,2,16],
    ['4r-contended','separated',4,4,32,2,16],
  ]
  for(const [i,[scenario,mode,rooms,hosts,clients,burners,rejoins]] of expected.entries()){
    const row=rows[i]
    assert.equal(row.scenario,scenario)
    assert.equal(row.mode,mode)
    assert.equal(row.binary,'target/release/earth-web')
    assert.equal(row.rooms,rooms)
    assert.equal(row.hosts,hosts)
    assert.equal(row.clients,clients)
    assert.equal(row.backgroundBurners,burners)
    assert.equal(row.rejoinCount,rejoins)
    assert.equal(row.orderSeenMs.n,clients*row.waves)
    assert.equal(row.pingMs.n,clients*row.waves)
    assert.equal(row.workers.length,hosts)
    assert.equal(row.gateways.length,hosts)
    assert.equal(row.saves.length,rooms)
    assert.ok(row.lastOrderAckMs>=row.lastOrderSentMs&&row.lastOrderAckMs<=row.elapsedMs)
    assert.ok(row.checkpointTickMs&&row.checkpointTickMs.n>=rooms*2)
    assert.ok(row.memory.totalHwmMiB>0&&row.memory.gatewayHwmMiB>0&&row.memory.workerHwmMiB>0)
    for(const save of row.saves){
      assert.deepEqual(save.checkpoints,[100,200])
      assert.equal(save.autosaves,2)
      assert.ok(save.finalTick>=220)
    }
  }
})

test('endurance checks each rotated game against the final checkpoint list',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'earth-slots-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const path=join(dir,'match.json'),game=createGame(2)
  const data={version:1,seats:[null,null],game,replay:recordFrom(game,[])}
  for(const tick of [100,200,300,400]){
    game.tick=tick
    checkpoint(data)
    saveMatch(path,data,true)
    const verified=await verifyAutosaves(path,data)
    assert.equal(verified.length,Math.min(3,tick/100))
    assert.ok(verified.some(v=>v.tick===tick&&v.bytes>0))
  }
  const slot=path+'.auto-1',original=await readFile(slot,'utf8')
  const altered=JSON.parse(original)
  altered.game.players[0].food++
  await writeFile(slot,JSON.stringify(altered))
  await assert.rejects(verifyAutosaves(path,data),/Prüfsumme/)
  await writeFile(slot,original)
  data.replay.checks.at(-1).hash='0'.repeat(64)
  await assert.rejects(verifyAutosaves(path,data),/differs from checkpoint/)
  await writeFile(slot,'{}')
  await assert.rejects(verifyAutosaves(path,data))
  await unlink(slot)
  await assert.rejects(verifyAutosaves(path,data),{code:'ENOENT'})
})
