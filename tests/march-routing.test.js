import test from 'node:test'
import assert from 'node:assert/strict'
import {setup,connectTo} from './helpers/lobby.js'
import {checkSave} from '../src/saves.js'
import {checksum,replay} from '../src/replay.js'

for(const profile of ['EE','AoC'])test(profile+' opposite marches resume without exposing the shared path',async t=>{
  const port=process.env.MARCH_DOCKER_PORT
  const host=port?null:await setup(t)
  const options={room:port?'route-'+profile+'-'+Date.now():'river',
    settings:{profile,mapType:'generated',terrainKind:1,mapSize:7,seed:42}}
  const clients=new Set()
  async function connect(){
    const client=await (host?host.connect():connectTo(Number(port),10000))
    clients.add(client)
    return client
  }
  async function close(client){
    clients.delete(client)
    await client.close()
  }
  t.after(()=>Promise.all([...clients].map(close)))
  const starts=[]
  for(const seat of [0,1]){
    const client=await connect()
    const {player,token}=await client.join(options)
    assert.equal(player,seat)
    const {game}=await client.state(()=>true)
    assert.equal(game.settings.profile,profile)
    assert.equal(game.settings.mapSize,7)
    const group=game.entities.filter(e=>e.owner===player&&e.type==='villager')
    assert.equal(group.length,4)
    starts.push({client,token,player,group})
  }
  for(const {client,group,player} of starts)
    client.send({type:'command',seq:1,cmd:{type:'move',ids:group.map(e=>e.id),x:player?-365:365,z:0}})
  await Promise.all(starts.map(async({client,group,player,token})=>{
    const moved=({game})=>group.every(start=>{
      const e=game.entities.find(u=>u.id===start.id)
      return e?.order?.type==='move'&&Math.hypot(e.x-start.x,e.z-start.z)>.1
    })
    await client.state(moved)
    await close(client)
    const resumed=await connect()
    const welcome=await resumed.join({...options,token})
    assert.equal(welcome.player,player)
    assert.equal(welcome.lastSeq,1)
    const snapshot=await resumed.state()
    assert.ok(moved(snapshot))
    const later=await resumed.state(({game})=>game.tick>=snapshot.game.tick+12)
    assert.ok(moved(later))
    for(const start of group){
      const before=snapshot.game.entities.find(e=>e.id===start.id)
      const after=later.game.entities.find(e=>e.id===start.id)
      assert.ok(Math.hypot(after.x-before.x,after.z-before.z)>.1)
      const {order}=snapshot.game.entities.find(e=>e.id===start.id)
      assert.ok(!('path' in order||'detour' in order||'routeSlices' in order))
    }
  }))
  await Promise.all([...clients].map(close))
  if(host){
    await host.stop()
    const data=JSON.parse(await host.snapshot())
    checkSave(data)
    assert.equal(data.game.marchRouting,3)
    const paths=data.game.entities.filter(e=>e.type==='villager'&&e.order?.path?.length>100)
    assert.equal(paths.length,8)
    assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
  }else console.log(options.room)
})
