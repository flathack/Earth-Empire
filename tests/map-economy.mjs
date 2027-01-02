// Compare the real authoritative globe room with a rectangular free-play match.
// Neither side has upgrades. Travel distances differ, so measure working time only.
import assert from 'node:assert/strict'
import {buildPrice,buildTicks} from '../web/construction.js'
import {createGame,command,step} from '../src/sim.js'

const game=createGame(2,{profile:'AoC',startEpoch:1,stock:'river'})
const revised=process.env.EARTH_PACE==='reference'
if(revised)game.footPace=2
const duration=revised?30:20
const find=type=>game.entities.find(e=>e.type===type&&(e.owner===0||e.owner===-1))
const town=find('town'),worker=find('villager'),tree=find('tree')
const stock=Object.fromEntries(['food','wood','stone','gold','iron'].map(key=>[key,game.players[0][key]]))
Object.assign(worker,{x:tree.x+1,z:tree.z})
assert.equal(command(game,0,{type:'train',kind:'villager',ids:[town.id]}),null)
assert.equal(command(game,0,{type:'gather',target:tree.id,ids:[worker.id]}),null)
const ticks=town.queue[0].total
const loads=[]
while(town.queue.length&&loads.length<100){
  step(game)
  loads.push(worker.load??0)
}
assert.equal(loads.length,ticks)
assert.equal(ticks,56)
assert.equal(loads.indexOf(10),duration-1)

const url=new URL('/planet-match',process.env.EARTH_URL||'http://127.0.0.1:8080')
url.protocol=url.protocol==='https:'?'wss:':'ws:'
const ws=new WebSocket(url)
const send=cmd=>ws.send(JSON.stringify(cmd))
let site,id,start,first,done=false,full=false
const timer=setTimeout(()=>{ws.close();throw Error('Missing production or delivery')},40000)
ws.onopen=()=>send({v:1,seed:42,profile:'AoC',epoch:1,solo:true,setup:{speed:1,deathmatch:false}})
ws.onmessage=({data})=>{
  const msg=JSON.parse(data)
  assert.ok(!msg.rejected)
  if(msg.training){
    for(const [kind,flat] of [['TownCentre','settlement'],['Barracks','barracks'],['House','house'],['Farm','farm'],['Granary','granary']]){
      const quote=msg.buildings.find(row=>row.kind===kind)
      assert.equal(quote.ticks,buildTicks(flat,game.players[0]))
      assert.deepEqual(Object.fromEntries(Object.entries(quote.cost).filter(([,n])=>n)),buildPrice(flat,game.players[0]))
    }
    assert.deepEqual(msg.training.find(e=>e.kind==='Villager').sites,['TownCentre'])
    assert.deepEqual(msg.training.find(e=>e.kind==='Soldier').sites,['Barracks'])
    assert.equal(msg.training.find(e=>e.kind==='Villager').ticks,ticks)
    return
  }
  if(!msg.player)return
  const get=kind=>msg.entities.find(e=>e.kind===kind)
  if(!site){
    assert.deepEqual(msg.player.stock,stock)
    assert.equal(msg.entities.filter(e=>e.kind==="Berries").length,12)
    assert.equal(msg.entities.filter(e=>e.kind==="Tree").length,18)
    site=get('TownCentre').id
    id=get('Villager').id
    send({Train:{kind:'Villager',building_id:site}})
    send({Gather:{unit_id:id,resource_id:get('Tree').id}})
    return
  }
  const job=msg.entities.find(e=>e.id===site).queue[0]
  if(job)start??=msg.tick-(ticks-job.ticks_left)
  else if(start!==undefined&&!done){
    assert.equal(msg.tick-start,ticks)
    done=true
  }
  const load=msg.entities.find(e=>e.id===id).carry
  if(load>0&&!full){
    first??=msg.tick
    assert.equal(load,loads[msg.tick-first+duration/10-1])
    full=load===10
  }
  if(done&&full){
    clearTimeout(timer)
    console.log('Both map shapes match on initial stock, 56 recruitment ticks and ten units of wood in ' + duration + ' work ticks')
    send('Resign')
    ws.close()
  }
}
