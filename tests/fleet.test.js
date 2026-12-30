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
