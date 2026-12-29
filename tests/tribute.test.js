import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step,withRoles} from '../src/sim.js'
import {resources,tributeQuote} from '../web/tribute.js'
import {structureID} from '../src/damage.js'
import {updateVision,playerView} from '../src/visibility.js'

const give=(game,gifts,owner=0)=>command(game,owner,{type:'tribute',gifts})
const tick=(game,n)=>{while(n--)step(game)}
const site=(game,type)=>game.entities.find(e=>e.owner===0&&e.type===type)
const construct=game=>command(game,0,{type:'build',ids:[site(game,'villager').id],kind:'university',x:-10,z:8})

for(const profile of ['EE','AoC']){
  test(profile+' original tribute cost matrix and exact stock boundaries',()=>{
    for(const startEpoch of [5,6])for(const key of resources)for(const amount of [100,200,300,500,1000,10000]){
      const game=createGame(2,{profile,startEpoch})
      const [a,b]=game.players
      const gifts=[{to:1,[key]:amount}]
      const cost=amount/100*(startEpoch===5?140:125)
      assert.equal(tributeQuote(gifts,a).total[key],cost)
      const before=b[key]
      a[key]=cost-1
      assert.equal(give(game,gifts),'resources')
      assert.equal(b[key],before)
      a[key]++
      assert.equal(give(game,gifts),null)
      assert.equal(a[key],0)
      assert.equal(b[key],before+amount)
    }
  })
  test(profile+' university prerequisites, price, cancellation and commercial law completion',()=>{
    assert.equal(construct(createGame(2,{profile,startEpoch:2})),'epoch')
    const game=createGame(2,{profile,startEpoch:3})
    const p=game.players[0]
    assert.equal(construct(game),null)
    assert.equal(p.wood,375)
    assert.equal(p.stone,150)
    const university=site(game,'university')
    assert.equal(university.buildLeft,110)
    assert.equal(structureID(profile,'university'),60)
    const order={type:'research',ids:[university.id],kind:'commercialLaw'}
    assert.equal(command(game,0,order),'site')
    tick(game,200)
    assert.equal(university.hp,1000)
    assert.equal(command(game,0,order),'epoch')
    p.epoch=5
    assert.equal(command(game,0,{...order,ids:[site(game,'town').id]}),'site')
    assert.equal(command(game,0,order),null)
    assert.equal(command(game,0,order),'queued')
    assert.equal(p.wood,275)
    assert.equal(p.iron,550)
    assert.equal(command(game,0,{...order,type:'cancel'}),null)
    assert.equal(p.wood,375)
    assert.equal(p.iron,650)
    assert.equal(command(game,0,order),null)
    tick(game,49)
    const gift=[{to:1,food:100}]
    assert.equal(tributeQuote(gift,p).fee.food,40)
    tick(game,1)
    assert.equal(tributeQuote(gift,p).fee.food,25)
    assert.equal(command(game,0,order),'epoch')
    assert.equal(give(game,gift),null)
    assert.equal(p.food,1075)
    assert.equal(game.players[1].food,1300)
    game.entities=game.entities.filter(e=>e.owner!==0||e===university)
    step(game)
    assert.equal(game.winner,1)
  })
}

test('compound gift is atomic across enemies, allies and resources',()=>{
  const game=createGame(3)
  game.teams=[0,0,1]
  const [a,b,c]=game.players
  const gifts=[{to:1,gold:200,stone:100},{to:2,gold:200,iron:300}]
  const original=structuredClone(game)
  assert.equal(give(game,gifts),'resources')
  assert.deepEqual(game,original)
  a.gold=560
  assert.equal(give(game,gifts),null)
  assert.deepEqual([a.gold,a.stone,a.iron,b.gold,b.stone,c.gold,c.iron],[0,60,230,700,300,700,950])
  assert.equal(give(game,gifts),'resources')
  assert.equal(c.gold,700)
  assert.deepEqual(playerView(game,2,updateVision(game)[2]).players,[null,null,c])
})

test('ineligible seats, malformed gifts and integer overflow never partially transfer',()=>{
  const game=withRoles(createGame(6),['human','human','observer','closed','computer','human'])
  game.players[5].resigned=true
  game.players[4].wood=Number.MAX_SAFE_INTEGER
  const before=structuredClone(game)
  for(const gift of [null,{},[],{to:1},{to:0,wood:100},{to:2,wood:100},{to:3,wood:100},
    {to:4,wood:100},{to:5,wood:100},{to:6,wood:100},{to:'1',wood:100},{to:1,tech:100},
    {to:1,constructor:100},{to:1,food:100,fee:0},...[0,-100,1,99,101,1.5,'100',Infinity,NaN,9007199254740900].map(food=>({to:1,food}))]){
    assert.equal(give(game,[gift]),'tribute')
  }
  for(const bad of [null,{},[],[{to:1,wood:100},{to:1,iron:100}],[{to:1,food:100},{to:2,food:100}]]){
    assert.equal(give(game,bad),'tribute')
  }
  for(const owner of [2,3,5])assert.equal(give(game,[{to:1,food:100}],owner),'finished')
  assert.deepEqual(game,before)
  assert.equal(give(game,[{to:4,food:100}]),null)
})

test('same-tick gifts to a full eight-player room cannot spend reserves twice',()=>{
  const game=createGame(8)
  const gifts=game.players.slice(1).map((_,i)=>({to:i+1,food:100}))
  game.players[0].food=980
  assert.equal(give(game,gifts),null)
  assert.equal(give(game,gifts),'resources')
  assert.equal(game.players[0].food,0)
  assert.ok(game.players.slice(1).every(p=>p.food===1300))
  assert.equal(give(game,[{to:0,food:100}],1),null)
  assert.equal(game.players[0].food,100)
  assert.equal(game.players[1].food,1160)
  assert.equal(game.tick,0)
})
