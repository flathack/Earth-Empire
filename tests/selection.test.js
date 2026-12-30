import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame} from '../src/sim.js'
import {selectCommand} from '../src/selection.js'

test('all eight seats select in world order and retain references across room changes',()=>{
  const world=Array.from({length:4096},(_,i)=>({id:2**32+i+1,owner:i%8,type:'soldier'}))
  for(let seat=0;seat<8;seat++){
    const own=world.filter(e=>e.owner===seat)
    const enemy=world[(seat+1)%8]
    for(const n of [1,2,32,199,200]){
      const group=own.slice(0,n)
      const ids=group.map(e=>e.id).reverse()
      const chosen=selectCommand(world,seat,{ids,target:enemy.id})
      assert.equal(chosen.units.length,n)
      assert.equal(chosen.candidate,enemy)
      assert.ok(chosen.soldiers&&chosen.land&&chosen.board)
      assert.equal(selectCommand(world,seat,{ids:[...ids.slice(0,199),enemy.id]}).error,'ownership')
      const nextRoom=[{...group[0]}]
      assert.equal(selectCommand(nextRoom,seat,{ids:[ids.at(-1)]}).units[0],nextRoom[0])
      group.forEach((unit,i)=>assert.equal(chosen.units[i],unit))
    }
  }
})

test('the wire limit applies before deduplication and malformed IDs never alias real objects',()=>{
  const world=[{id:1,owner:0,type:'villager'},{id:Number.MAX_SAFE_INTEGER,owner:0,type:'soldier'}]
  const select=(ids,target)=>selectCommand(world,0,{ids,target})
  for(const ids of [null,undefined,{},[],Array(201).fill(1)])assert.equal(select(ids).error,'invalid')
  assert.deepEqual(select(Array(200).fill(1)).units,[world[0]])
  assert.equal(select([Number.MAX_SAFE_INTEGER]).units[0],world[1])
  for(const bad of ['1',true,1.1,null,undefined,{},[1],0,-1,NaN,Infinity,2**32+1,2**53]){
    assert.equal(select([1,bad]).error,'ownership')
    assert.equal(select([1],bad).candidate,undefined)
  }
  assert.equal(selectCommand([world[0],world[0]],0,{ids:[1,2]}).error,'ownership')
})

for(const profile of ['EE','AoC'])test(profile+' mixed groups reject atomically, repeats affect only the selected object',()=>{
  const game=createGame(2,{profile})
  const get=(type,owner=0)=>game.entities.find(e=>e.type===type&&e.owner===owner)
  const worker=get('villager'),soldier=get('soldier'),town=get('town'),foreign=get('villager',1)
  const before=structuredClone(game)
  for(const [type,other,error] of [['move',foreign,'ownership'],['move',town,'unit'],
    ['build',soldier,'villager'],['repair',soldier,'villager'],['gather',soldier,'villager'],
    ['stop',foreign,'ownership'],['train',foreign,'ownership']]){
    assert.equal(command(game,0,{type,ids:[worker.id,other.id],x:2,z:23}),error)
    assert.deepEqual(game,before)
  }
  const move={type:'move',x:3.125,z:12.75,ids:Array(200).fill(worker.id)}
  assert.equal(command(game,0,move),null)
  assert.deepEqual(worker.order,{type:'move',x:move.x,z:move.z})
  const once=structuredClone(game)
  assert.equal(command(game,0,{...move,append:true,ids:[...move.ids,worker.id]}),'invalid')
  assert.deepEqual(game,once)
})

test('wildlife IDs keep their sign for hunting and fishing without becoming controllable',()=>{
  const {entities}=createGame(2)
  for(const type of ['fish','deer']){
    const animal=entities.find(e=>e.type===type)
    assert.ok(animal.id<0)
    const worker=entities.find(e=>e.owner===0&&e.type==='villager')
    const result=selectCommand(entities,0,{ids:[worker.id],target:animal.id})
    assert.equal(result.candidate,animal)
    assert.equal(selectCommand(entities,0,{ids:[animal.id]}).error,'ownership')
  }
})
