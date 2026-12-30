import assert from 'node:assert/strict'
import {connectTo} from './helpers/lobby.js'

const port=new URL(process.env.EARTH_URL||'http://127.0.0.1:8080').port
for(const profile of ['EE','AoC']){
  const room='guard-'+profile+'-'+Date.now()
  const a=await connectTo(port,20000),b=await connectTo(port,20000)
  try{
    await a.join({room,settings:{profile,startEpoch:2}})
    await b.join({room})
    const soldier=(state,seat)=>state.game.entities.find(e=>e.owner===seat&&e.type==='soldier')
    const guard=soldier(await a.state(),0),enemy=soldier(await b.state(),1)
    const order=(client,id,seq,cmd)=>client.send({type:'command',seq,cmd:{...cmd,ids:[id]}})
    order(a,guard.id,1,{type:'move',x:0,z:4.5})
    const post=soldier(await a.state(s=>soldier(s,0)?.z<5&&!soldier(s,0).order),0)
    order(a,guard.id,2,{type:'behaviour',kind:'guard'})
    await a.state(s=>soldier(s,0)?.order?.automatic)
    order(b,enemy.id,1,{type:'move',x:0,z:-4.5})
    const seen=await a.state(s=>soldier(s,0)?.order?.target===enemy.id)
    assert.ok(soldier(seen,1))
    const hit=await b.state(s=>soldier(s,1)?.hp<enemy.hp)
    assert.equal(enemy.hp-soldier(hit,1).hp,15)
    assert.ok(soldier(hit,0).z<0)
    assert.equal(soldier(hit,0).behaviour,undefined)
    assert.equal(soldier(hit,0).order,undefined)
    order(b,enemy.id,2,{type:'move',x:5,z:-13})
    const returned=await a.state(s=>{
      const unit=soldier(s,0)
      return s.game.tick>hit.game.tick&&unit?.order?.guard&&!unit.order.target&&
        Math.hypot(unit.x-post.x,unit.z-post.z)<.1
    })
    assert.equal(soldier(returned,0).behaviour,'guard')
    const escaped=await b.state(s=>s.game.tick>=returned.game.tick)
    assert.ok(soldier(escaped,1)?.hp>0)
    console.log(profile,'contact, damage, return',seen.game.tick,hit.game.tick,returned.game.tick)
  }finally{await Promise.all([a.close(),b.close()])}
}
