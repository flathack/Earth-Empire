import test from 'node:test'
import assert from 'node:assert/strict'
import {dockQuote,refitFleet} from '../src/fleet.js'
import {finish} from '../src/production.js'
import {ferryUpgrade} from '../web/cargo.js'
import {frigateUpgrade} from '../web/navy.js'

test('dock charges match both hull menus through the final epoch',()=>{
  for(const profile of ['EE','AoC']){
    const p={},game={settings:{profile},transport:5,navy:2,players:[p]}
    for(let epoch=1;epoch<=15;epoch++)for(let level=0;level<=11;level++){
      Object.assign(p,{epoch,ferryLevel:level,frigateLevel:level})
      const ferry=ferryUpgrade(game,0),armed=frigateUpgrade(game,0)
      assert.deepEqual(dockQuote(game,p,'transport'),ferry&&{paid:{wood:ferry.wood},ticks:ferry.ticks})
      assert.deepEqual(dockQuote(game,p,'warRaft'),armed&&{paid:armed.price,ticks:armed.ticks})
    }
  }
})

test('mixed fleet keeps passengers, cargo, commands and unrelated ships',()=>{
  const base={type:'boat',owner:0,hp:50,maxHp:100}
  const ferry={...base,transport:true,passengers:[8,9],order:{type:'move',x:10,z:12}}
  const fisher={...base,load:7},enemy={...ferry,owner:1},wreck={...ferry,hp:0}
  const entities=[ferry,fisher,enemy,wreck],before=structuredClone(entities)
  const game={transport:5,players:[{}],entities}
  refitFleet(game,0,finish.ferry)
  assert.deepEqual(entities.slice(1),before.slice(1))
  assert.equal(ferry.hp,Math.round(ferry.maxHp/2))
  assert.deepEqual(ferry,{...before[0],hp:ferry.hp,maxHp:ferry.maxHp})
  refitFleet(game,0,finish.fishing)
  assert.equal(fisher.load,7)
  assert.equal(fisher.level,1)
  assert.deepEqual(game.players,[{ferryLevel:1,boatLevel:1}])
})

test('first motor refit replans old paths without losing cargo, effort or legacy orders',()=>{
  const base={type:'boat',owner:0,x:-4,z:-49,hp:100,maxHp:100,level:2,load:7}
  const move={type:'move',x:6,z:-49,portX:6,portZ:-49,path:[]}
  const gather={type:'gather',target:-10,returning:false,effort:52}
  for(const fishing of [2,3]){
    const ships=[{...base,order:{...move}},{...base,order:{...gather,portX:6,portZ:-49,path:[]}},
      {...base,order:{...move,x:3.125}}]
    const game={settings:{mapType:'generated',terrainKind:1,mapSize:2,mapPlayers:2,seed:42},
      fishing,transport:5,players:[{boatLevel:2}],entities:ships}
    const before=structuredClone(ships)
    refitFleet(game,0,finish.fishing)
    assert.ok(ships.every(s=>s.level===3&&s.load===7))
    if(fishing===2)assert.deepEqual(ships.map(s=>s.order),before.map(s=>s.order))
    else{
      assert.equal(ships[0].order,null)
      assert.deepEqual(ships[1].order,gather)
      assert.deepEqual(ships[2].order,{...move,x:3.125,portX:3.125})
    }
  }
})
