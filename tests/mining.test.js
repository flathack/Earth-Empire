import {replaceDepleted} from '../src/harvest.js'
import {playerView,updateVision} from '../src/visibility.js'
import {siteLimit} from '../web/mining.js'
import {assignWork} from '../src/workforce.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {command,createGame,step} from '../src/sim.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {checkSave,encodeMatch,IncompatibleSave} from '../src/saves.js'
import {presetChoice} from "../web/civilizations.js"

const tick=(g,n)=>{while(n-->0)step(g)}
function send(data,cmd,player=0){
  assert.equal(command(data.game,player,cmd),null,JSON.stringify(cmd))
  recordOrder(data,player,data.replay.orders.length+1,cmd)
}
function verify(data){
  const {payload,format}=encodeMatch(data)
  const saved=JSON.parse(JSON.stringify({...payload,format}))
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,saved.game.tick)),checksum(data.game))
  return saved
}
function start(profile='AoC',preset=21,startEpoch=4){
  const game=createGame(2,{profile,startEpoch,civilizations:'preset',stock:'deathmatch',wonderTarget:1,wonderSeconds:60})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  for(const i of [0,1])submit(i,{type:'civilization',choice:presetChoice(profile,i?2:preset)})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  return room.data
}

for(const [profile,preset,limit] of [['AoC',21,7],['EE',21,6],['AoC',16,6]]){
  test(profile+' preset '+preset+' reserves whole groups and replays shared gathering slots',()=>{
    const data=start(profile,preset,1),g=data.game
    const view=playerView(g,0,updateVision(g)[0])
    assert.equal(view.players[1],null)
    assert.equal(siteLimit(view,0,true),limit)
    for(let i=0;i<4;i++)send(data,{type:'train',kind:'villager',ids:[1]})
    tick(g,260)
    const workers=g.entities.filter(e=>e.owner===0&&e.type==='villager')
    assert.equal(workers.length,8)
    for(const type of ['berries','stone','gold','iron']){
      const target=g.entities.find(e=>e.type===type).id
      const gather=ids=>({type:'gather',target,ids})
      const ids=workers.slice(0,limit).map(w=>w.id)
      send(data,gather(ids))
      send(data,gather(ids))
      const before=checksum(g)
      assert.equal(command(g,0,gather([ids[0],workers[7].id])),'gatherFull')
      assert.equal(checksum(g),before)
      assert.equal(command(g,1,gather([g.entities.find(e=>e.owner===1&&e.type==='villager').id])),'gatherFull')
    }
    tick(g,30)
    verify(data)
  })
}

test('legacy saves keep unlimited forage and six miners for preset 21',()=>{
  const data=start(),g=data.game
  g.harvest=data.replay.initial.game.harvest=1
  assert.equal(siteLimit(g,0,false),6)
  assert.ok(siteLimit(g,0,true)>8)
  verify(data)
  data.game.harvest=2
  assert.throws(()=>checkSave(data),IncompatibleSave)
})

test('continuation assigns only the seventh slot and retains carried food',()=>{
  const {game:g}=start('AoC',21,15)
  const w=g.entities.find(e=>e.type==='villager')
  const old=g.entities.find(e=>e.type==='berries')
  Object.assign(old,{x:w.x,z:w.z,hp:0})
  const next={...old,id:g.nextId++,x:w.x+1,hp:200}
  g.entities.push(next)
  for(let i=0;i<6;i++)g.entities.push({...w,id:g.nextId++,order:{type:'gather',target:next.id}})
  w.order={type:'gather',target:old.id}
  w.load=3
  const other={...w,id:g.nextId++,load:0}
  g.entities.push(other)
  replaceDepleted(g,new Map(g.entities.map(e=>[e.id,e])),(_,site)=>site===next)
  assert.equal(w.order.target,next.id)
  assert.equal(w.order.returning,true)
  assert.equal(other.order,null)
})

test('AI fills visible berry sites in distance order using the active harvest revision',()=>{
  for(const [preset,revision,first] of [[21,2,7],[16,2,6],[21,1,8]]){
    const {game}=start('AoC',preset)
    game.harvest=revision
    const view=playerView(game,0,updateVision(game)[0])
    const own=type=>view.entities.filter(e=>e.owner===0&&e.type===type)
    const town=own('town')[0],workers=own('villager'),orders=[]
    const berries=view.entities.find(e=>e.type==='berries')
    const second={...berries,id:1001,x:town.x-11}
    view.entities.push(second)
    while(workers.length<8){
      const worker={...workers[0],id:1002+workers.length}
      view.entities.push(worker)
      workers.push(worker)
    }
    assignWork({view,player:0,town,barracks:own('barracks'),troops:own('soldier'),workers,
      orders,limit:8,offers:[]},{food:0},[second,berries])
    assert.equal(orders.length,8)
    assert.equal(orders.filter(o=>o.target===berries.id).length,first)
  }
})
