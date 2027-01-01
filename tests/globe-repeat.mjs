// One order, two complete deliveries on a direct Space Age start.
import assert from 'node:assert/strict'
const url=new URL('/planet-match',process.env.EARTH_URL||'http://127.0.0.1:8080')
url.protocol=url.protocol==='https:'?'wss:':'ws:'
const ws=new WebSocket(url)
const send=command=>ws.send(JSON.stringify(command))
let worker,tree,stock,first=false,done=false
const timeout=setTimeout(()=>{ws.close();throw Error('Missing second delivery')},120000)
ws.onopen=()=>send({v:1,seed:42,profile:'AoC',epoch:15,solo:true,setup:{speed:2,deathmatch:true}})
ws.onmessage=({data})=>{
  const msg=JSON.parse(data)
  assert.ok(!msg.rejected)
  if(!msg.player||done)return
  if(worker===undefined){
    stock=msg.player.stock.wood
    worker=msg.entities.find(row=>row.kind==='Villager'&&row.owner===0).id
    tree=msg.entities.find(row=>row.kind==='Tree').id
    send({Gather:{unit_id:worker,resource_id:tree}})
    return
  }
  const gain=msg.player.stock.wood-stock
  if(gain===10&&!first){
    const row=msg.entities.find(row=>row.id===worker)
    assert.equal(row.carry,0)
    assert.equal(row.order.Gather.resource_id,tree)
    first=true
  }
  if(gain>=20){
    assert.ok(first)
    assert.equal(gain,20)
    done=true
    clearTimeout(timeout)
    send('Resign')
    ws.close()
    console.log('Direct XV start delivered two loads of wood with one gather order')
  }
}
ws.onclose=()=>assert.ok(done)
