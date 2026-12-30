import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {createGame,command,step} from '../src/sim.js'
import {recordOrder,replay,checksum} from '../src/replay.js'
import {checkSave,IncompatibleSave} from '../src/saves.js'
import {faithRange,faithSpeed,specialists} from '../web/faith.js'

const tick=(game,n)=>{while(n-->0)step(game)}
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+' vs '+expected)
function verify(data){
  const copy=JSON.parse(JSON.stringify(data))
  checkSave(copy)
  assert.equal(checksum(replay(copy.replay,copy.game.tick)),checksum(data.game))
  return copy
}
function temple(profile,startEpoch,role){
  const initial=createGame(2,{profile,startEpoch,civilizations:'custom',stock:'deathmatch'})
  const data={game:initial,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  const mask=role==='priest'?[0,31*2**27,0]:[0,0,31]
  submit(0,{type:'civilization',choice:{profile,preset:0,version:11,mask}})
  submit(1,{type:'civilization',choice:{profile,preset:0,version:1,mask:1}})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  const game=room.data.game
  function send(cmd){
    assert.equal(command(game,0,cmd),null,JSON.stringify(cmd))
    recordOrder(room.data,0,room.data.replay.orders.length+1,cmd)
  }
  send({type:'build',kind:'temple',ids:[3],x:-10.125,z:8.25})
  tick(game,300)
  const site=game.entities.find(e=>e.type==='temple'&&e.owner===0)
  assert.equal(site.buildLeft,0)
  const issue=(type,kind)=>send({type,kind,ids:[site.id]})
  return {game,data:room.data,site,player:game.players[0],issue,send}
}

for(const profile of ['EE','AoC'])for(const [role,other,epoch,food,gold,ticks,hp,speed,range,tech] of [
  ['priest','prophet',3,40,100,63,132,.408,10.8,'conversionRange1'],
  ['prophet','priest',2,160,160,70,198,.384,21.6,'prophetRange1'],
]){
  test(profile+' '+role+' training, refund, research and movement survive replay',()=>{
    const {game,data,site,player,issue,send}=temple(profile,epoch,role)
    const stock=()=>[player.food,player.gold]
    const before=stock()
    issue('train',other)
    assert.equal(site.queue[0].total,specialists[other].ticks)
    assert.deepEqual(stock(),[before[0]-specialists[other].price.food,before[1]-specialists[other].price.gold])
    issue('cancel',other)
    issue('train',role)
    assert.deepEqual(stock(),[before[0]-food,before[1]-gold])
    assert.equal(site.queue[0].total,ticks)
    tick(game,1)
    const forged=verify(data)
    const job=forged.game.entities.find(e=>e.id===site.id).queue[0]
    assert.deepEqual(job.paid,{food,gold})
    job.paid.gold++
    assert.throws(()=>checkSave(forged),IncompatibleSave)
    job.paid.gold--
    job.total=specialists[role].ticks
    assert.throws(()=>checkSave(forged),IncompatibleSave)
    issue('cancel',role)
    assert.deepEqual(stock(),before)
    issue('train',role)
    tick(game,ticks-1)
    assert.equal(site.queue[0].left,1)
    const resumed=verify(data)
    step(resumed.game)
    step(game)
    assert.equal(checksum(resumed.game),checksum(game))
    const unit=game.entities.find(e=>e.type===role&&e.owner===0)
    assert.deepEqual([unit.hp,unit.maxHp],[hp,hp])
    if(role==='priest'){
      issue('research','priestSpeed1')
      tick(game,30)
    }
    const researchStock=stock()
    issue('research',tech)
    assert.deepEqual(stock(),[researchStock[0]-(role==='priest'?100:50),researchStock[1]-50])
    tick(game,30)
    near(faithRange(player,role),range)
    near(faithSpeed(player,role),speed)
    send({type:'move',ids:[unit.id],x:-24.25,z:22.75})
    tick(game,120)
    send({type:'move',ids:[unit.id],x:-14.26,z:24.732})
    const {x,z}=unit
    step(game)
    near(Math.hypot(unit.x-x,unit.z-z),speed)
    const probe=verify(data).game
    const caster=probe.entities.find(e=>e.id===unit.id)
    const target=probe.entities.find(e=>e.type==='soldier'&&e.owner===1)
    Object.assign(caster,{x:-20,z:15})
    function cast(distance){
      Object.assign(target,{x:caster.x,z:caster.z-distance})
      const ability=role==='priest'?{type:'convert',target:target.id}:{type:'invoke',kind:'quake',x:target.x,z:target.z}
      return command(probe,0,{ids:[caster.id],...ability})
    }
    assert.equal(cast(range+.001),role==='priest'?'conversion':'target')
    assert.equal(cast(range-.001),null)
  })

  test(profile+' '+role+' hit point bonus scales existing and new recruits after research',()=>{
    const {game,data,issue}=temple(profile,role==='priest'?2:1,role)
    issue('train',role)
    tick(game,ticks)
    const first=game.entities.find(e=>e.type===role&&e.owner===0)
    assert.equal(first.hp,role==='priest'?120:180)
    issue('research',role+'Hp1')
    tick(game,30)
    assert.deepEqual([first.hp,first.maxHp],[hp,hp])
    issue('train',role)
    tick(game,ticks)
    assert.deepEqual(game.entities.filter(e=>e.type===role&&e.owner===0).map(e=>e.hp),[hp,hp])
    const forged=verify(data)
    forged.game.entities.find(e=>e.id===first.id).maxHp++
    assert.throws(()=>checkSave(forged),IncompatibleSave)
  })
}
