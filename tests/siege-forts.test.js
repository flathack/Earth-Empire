import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,step} from '../src/sim.js'
import {equip} from '../src/army.js'
import {catalogue} from '../web/army.js'
import {repairQuote} from '../src/construction.js'
import {buildingCosts} from '../web/construction.js'
import {updateVision} from '../src/visibility.js'
import {recordFrom,recordOrder,replay,checksum} from '../src/replay.js'
import {checkSave} from '../src/saves.js'

const site={x:-23.83720930232552,z:9.883720930232684}
const expected={
  wall:{hits:10,repairHits:12,heal:5,heals:[5,5,5,5,5,5,5,5,5,5,5,5,5,5]},
  gate:{hits:17,repairHits:18,heal:8,heals:[8,8,8,8,8,5]},
  tower:{hits:20,repairHits:21,heal:9,heals:[9,9,9,9,9]},
}

function prepare(profile,kind){
  const game=createGame(2,{profile,startEpoch:10,stock:'deathmatch'})
  const builder=game.entities.find(e=>e.type==='villager'&&e.owner===0)
  assert.equal(command(game,0,{type:'build',kind,ids:[builder.id],...site}),null)
  const target=game.entities.at(-1)
  assert.equal(target.type,kind)
  while(target.buildLeft)step(game)
  const gun=game.entities.find(e=>e.type==='soldier'&&e.owner===1)
  equip(gun,catalogue(profile).byId.get('trench-mortar'))
  Object.assign(gun,{x:target.x+10,z:target.z})
  const repairer=game.entities.find(e=>e.type==='villager'&&e.owner===0&&e!==builder)
  Object.assign(repairer,{x:target.x+1.3,z:target.z})
  return {game,target,gun,repairer}
}

function begin(game,target,gun){
  const attackTick=game.tick
  assert.equal(command(game,1,{type:'attack',ids:[gun.id],target:target.id}),null)
  return attackTick
}

for(const profile of ['EE','AoC']){
  test(profile+' trench mortars destroy free walls, gates and towers at measured impact ticks',()=>{
    for(const kind of ['wall','gate','tower']){
      const {game,target,gun}=prepare(profile,kind)
      const stock={...game.players[0]}
      const attackTick=begin(game,target,gun)
      const hits=[]
      let destroyedTick=null
      while(game.entities.includes(target)&&game.tick<1000){
        const hp=target.hp
        step(game)
        if(target.hp<hp||!game.entities.includes(target))
          hits.push({tick:game.tick,drop:hp-target.hp})
        if(!game.entities.includes(target))destroyedTick=game.tick
      }
      const spec=expected[kind]
      assert.equal(hits.length,spec.hits,`${profile} ${kind}`)
      assert.equal(hits[0].tick,attackTick+6)
      assert.ok(hits.every((hit,index)=>hit.tick===hits[0].tick+16*index))
      assert.ok(hits.slice(0,-1).every(hit=>hit.drop===45))
      assert.equal(hits.at(-1).drop,target.maxHp-45*(spec.hits-1))
      assert.equal(destroyedTick,hits[0].tick+16*(spec.hits-1))
      assert.equal(game.players[0].stone,stock.stone)
      assert.equal(game.players[0].wood,stock.wood)
    }
  })

  test(profile+' villagers repair fortifications until full health or the third shell',()=>{
    for(const kind of ['wall','gate','tower']){
      const {game,target,gun,repairer}=prepare(profile,kind)
      const spec=expected[kind]
      const maxHp=target.maxHp,repairerMax=repairer.maxHp
      const attackTick=begin(game,target,gun)
      while(target.hp===maxHp)step(game)
      const firstHit=game.tick
      assert.equal(firstHit,attackTick+6)
      assert.equal(target.hp,maxHp-45)
      assert.equal(repairer.hp,repairerMax-45)
      assert.equal(command(game,0,{type:'repair',ids:[repairer.id],target:target.id}),null)
      const heals=[],increments=[],hits=[firstHit],losses=[]
      while(game.entities.includes(target)&&game.tick<1000){
        const hp=target.hp,workerHp=repairer.hp
        step(game)
        if(target.hp>hp){
          heals.push(game.tick)
          increments.push(target.hp-hp)
        }
        if(target.hp<hp||!game.entities.includes(target))hits.push(game.tick)
        if(repairer.hp<workerHp)losses.push(repairer.hp)
      }
      assert.equal(hits.length,spec.repairHits,`${profile} ${kind}`)
      assert.ok(hits.every((tick,index)=>tick===firstHit+16*index))
      assert.deepEqual(increments,spec.heals,`${profile} ${kind} repair increments`)
      const expectedHeals=kind==='wall'
        ? Array.from({length:14},(_,i)=>firstHit+2*(i+1)+(i>=7?2:0))
        : Array.from({length:kind==='gate'?6:5},(_,i)=>firstHit+2*(i+1))
      assert.deepEqual(heals,expectedHeals)
      assert.deepEqual(losses,[repairerMax-90,0])
      if(kind==='wall'){
        assert.equal(repairer.order?.type,'repair')
        assert.equal(repairer.hp,0)
      }else{
        assert.equal(repairer.order,null)
        assert.equal(heals.at(-1),firstHit+(kind==='gate'?12:10))
      }
      assert.equal(game.entities.includes(target),false)
    }
  })

  test(profile+' shell flight against fortifications reproduces after reload',()=>{
    for(const kind of ['wall','gate']){
      const {game,target,gun}=prepare(profile,kind)
      const fog=updateVision(game)
      const data={version:1,seats:[null,null],game,fog,replay:recordFrom(game,fog)}
      const attackTick=game.tick
      const order={type:'attack',ids:[gun.id],target:target.id}
      assert.equal(command(game,1,order),null)
      recordOrder(data,1,1,order)
      step(game)
      assert.equal(game.entities.find(e=>e.id===gun.id).shot.flight,5)
      data.fog=updateVision(game,data.fog)
      const restored=JSON.parse(JSON.stringify(data))
      checkSave(restored)
      for(let i=0;i<24;i++){
        step(game)
        data.fog=updateVision(game,data.fog)
        step(restored.game)
        restored.fog=updateVision(restored.game,restored.fog)
        assert.equal(checksum(restored.game),checksum(game))
      }
      assert.equal(checksum(replay(data.replay,game.tick)),checksum(game))
      assert.equal(game.tick,attackTick+1+24)
      assert.ok(target.hp<target.maxHp||!game.entities.includes(target))
    }
  })
}

test('friendly mortars never damage their own walls in the blast radius',()=>{
  for(const profile of ['EE','AoC']){
    const {game,target,gun}=prepare(profile,'wall')
    const enemy=game.entities.find(e=>e.type==='barracks'&&e.owner===1)
    Object.assign(enemy,{x:target.x+1.3,z:target.z,hp:1500,maxHp:1500})
    const friendly=game.entities.find(e=>e.type==='soldier'&&e.owner===0)
    equip(friendly,catalogue(profile).byId.get('trench-mortar'))
    Object.assign(friendly,{x:enemy.x+10,z:enemy.z})
    assert.equal(command(game,0,{type:'attack',ids:[friendly.id],target:enemy.id}),null)
    let shot=false
    for(let i=0;i<20;i++){
      step(game)
      if(game.entities.includes(enemy)&&enemy.hp<1500)shot=true
    }
    assert.equal(shot,true)
    assert.equal(target.hp,target.maxHp)
    assert.equal(enemy.hp,1500-45)
  }
})

test('fortification repair quotes use the measured per-worker health and resource rounding',()=>{
  for(const [kind,hp] of [['wall',5],['gate',8],['tower',9]]){
    const game=createGame(2,{startEpoch:10,stock:'deathmatch'})
    const builder=game.entities.find(e=>e.type==='villager'&&e.owner===0)
    assert.equal(command(game,0,{type:'build',kind,ids:[builder.id],...site}),null)
    const target=game.entities.at(-1)
    const maxHp=target.maxHp
    for(const [key,cost] of Object.entries(buildingCosts[kind])){
      const quote=repairQuote(maxHp,maxHp,1,cost)
      assert.equal(quote.hp,hp)
      assert.equal(quote.required,kind==='tower'&&key==='stone'?1:0)
      assert.equal(quote.charge,0)
    }
  }
})
