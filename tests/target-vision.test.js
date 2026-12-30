import test from 'node:test'
import assert from 'node:assert/strict'
import {canTarget,updateVision} from '../src/visibility.js'
import {targetedSpell} from '../web/faith.js'

for(const contactVision of [0,1]){
  test('order submission and tracking after losing sight, revision '+contactVision,()=>{
    const actor={id:1,owner:0,type:'villager',hp:50,x:0,z:0}
    const target={id:-2,owner:-1,hp:20,x:3,z:0}
    const game={settings:{},players:[{},{}],entities:[actor,target],contactVision}
    for(const [type,kind,faith,entity,needs,tracks] of [
      ...['attack','conscript','heal','cry','convert'].map(t=>[t,null,8,'soldier',true,true]),
      ['gather',null,8,'deer',true,true],
      ['gather',null,8,'carcass',true,false],
      ['gather',null,8,'fish',true,false],
      ['rally',null,8,'tree',true,false],
      ['invoke','storm',6,'soldier',false,false],
      ['invoke','storm',7,'soldier',true,true],
      ['invoke','plague',6,'soldier',true,true],
      ['invoke','quake',8,'soldier',false,false],
    ]){
      game.faith=faith
      if(kind)assert.equal(targetedSpell(game,kind),needs)
      target.type=entity
      target.x=3
      const cmd={type,kind,target:target.id,x:3,z:0}
      actor.order=cmd
      const seen=updateVision(game)
      assert.equal(canTarget(game,seen[0],cmd,0),true)
      assert.equal(actor.order,cmd)
      target.x=40
      const lost=updateVision(game,seen)
      assert.equal(canTarget(game,lost[0],cmd,0),!needs)
      assert.equal(actor.order,tracks?null:cmd)
      assert.equal(canTarget(game,lost[0],{type:'rally',x:40,z:0},0),true)
      assert.equal(canTarget(game,lost[0],{type:'rally',target:null},0),false)
    }
  })
}
