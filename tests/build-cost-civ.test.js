import test from 'node:test'
import assert from 'node:assert/strict'
import {configure} from '../src/lobby.js'
import {createGame,command,step} from '../src/sim.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {checksum,recordFrom,recordOrder,replay} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import {buildPrice,buildTicks,buildingCosts,buildings,refund} from '../web/construction.js'
import {choiceVersion,points} from '../web/civilizations.js'

const time=2**21,cost=2**22,both=time+cost
const choice=(profile,bits)=>({profile,preset:0,version:18,mask:[0,0,bits]})

function match(profile,startEpoch=profile==='EE'?14:15){
  const game=createGame(2,{profile,startEpoch,stock:'deathmatch',civilizations:'custom'})
  const data={game,seats:['a','b'],version:1,lobby:[0,1],roles:['human','human'],choices:[null,null]}
  const room={data,ready:[false,false],clients:new Map([0,1].map(i=>[i,{readyState:1}]))}
  const submit=(i,msg)=>assert.equal(configure(room,i,msg,()=>true),undefined)
  submit(0,{type:'civilization',choice:choice(profile,both)})
  submit(1,{type:'civilization',choice:{profile,preset:0,version:1,mask:1}})
  for(const i of [0,1])submit(i,{type:'ready',ready:true})
  submit(0,{type:'start'})
  return room.data
}
function act(data,cmd){
  assert.equal(command(data.game,0,cmd),null)
  recordOrder(data,0,data.replay.orders.length+1,cmd)
}
function rejectDuration(saved,site,ticks){
  saved.game.entities.find(e=>e.id===site.id).buildTotal=ticks
  // Recreate the envelope so that stale checksums cannot mask invalid durations.
  const {payload,format}=encodeMatch(saved)
  assert.throws(()=>checkSave({...payload,format}))
}
function verify(data){
  data.fog=updateVision(data.game,data.fog)
  const {payload,format}=JSON.parse(JSON.stringify(encodeMatch(data)))
  const saved={...payload,format}
  checkSave(saved)
  assert.equal(checksum(replay(saved.replay,saved.game.tick)),checksum(data.game))
  return saved
}

test('building time and material discounts share the building group surcharge',()=>{
  for(const [bits,price] of [[time,4],[cost,11],[both,18],[31*2**18,63]]){
    assert.equal(choiceVersion([0,0,bits]),18)
    assert.equal(points([0,0,bits]),price)
  }
  assert.equal(points([0,0,2**24]),-1)
})

for(const profile of ['EE','AoC']){
  test(profile+' discounts apply independently to every structure and resource',()=>{
    for(const bits of [time,cost,both]){
      const p={civilization:choice(profile,bits)}
      for(const [kind,spec] of Object.entries(buildings)){
        const price=Object.fromEntries(Object.entries(buildingCosts[kind]).map(([key,n])=>
          [key,bits&cost?Math.round(n*85/100):n]))
        assert.deepEqual(buildPrice(kind,p,4),price,kind)
        assert.equal(buildTicks(kind,p,4),bits&time?Math.round(spec.ticks*70/100):spec.ticks,kind)
      }
    }
  })

  test(profile+' partial and queued refunds never exceed the discounted reservation',()=>{
    const data=match(profile),{game}=data,p=game.players[0]
    const wood=p.wood,stone=p.stone
    const order={type:'build',ids:[3],kind:'house',x:-10.125,z:8.25}
    p.wood=42
    const before=checksum(game)
    assert.equal(command(game,0,order),'resources')
    assert.equal(checksum(game),before)
    p.wood=wood
    act(data,order)
    const site=game.entities.at(-1)
    assert.deepEqual([site.x,site.z,site.buildTotal,site.buildLeft],[order.x,order.z,49,49])
    assert.deepEqual([wood-p.wood,stone-p.stone],[43,34])
    act(data,{...order,x:-17.625,z:9.75,append:true})
    const plan=game.entities.at(-1)
    assert.ok(plan.planned)
    assert.deepEqual([wood-p.wood,stone-p.stone],[86,68])
    for(let i=0;i<12;i++)step(game)
    assert.ok(site.buildLeft>0&&site.buildLeft<49)
    assert.equal(plan.buildLeft,49)
    const saved=verify(data)
    rejectDuration(saved,site,70)
    act(data,{type:'abandon',ids:[plan.id]})
    assert.deepEqual([wood-p.wood,stone-p.stone],[43,34])
    const credit=[43,34].map(n=>Math.floor(n*site.buildLeft/49))
    assert.deepEqual(['wood','stone'].map(key=>refund(site,key,game.forts,p)),credit)
    act(data,{type:'abandon',ids:[site.id]})
    assert.deepEqual([p.wood,p.stone],[wood-43+credit[0],stone-34+credit[1]])
    verify(data)
  })

  test(profile+' a freely placed wall line reserves every segment or none and converts at no extra cost',()=>{
    const data=match(profile),{game}=data,p=game.players[0],stone=p.stone
    const x=-23.83720930232552,z=9.883720930232684
    const line={type:'wallLine',ids:[3,4,5,6],version:game.forts,x,z,endX:x+6.03,endZ:z+2.41}
    p.stone=64
    const before=checksum(game)
    assert.equal(command(game,0,line),'resources')
    assert.equal(checksum(game),before)
    p.stone=stone
    act(data,line)
    const walls=game.entities.filter(e=>e.type==='wall')
    assert.equal(walls.length,5)
    assert.equal(stone-p.stone,65)
    assert.ok(walls.every(e=>e.buildTotal===25&&e.buildLeft===25))
    assert.deepEqual([walls[0].x,walls[0].z],[x,z])
    const saved=verify(data)
    for(let i=0;i<600;i++){
      step(game)
      step(saved.game)
    }
    assert.equal(checksum(game),checksum(saved.game))
    const wall=walls[2],wood=p.wood
    act(data,{type:'openGate',kind:'gate',ids:[wall.id]})
    assert.deepEqual([wall.type,wall.buildTotal,wall.buildLeft],['gate',63,0])
    assert.deepEqual([p.wood,p.stone],[wood,stone-65])
    const converted=verify(data)
    rejectDuration(converted,wall,90)
  })

  test(profile+' workshop and wonder saves enforce discounted durations and payments',()=>{
    const data=match(profile),{game}=data,p=game.players[0]
    for(const [kind,x,z,ticks,price] of [
      ['siege',-10.125,8.25,77,{wood:234}],
      ['ishtar',-3.125,10,1260,{wood:425,stone:425,iron:425}]
    ]){
      const stock={...p}
      act(data,{type:'build',ids:[3],kind,x,z})
      const site=game.entities.at(-1)
      assert.equal(site.buildTotal,ticks)
      for(const [key,n] of Object.entries(price))assert.equal(stock[key]-p[key],n)
      const saved=verify(data)
      rejectDuration(saved,site,buildings[kind].ticks)
      act(data,{type:'abandon',ids:[site.id]})
      for(const key of Object.keys(price))assert.equal(p[key],stock[key])
    }
    verify(data)
  })

  test(profile+' capturing a workshop changes its saved duration without restarting construction',()=>{
    const data=match(profile,8),{game}=data
    act(data,{type:'build',ids:[3],kind:'temple',x:-10.125,z:8.25})
    const temple=game.entities.at(-1)
    const builder=game.entities.find(e=>e.type==='villager'&&e.owner===1)
    assert.equal(command(game,1,{type:'build',ids:[builder.id],kind:'siege',x:10.125,z:-8.25}),null)
    const site=game.entities.at(-1)
    for(let i=0;i<300;i++)step(game)
    assert.deepEqual([site.buildLeft,site.buildTotal],[0,110])
    assert.equal(command(game,0,{type:'train',ids:[temple.id],kind:'priest'}),null)
    for(let i=0;i<180;i++)step(game)
    const priest=game.entities.find(e=>e.type==='priest'&&e.owner===0)
    assert.equal(command(game,0,{type:'research',ids:[temple.id],kind:'conversionTarget2'}),null)
    for(let i=0;i<60;i++)step(game)
    Object.assign(priest,{x:site.x-5,z:site.z})
    data.replay=recordFrom(game,updateVision(game))
    act(data,{type:'convert',ids:[priest.id],target:site.id})
    for(let i=0;i<30;i++)step(game)
    assert.deepEqual([site.owner,site.buildLeft,site.buildTotal],[0,0,77])
    verify(data)
  })
}
