import test from 'node:test'
import assert from 'node:assert/strict'
import {botCommands} from '../src/bot.js'
import {createGame,command,step,withRoles} from '../src/sim.js'
import {canTarget,playerView,updateVision} from '../src/visibility.js'

const villagers=game=>game.entities.filter(e=>e.owner===0&&e.type==='villager')

function decide(game,fog){
  const view=playerView(game,0,fog[0])
  const orders=botCommands(view,0)
  const assigned=new Set()
  for(const order of orders){
    for(const w of villagers(view).filter(e=>order.ids.includes(e.id))){
      assert.ok(!assigned.has(w.id),'two assignments for worker '+w.id+' at '+view.tick)
      assigned.add(w.id)
      assert.ok(!w.load,'redirected cargo at '+view.tick)
      if(w.order){
        assert.equal(w.order.type,'gather')
        assert.equal(w.order.returning,false,'interrupted outbound worker at '+view.tick)
        assert.notEqual(order.target,w.order.target,'reissued the same gathering order')
      }
    }
    assert.ok(canTarget(game,fog[0],order))
    assert.equal(command(game,0,order),null,JSON.stringify(order))
  }
  return orders
}

for(const profile of ['EE','AoC']){
  test(profile+' switches surplus miners to food only after delivery and brings food home',()=>{
    const game=withRoles(createGame(2,{profile}),['computer','human'])
    const p=game.players[0],workers=villagers(game)
    const iron=game.entities.find(e=>e.type==='iron')
    Object.assign(p,{food:0,wood:1000,iron:3500,gold:2000})
    assert.equal(command(game,0,{type:'gather',target:iron.id,ids:workers.map(w=>w.id)}),null)
    let fog=updateVision(game),delivered=0,food=0
    const full=new Set(),paid=new Set(),switched=new Set()
    while(game.tick<240){
      if(game.tick%10===0){
        for(const order of decide(game,fog)){
          if(order.type!=='gather'||game.entities.find(e=>e.id===order.target)?.type!=='berries')continue
          for(const id of order.ids)if(workers.some(w=>w.id===id)){
            assert.ok(paid.has(id),'sent a miner away before the iron reached storage')
            switched.add(id)
          }
        }
      }
      const before=p.iron,stock=p.food
      const returning=workers.filter(w=>w.resource==='iron'&&w.load===10)
      for(const w of returning)full.add(w.id)
      step(game)
      fog=updateVision(game,fog)
      for(const w of returning)if(w.load===0)paid.add(w.id)
      delivered+=p.iron-before
      food+=p.food-stock
    }
    assert.equal(full.size,4)
    assert.equal(paid.size,4)
    assert.ok(switched.size>0,'all miners kept collecting surplus iron')
    assert.ok(food>0,'food never reached storage')
    const inTransit=workers.reduce((n,w)=>n+(w.resource==='iron'?w.load??0:0),0)
    assert.equal(delivered+inTransit,iron.maxHp-iron.hp)
  })
}

test('depletion with several partial loads credits each unit once before reassignment',()=>{
  const game=createGame(),workers=villagers(game)
  const iron=game.entities.find(e=>e.type==='iron')
  iron.hp=17
  Object.assign(game.players[0],{food:0,iron:3500,gold:2000,wood:30})
  assert.equal(command(game,0,{type:'gather',target:iron.id,ids:workers.map(w=>w.id)}),null)
  let fog=updateVision(game),delivered=0,partial=0
  while(game.tick<130){
    if(game.tick%10===0){
      const inTransit=workers.filter(w=>w.resource==='iron'&&w.load>0&&w.load<10&&!iron.hp)
      partial=Math.max(partial,inTransit.length)
      decide(game,fog)
    }
    const before=game.players[0].iron
    step(game)
    fog=updateVision(game,fog)
    delivered+=game.players[0].iron-before
  }
  assert.ok(partial>1)
  assert.equal(delivered,17)
  assert.ok(!workers.some(w=>w.resource==='iron'&&w.load))
  assert.ok(workers.some(w=>w.order?.type==='gather'&&w.order.target!==iron.id))
})

test('one visible mine admits at most six workers including orders from the same decision',()=>{
  const game=createGame(),town=game.entities.find(e=>e.type==='town')
  for(let i=0;i<4;i++)assert.equal(command(game,0,{type:'train',kind:'villager',ids:[town.id]}),null)
  while(game.tick<230)step(game)
  const workers=villagers(game),iron=game.entities.find(e=>e.type==='iron')
  assert.equal(workers.length,8)
  // No alternative sources or construction materials on this depleted bank.
  game.entities=game.entities.filter(e=>e.owner>=0||e===iron||e.z<0)
  Object.assign(game.players[0],{wood:0,food:3000,iron:0,gold:3000})
  assert.equal(command(game,0,{type:'gather',target:iron.id,ids:workers.slice(0,5).map(w=>w.id)}),null)
  const fog=updateVision(game)
  decide(game,fog)
  assert.equal(workers.filter(w=>w.order?.target===iron.id).length,6)
  assert.ok(workers.filter(w=>!w.order).length>=2)
})

test('gold shortage attracts workers for the next epoch only until the advance has been paid',()=>{
  const game=createGame(),town=game.entities.find(e=>e.type==='town')
  Object.assign(game.players[0],{food:3000,wood:2000,iron:3500,gold:500})
  assert.equal(command(game,0,{type:'build',ids:[villagers(game)[0].id],kind:'barracks',x:-10,z:9}),null)
  assert.equal(command(game,0,{type:'research',ids:[town.id]}),null)
  while(game.tick<150)step(game)
  const unpaid=structuredClone(game)
  assert.equal(command(game,0,{type:'advance',ids:[town.id]}),null)
  assert.equal(game.players[0].gold,0)
  // Compare identical available stocks with and without a paid advance.
  unpaid.players[0]=structuredClone(game.players[0])
  function sendsToGold(match){
    const fog=updateVision(match)
    const gold=match.entities.find(e=>e.type==='gold')
    return decide(match,fog).some(cmd=>cmd.type==='gather'&&cmd.target===gold.id)
  }
  assert.ok(sendsToGold(unpaid))
  assert.ok(!sendsToGold(game))
})
