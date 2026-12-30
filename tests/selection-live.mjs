import assert from 'node:assert/strict'
import {connectTo} from './helpers/lobby.js'

const port=Number(new URL(process.env.EARTH_URL||'http://127.0.0.1:8080').port)
for(const profile of ['EE','AoC']){
  const room='selection-'+profile+'-'+Date.now()
  const errors=[],clients=[]
  try{
    const workers=[]
    for(const seat of [0,1]){
      const client=await connectTo(port,10000,p=>{if(p.type==='error')errors.push(p.message)})
      clients.push(client)
      const welcome=await client.join({room,settings:{profile}})
      assert.equal(welcome.player,seat)
      const {game}=await client.state()
      assert.equal(game.settings.profile,profile)
      workers.push(game.entities.find(e=>e.owner===seat&&e.type==='villager'))
      assert.ok(!game.entities.some(e=>e.owner===1-seat))
    }
    const [a,b]=clients
    const move=(seq,ids)=>({type:'command',seq,cmd:{type:'move',ids,x:2.25,z:18.75}})
    await a.reject(move(1,workers.map(w=>w.id)))
    await a.reject(move(2,[workers[0].id,999999]))
    assert.deepEqual(errors,['ownership','ownership'])
    for(const [seat,client] of clients.entries()){
      const {game}=await client.state(s=>s.game.tick>=5)
      const worker=game.entities.find(e=>e.id===workers[seat].id)
      assert.ok(!worker.order)
      assert.deepEqual([worker.x,worker.z],[workers[seat].x,workers[seat].z])
    }
    a.send(move(3,[workers[0].id,workers[0].id]))
    const {game}=await a.state(s=>s.game.entities.some(e=>e.id===workers[0].id&&e.order?.type==='move'))
    const order=game.entities.find(e=>e.id===workers[0].id).order
    assert.deepEqual([order.x,order.z],[2.25,18.75])
    const other=await b.state(s=>s.game.tick>=game.tick)
    assert.ok(!other.game.entities.some(e=>e.owner===0))
    assert.deepEqual(errors,['ownership','ownership'])
    console.log(room,'mixed and missing IDs rejected, duplicate moved once')
  }finally{await Promise.all(clients.map(c=>c.close()))}
}
