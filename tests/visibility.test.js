import {command,createGame,step} from '../src/sim.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { broadcastViews, updateVision, playerView, canTarget, seesContact } from '../src/visibility.js'

const entity = (id, type, owner, x, z = 0) => ({ id, type, owner, x, z, hp: 100, maxHp: 100 })
const scenario = (...entities) => ({ players: [{ gold: 50 }, { gold: 200 }], entities, nextId: 99 })
const at = (vision, x, z) => vision[(z + 50) * 100 + x + 50]

test('grid is row-major, clipped at both boundaries, with separate town and unit ranges', () => {
  const game = scenario(entity(1, 'town', 0, -50, 0), entity(2, 'soldier', 1, 50, 50))
  const [a, b] = updateVision(game)
  assert.equal(a.vision.length, 10000)
  assert.equal(at(a.vision, -33, 0), '2')
  assert.equal(at(a.vision, -33, 1), '0')
  assert.equal(at(a.vision, 49, -1), '0')
  assert.equal(at(b.vision, 49, 37), '2')
  assert.equal(at(b.vision, 49, 36), '0')
  assert.equal(at(b.vision, -50, 49), '0')
  const [revealed] = updateVision(game, [], true)
  assert.equal(at(revealed.vision, 49, 49), '1')
  assert.deepEqual(playerView(game, 0, revealed).entities, [game.entities[0]])
})

test('leaving sight hides moving units, cancels pursuit and freezes last known buildings and resources', () => {
  const scout = entity(1, 'soldier', 0, 0)
  const enemy = entity(2, 'soldier', 1, 10)
  const town = entity(3, 'town', 1, 9)
  const mine = entity(4, 'gold', -1, 7)
  const game = scenario(scout, enemy, town, mine)
  scout.order = { type:'attack', target:2 }
  enemy.order = { type:'move', x:30, z:40 }
  town.queue = [{ kind:'villager' }]
  let fog = updateVision(game)
  const first = playerView(game, 0, fog[0])
  assert.equal(first.entities.length, 4)
  assert.deepEqual(first.players, [{ gold:50 }, null])
  assert.ok(!('nextId' in first))
  assert.ok(!('order' in first.entities[1]))
  assert.ok(!('queue' in first.entities[2]))
  assert.ok(canTarget(game, fog[0], scout.order))
  scout.x = -30
  town.hp = 20
  mine.hp = 1
  fog = updateVision(game, fog)
  assert.equal(scout.order, null)
  assert.equal(at(fog[0].vision, 10, 0), '1')
  assert.ok(!canTarget(game, fog[0], { type:'attack', target:2 }))
  assert.ok(!canTarget(game, fog[0], { type:'gather', target:4 }))
  game.entities = [scout, mine]
  fog = updateVision(game, JSON.parse(JSON.stringify(fog)))
  const outOfSight = playerView(game, 0, fog[0])
  assert.deepEqual(outOfSight.entities.map(e => [e.id, e.hp, !!e.remembered]),
    [[1,100,false],[3,100,true],[4,100,true]])
  scout.x = 0
  fog = updateVision(game, fog)
  const back = playerView(game, 0, fog[0])
  assert.deepEqual(back.entities.map(e => [e.id, e.hp, !!e.remembered]), [[1,100,false],[4,1,false]])
  scout.hp = 0
  assert.ok(!updateVision(game, fog)[0].vision.includes('2'))
})

test('revealing terrain never exposes unseen settlements, resources or soldiers',()=>{
  const scout=entity(1,'villager',0,-32)
  const soldier=entity(2,'soldier',1,32)
  const town=entity(3,'town',1,36)
  const mine=entity(4,'gold',-1,36)
  const game=scenario(scout,soldier,town,mine)
  game.settings={revealMap:true}
  let fog=updateVision(game)
  const view=()=>playerView(game,0,fog[0])
  assert.deepEqual(view().entities,[scout])
  assert.equal(at(view().vision,36,0),'1')
  assert.equal(canTarget(game,fog[0],{type:'attack',target:2}),false)
  assert.equal(canTarget(game,fog[0],{type:'gather',target:4}),false)
  scout.x=30
  fog=updateVision(game,fog)
  assert.equal(view().entities.length,4)
  scout.x=-32
  fog=updateVision(game,fog)
  town.hp=50
  mine.hp=0
  fog=updateVision(game,fog)
  assert.deepEqual(view().entities.map(e=>[e.id,e.hp,!!e.remembered]),
    [[1,100,false],[3,100,true],[4,100,true]])
})

test('only current shots with two visible endpoints survive a player snapshot',()=>{
  const archer=entity(1,'archer',0,0)
  const enemy=entity(2,'soldier',1,10)
  const game=scenario(archer,enemy)
  game.tick=7
  game.settings={revealMap:true}
  archer.shot={tick:7,target:2}
  const view=()=>playerView(game,0,updateVision(game)[0]).entities[0]
  assert.deepEqual(view().shot,archer.shot)
  enemy.x=20
  assert.ok(!('shot' in view()))
  enemy.x=10
  game.tick++
  assert.ok(!('shot' in view()))
  assert.deepEqual(archer.shot,{tick:7,target:2})
})

for(const settings of [{profile:'EE'},{profile:'AoC'},{profile:'EE',mapType:'plains',seed:42},{profile:'AoC',mapType:'plains',seed:42}]){
  test(settings.profile+' sight at both banks, bridge and open ground on '+(settings.mapType??'river'),()=>{
    // Compare the entire mask with an independent circle at each position.
    // Units on the banks look across water at x=20, across the ford at x=0.
    for(const x of [0,20])for(const direction of [-1,1]){
      const z=direction*6
      const scout=entity(1,'villager',0,x,z)
      const enemy=entity(2,'soldier',1,x,-z)
      const game={...scenario(scout,enemy),settings}
      const command={type:'attack',target:enemy.id}
      const [first]=updateVision(game)
      assert.equal(first.vision.split('2').length-1,441)
      for(let row=-50;row<50;row++)for(let col=-50;col<50;col++){
        const expected=(col-x)**2+(row-z)**2<=144
        assert.equal(at(first.vision,col,row)==='2',expected)
        assert.equal(seesContact(scout,{x:col,z:row}),expected)
      }
      assert.ok(canTarget(game,first,command))
      assert.ok(playerView(game,0,first).entities.some(e=>e.id===enemy.id))
      enemy.z-=direction
      assert.equal(canTarget(game,first,command),false)
      assert.deepEqual(playerView(game,0,first).entities,[scout])
    }
  })
}

test('the last allied scout dying removes pursuit, live contacts and shots in the same update',()=>{
  const attacker=entity(1,'soldier',0,-32,7)
  const scout=entity(2,'villager',1,20,6)
  const ally=entity(3,'soldier',1,20,5)
  const enemy=entity(4,'soldier',2,20,-6)
  const town=entity(5,'town',2,20,-5)
  const game={players:[{},{},{}],teams:[0,0,2],tick:9,entities:[attacker,scout,ally,enemy,town]}
  const order={type:'attack',target:enemy.id}
  attacker.order=order
  let fog=updateVision(game)
  scout.hp=0
  fog=updateVision(game,fog)
  assert.ok(canTarget(game,fog[0],order))
  assert.equal(attacker.order,order)
  ally.hp=0
  attacker.shot={tick:9,target:enemy.id}
  town.hp=10
  fog=updateVision(game,fog)
  assert.equal(attacker.order,null)
  assert.equal(canTarget(game,fog[0],order),false)
  assert.equal(at(fog[0].vision,20,-6),'1')
  const view=playerView(game,0,fog[0])
  assert.ok(!view.entities.some(e=>e.id===enemy.id))
  assert.ok(!view.entities[0].shot)
  assert.deepEqual(view.entities.filter(e=>e.remembered).map(e=>[e.id,e.hp]),[[5,100]])
})

test('changing alliances shares current sight only and keeps independent exploration after reload',()=>{
  const local=entity(1,'villager',0,-30,10)
  const scout=entity(2,'soldier',1,0,6)
  const enemy=entity(3,'soldier',2,0,-6)
  const town=entity(4,'town',2,0,-5)
  const game={players:[{},{},{}],teams:[0,1,2],entities:[local,scout,enemy,town]}
  const order={type:'attack',target:3}
  let fog=updateVision(game)
  assert.equal(at(fog[0].vision,0,-6),'0')
  scout.x=30
  game.teams[1]=0
  fog=updateVision(game,fog)
  assert.equal(at(fog[1].vision,0,-6),'1')
  assert.equal(at(fog[0].vision,0,-6),'0')
  assert.ok(!fog[0].known.some(e=>e.id===4))
  scout.x=0
  fog=updateVision(game,fog)
  assert.ok(canTarget(game,fog[0],order))
  game.teams[1]=1
  town.hp=70
  fog=updateVision(game,JSON.parse(JSON.stringify(fog)))
  assert.equal(at(fog[0].vision,0,-6),'1')
  assert.equal(canTarget(game,fog[0],order),false)
  assert.equal(fog[0].known.find(e=>e.id===4).hp,100)
  assert.equal(fog[1].known.find(e=>e.id===4).hp,70)
  game.teams[1]=0
  fog=updateVision(game,fog)
  assert.ok(canTarget(game,fog[0],order))
  assert.equal(fog[0].known.find(e=>e.id===4).hp,70)
})

test('attack-move drops hidden target IDs from outgoing orders without changing the simulation',()=>{
  const guard=entity(1,'soldier',0,0,6)
  const enemy=entity(2,'soldier',1,0,-6)
  guard.order={type:'move',engage:true,x:0,z:-20,target:2}
  const game=scenario(guard,enemy)
  const first=updateVision(game)
  assert.equal(playerView(game,0,first[0]).entities[0].order.target,2)
  enemy.z=-7
  const next=updateVision(game,first)
  const before=structuredClone(game)
  const view=playerView(game,0,next[0])
  assert.deepEqual(view.entities.map(e=>e.id),[1])
  assert.deepEqual(view.entities[0].order,{type:'move',engage:true,x:0,z:-20})
  assert.deepEqual(game,before)
})

for(const settings of [{},{mapType:'plains',seed:42}]){
  test('a moving scout reveals and loses contacts on '+(settings.mapType??'river'),()=>{
    const game=createGame(2,settings)
    const [scout,enemy]=[0,1].map(owner=>game.entities.find(e=>e.owner===owner&&e.type==='villager'))
    game.entities=[scout,enemy]
    Object.assign(scout,{x:20,z:14})
    Object.assign(enemy,{x:20,z:-19})
    const target={type:'attack',target:enemy.id}
    let fog=updateVision(game),crossing=false
    const changes=[false]
    for(const z of [-14,14]){
      assert.equal(command(game,0,{type:'move',ids:[scout.id],x:20,z}),null)
      for(let elapsed=0;scout.order&&elapsed<400;elapsed++){
        step(game)
        fog=updateVision(game,fog)
        if(Math.abs(scout.z)<4){
          crossing=true
          assert.ok(settings.mapType?Math.abs(scout.x-20)<1:Math.abs(scout.x)<5)
        }
        const visible=canTarget(game,fog[0],target)
        assert.equal(visible,seesContact(scout,enemy),'target at tick '+game.tick)
        assert.equal(playerView(game,0,fog[0]).entities.some(e=>e.id===enemy.id),visible)
        if(changes.at(-1)!==visible)changes.push(visible)
      }
      assert.equal(scout.order,null)
    }
    assert.ok(crossing)
    assert.deepEqual(changes,[false,true,false])
    assert.equal(at(fog[0].vision,enemy.x,enemy.z),'1')
  })
}

test('WASM scratch space cannot pass exploration between seats or rooms',()=>{
  const game=scenario(entity(1,'town',0,0))
  const previous=updateVision(game)
  assert.ok(previous[0].vision.includes('2'))
  assert.equal(previous[1].vision,'0'.repeat(10000))
  for(const vision of ['2'.repeat(99),'2'.repeat(9999)+'x','2'.repeat(10001)]){
    assert.throws(()=>updateVision(game,[{vision,known:[]}]),/Invalid exploration/)
  }
  assert.equal(updateVision(scenario())[0].vision,'0'.repeat(10000))
  assert.equal(updateVision(scenario(),previous)[0].vision,previous[0].vision.replaceAll('2','1'))
})

test('old contact records cannot restore hidden units or private building fields',()=>{
  const game=scenario(entity(1,'villager',0,-32))
  const site={...entity(2,'town',1,32),queue:[{kind:'soldier'}],rally:{type:'move',x:2,z:5}}
  const known=[site,entity(3,'soldier',1,32),{...site,id:4,planned:true}]
  assert.deepEqual(playerView(game,0,{known,vision:'0'.repeat(10000)},true).entities,game.entities)
  const memory=playerView(game,0,{known,vision:'1'.repeat(10000)}).entities
  assert.deepEqual(memory,[game.entities[0],{...entity(2,'town',1,32),remembered:true}])
  assert.deepEqual(playerView(game,0,{known,vision:'2'.repeat(10000)}).entities,game.entities)
})

test('broadcast reuse isolates private orders, hidden targets and wonder contacts in both seat orders',()=>{
  const shooter={...entity(1,'soldier',0,0),order:{type:'attack',target:2},shot:{tick:1,target:2}}
  const target=entity(2,'soldier',1,20)
  const town={...entity(3,'town',1,25),queue:['secret']}
  const game={...scenario(shooter,target,town,entity(4,'alexandria',0,-2),
    entity(5,'soldier',2,1),{...entity(6,'town',0,3),planned:true}),
    tick:1,wonders:1,players:[{},{},{},{},{}],roles:['human','human','human','observer','closed']}
  const fog=updateVision(game)
  for(const order of [[3,2,1,0,4],[0,1,4,2,3]]){
    const view=broadcastViews(game)
    const packets=order.map(i=>view(i,fog[i]))
    for(const [index,seat] of order.entries()){
      assert.equal(JSON.stringify(packets[index]),JSON.stringify(playerView(game,seat,fog[seat])))
    }
    const contact=(seat,id)=>packets[order.indexOf(seat)].entities.find(e=>e.id===id)
    assert.deepEqual(contact(3,1).shot,shooter.shot)
    assert.equal(contact(2,1).shot,undefined)
    assert.equal(contact(2,1).order,undefined)
    assert.equal(contact(0,3).wonderContact,true)
    assert.equal(contact(3,3).wonderContact,undefined)
    assert.equal(contact(3,3).queue,undefined)
    assert.equal(contact(3,6),undefined)
    assert.equal(contact(4,1),undefined)
  }
  town.hp=8
  assert.equal(broadcastViews(game)(3,fog[3]).entities.find(e=>e.id===3).hp,8)
})

test('Stinger trails reveal no coordinates beyond the viewer’s sight',()=>{
  const shooter={...entity(1,'soldier',1,10),unit:'stinger',shot:{tick:7,air:true,x:15,z:0}}
  const viewer=entity(2,'soldier',0,0)
  const game={...scenario(shooter,viewer),tick:7,volley:2,contactVision:1}
  const fog=updateVision(game)
  const enemy=playerView(game,0,fog[0]),own=playerView(game,1,fog[1])
  assert.equal(enemy.entities.find(e=>e.id===1).shot,undefined)
  assert.equal(enemy.airDefense,undefined)
  assert.deepEqual(own.entities.find(e=>e.id===1).shot,shooter.shot)
  assert.equal(own.airDefense,1)
  shooter.shot.x=11
  assert.deepEqual(playerView(game,0,fog[0]).entities.find(e=>e.id===1).shot,shooter.shot)
})
