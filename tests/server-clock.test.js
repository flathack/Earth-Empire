import test from 'node:test'
import assert from 'node:assert/strict'
import {on, once} from 'node:events'
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {WebSocket} from 'ws'
import {createMatchServer} from '../src/server.js'
import {checksum, replay} from '../src/replay.js'
import {orderPacket} from '../web/protocol.js'

// Drive the production interval with a virtual clock. WebSocket traffic,
// persistence, the simulation and acknowledgements still run normally.
async function run(clock, profile, batch, pause) {
  const saveDir=await mkdtemp(join(tmpdir(),'river-clock-'))
  const server=await createMatchServer({saveDir})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='ws://127.0.0.1:'+server.address().port+'/ws'
  const file=join(saveDir,'clock.json')
  async function connect(token){
    const ws=new WebSocket(url,{perMessageDeflate:false})
    await once(ws,'open')
    const packets=on(ws,'message',{close:['close'],signal:AbortSignal.timeout(10000)})
    async function read(type,check=()=>true){
      for(;;){
        const {value,done}=await packets.next()
        assert.ok(!done)
        const packet=JSON.parse(value[0])
        if(packet.type==='error')assert.fail(packet.message)
        if(packet.type===type&&check(packet))return packet
      }
    }
    ws.send(JSON.stringify({type:'join',room:'clock',token,solo:true,settings:{profile}}))
    const welcome=await read('welcome')
    const {game}=await read('state')
    let seq=welcome.lastSeq
    return {ws,game,token:welcome.token,read,async submit(tick,cmd){
      ws.send(JSON.stringify(orderPacket(welcome.player,tick,++seq,cmd)))
      // Pong is ordered after the command on this connection.
      const pong=once(ws,'pong')
      ws.ping()
      await pong
    }}
  }
  try{
    let client=await connect()
    const town=client.game.entities.find(e=>e.owner===0&&e.type==='town')
    await client.submit(0,{type:'train',kind:'villager',ids:[town.id]})
    for(const start of [0,100,200]){
      for(let i=0;i<100;i+=batch){
        if(batch>1)client.ws.pause()
        clock.tick(batch*100)
        client.ws.resume()
        await client.read('state',s=>s.game.tick===start+i+batch)
        if(start+i<150&&start+i+batch>=150){
          // Flush the heartbeat before the clock reaches the next one.
          const pong=once(client.ws,'pong')
          client.ws.ping()
          await pong
        }
      }
      const tick=start+100
      if(pause&&tick===100){
        client.ws.close()
        await once(client.ws,'close')
        clock.tick(5000)
        client=await connect(client.token)
        assert.equal(client.game.tick,100)
      }
      if(tick===100)await client.submit(tick,{type:'train',kind:'villager',ids:[town.id]})
    }
    const data=JSON.parse(await readFile(file,'utf8'))
    assert.equal(data.game.tick,300)
    assert.equal(data.replay.orders.filter(o=>o.player===0).length,2)
    assert.deepEqual(data.replay.checks.map(c=>c.tick),[100,200,300])
    assert.equal(checksum(replay(data.replay,300)),checksum(data.game))
    return {orders:data.replay.orders,checks:data.replay.checks}
  }finally{
    await server.shutdown()
    await rm(saveDir,{recursive:true,force:true})
  }
}

for(const profile of ['EE','AoC'])test(profile+' three server runs agree across pauses and slow consumers',async t=>{
  t.mock.timers.enable({apis:['setInterval']})
  const normal=await run(t.mock.timers,profile,1,false)
  for(const [batch,pause] of [[10,true],[25,false]]){
    const other=await run(t.mock.timers,profile,batch,pause)
    for(const [i,check] of normal.checks.entries())
      assert.equal(other.checks[i].hash,check.hash,'State mismatch at tick '+check.tick)
    assert.deepEqual(other.orders,normal.orders)
  }
})
