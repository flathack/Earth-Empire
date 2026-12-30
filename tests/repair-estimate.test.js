import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,step} from '../src/sim.js'
import {repair} from '../src/construction.js'
import {repairCosts,repairEstimate} from '../web/construction.js'

for(const profile of ['EE','AoC'])test(profile+' repair estimate covers every actual debit, including a short last contribution',()=>{
  const game=createGame(2,{profile})
  const builder=game.entities.find(e=>e.type==='villager'&&e.owner===0)
  assert.equal(command(game,0,{type:'build',kind:'tower',ids:[builder.id],x:-23.83,z:9.88}),null)
  const tower=game.entities.at(-1)
  assert.deepEqual(repairEstimate(tower,1,game.players[0],game.forts),[])
  for(let i=0;tower.buildLeft&&i<500;i++)step(game)
  assert.equal(tower.buildLeft,0)
  assert.deepEqual(repairEstimate(tower,1,game.players[0],game.forts),[])
  tower.hp-=10
  const p=game.players[0]
  p.stone=0
  assert.deepEqual(repairEstimate(tower,1,p,game.forts),[
    {key:'stone',required:1,charge:0,shortfall:1},
    {key:'wood',required:0,charge:0,shortfall:0}
  ])
  const issue=()=>command(game,0,{type:'repair',ids:[builder.id],target:tower.id})
  assert.equal(issue(),null)
  for(let i=0;builder.order&&i<100;i++)step(game)
  assert.equal(builder.order,null)
  assert.equal(tower.hp,890)
  p.stone=1
  assert.equal(issue(),null)
  for(let i=0;builder.order&&i<100;i++)step(game)
  assert.equal(tower.hp,900)
  assert.equal(p.stone,1)
  for(const revision of [1,2])for(const crew of [1,2,4,8]){
    for(const [type,maxHp] of [['town',4000],['capital',5000],['barracks',1500],['tower',900],['gate',750],['house',500],['temple',1000]]){
      const site={type,maxHp,hp:3}
      const workers=Array.from({length:crew},()=>({hp:65,order:{type:'repair'}}))
      const forecast=repairEstimate(site,crew,{wood:0,stone:0},revision)
      assert.ok(forecast.length)
      const stock=Object.fromEntries(forecast.map(r=>[r.key,r.required]))
      for(let i=0;site.hp<maxHp&&i<600;i++){
        repair(site,workers,stock,repairCosts(type,revision))
      }
      assert.equal(site.hp,maxHp)
      for(const row of forecast){
        assert.equal(row.required,row.shortfall)
        assert.equal(stock[row.key],row.required-row.charge)
      }
    }
  }
})

test('building cost discount applies equally to repair preview and worker charges',()=>{
  const player={wood:0,stone:0,civilization:{version:18,mask:[0,0,2**22]}}
  assert.deepEqual(repairCosts('capital',4,player),{wood:85})
  assert.deepEqual(repairCosts('house',4,player),{wood:43,stone:34})
  const site={type:'barracks',hp:750,maxHp:1500}
  const workers=[{hp:65,order:{type:'repair'}}]
  const [quote]=repairEstimate(site,1,player,4)
  assert.equal(quote.charge,50)
  player.wood=quote.required
  for(let i=0;i<100;i++)repair(site,workers,player,repairCosts(site.type,4,player))
  assert.equal(site.hp,1500)
  assert.equal(player.wood,quote.required-quote.charge)
})
