import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {createGame,command,step} from '../src/sim.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {buildingHealth} from '../web/building-stats.js'
import {wonderTypes} from '../web/wonders.js'
import {points,choiceVersion} from '../web/civilizations.js'

const ids=[3,4,5,6]
const bonus=2**20
const find=(game,type,owner=0)=>game.entities.find(e=>e.owner===owner&&e.type===type)
const run=(game,n)=>{while(n-->0)step(game)}

function match(profile,startEpoch){
  const game=createGame(2,{profile,startEpoch,stock:'deathmatch',civilizations:'custom'})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  submit(0,{type:'civilization',choice:{profile,preset:0,version:17,mask:[0,0,bonus]}})
  submit(1,{type:'civilization',choice:{profile,preset:0,version:1,mask:1}})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  return room.data
}
function act(data,cmd){
  assert.equal(command(data.game,0,cmd),null)
  recordOrder(data,0,data.replay.orders.length+1,cmd)
}
function verify(data){
  data.fog=updateVision(data.game,data.fog)
  const {payload,format}=JSON.parse(JSON.stringify(encodeMatch(data)))
  checkSave({...payload,format})
  assert.equal(checksum(replay(payload.replay,payload.game.tick)),checksum(data.game))
  return {...payload,format}
}

test('building health shares a surcharge with both tower bonuses',()=>{
  assert.equal(choiceVersion([0,0,bonus]),17)
  assert.equal(points([0,0,bonus]),11)
  assert.equal(points([0,0,bonus+2**18]),17)
  assert.equal(points([0,0,bonus+3*2**18]),27)
})

for(const profile of ['EE','AoC']){
  test(profile+' starting buildings, live and queued construction, research and repairs',()=>{
    const data=match(profile,4),{game}=data
    const town=find(game,'town')
    assert.deepEqual([town.hp,town.maxHp,find(game,'barracks').hp],[6000,6000,2250])
    assert.equal(find(game,'town',1).maxHp,4000)
    act(data,{type:'build',ids:[3],kind:'university',x:-10,z:8})
    run(game,180)
    const university=find(game,'university')
    assert.equal(university.hp,1500)
    act(data,{type:'research',ids:[university.id],kind:'pulley'})
    run(game,56)
    act(data,{type:'build',ids:[3],kind:'barracks',x:-17,z:9})
    const site=game.entities.at(-1)
    act(data,{type:'build',ids:[3],kind:'house',x:-23,z:14,append:true})
    const plan=game.entities.at(-1)
    run(game,23)
    assert.ok(site.completedHp>1&&site.buildLeft>0)
    assert.deepEqual([site.maxHp,plan.maxHp,plan.planned],[2250,750,true])
    step(game)
    assert.deepEqual([site.maxHp,plan.maxHp,plan.hp,town.hp],[3375,1125,1,9000])
    const saved=verify(data)
    run(game,220)
    run(saved.game,220)
    assert.equal(checksum(saved.game),checksum(game))
    for(const snapshot of [saved.game,saved.replay.initial.game]){
      const building=find(snapshot,'town')
      building.maxHp++
      assert.throws(()=>checkSave(saved),/Zivilisation/)
      building.maxHp--
    }
    assert.deepEqual([site.hp,plan.hp,university.hp],[3375,1125,2250])
    site.hp=2700
    data.replay=recordFrom(game,updateVision(game))
    act(data,{type:'repair',ids:[3],target:site.id})
    run(game,180)
    assert.equal(site.hp,3375)
    verify(data)
  })

  test(profile+' Ishtar stacks with civilization and ranked walls through gate conversion',()=>{
    const data=match(profile,profile==='EE'?14:15),{game}=data
    for(const kind of wonderTypes)assert.equal(buildingHealth(kind,game.players[0]),5250)
    const x=-23.83720930232552,z=9.883720930232684
    act(data,{type:'wallLine',ids,version:game.forts,x,z,endX:x+6.03,endZ:z+2.41})
    run(game,600)
    const wall=game.entities.filter(e=>e.type==='wall')[2]
    assert.equal(wall.hp,675)
    act(data,{type:'build',ids,kind:'ishtar',x:-3.125,z:10})
    const wonder=find(game,'ishtar')
    for(let i=0;i<1800&&wonder.buildLeft;i++)step(game)
    assert.deepEqual([wonder.hp,wall.maxHp,wall.ishtarBase],[5250,1012,675])
    for(const rank of [1,2]){
      act(data,{type:'research',kind:'fortification'+rank,ids:[find(game,'town').id]})
      run(game,90)
    }
    assert.deepEqual([wall.ishtarBase,wall.maxHp],[749,1123])
    wall.hp=500
    data.replay=recordFrom(game,updateVision(game))
    act(data,{type:'openGate',kind:'gate',ids:[wall.id]})
    assert.deepEqual([wall.type,wall.ishtarBase,wall.maxHp,wall.hp],['gate',1287,1930,Math.ceil(500*1930/1123)])
    const saved=verify(data)
    find(saved.game,'gate').ishtarBase=858
    assert.throws(()=>checkSave(saved),/Befestigung/)
    wonder.hp=0
    step(game)
    assert.equal(wall.maxHp,1287)
    assert.equal(wall.ishtarBase,undefined)
    checkSave(data)
  })

  test(profile+' capturing a damaged barracks applies the new owner’s bonus once',()=>{
    const data=match(profile,8),{game}=data
    act(data,{type:'build',ids:[3],kind:'temple',x:-10.125,z:8.25})
    run(game,300)
    const temple=find(game,'temple')
    act(data,{type:'train',ids:[temple.id],kind:'priest'})
    run(game,180)
    act(data,{type:'research',ids:[temple.id],kind:'conversionTarget2'})
    run(game,60)
    const priest=find(game,'priest'),target=find(game,'barracks',1)
    assert.equal(target.maxHp,2250)
    Object.assign(target,{x:priest.x+5,z:priest.z,hp:1500})
    data.replay=recordFrom(game,updateVision(game))
    act(data,{type:'convert',ids:[priest.id],target:target.id})
    run(game,30)
    assert.deepEqual([target.owner,target.hp,target.maxHp],[0,2250,3375])
    verify(data)
  })
}
