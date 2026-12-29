import {presetChoice} from '../web/civilizations.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {forecast} from '../src/workforce.js'
import {defaultTroop,barracksOptions} from '../web/army.js'

function scenario(epoch=3){
  const view=createGame(2),p=view.players[0]
  p.epoch=epoch
  const own=type=>view.entities.filter(e=>e.owner===0&&e.type===type)
  return {view,player:0,town:own('town')[0],barracks:own('barracks'),
    troops:own('soldier'),workers:own('villager'),orders:[],limit:6,
    troop:defaultTroop('EE',p),offers:barracksOptions('EE',p).upgrade}
}

test('training and research leave the forecast as soon as paid',()=>{
  const plan=scenario()
  const initial=forecast(plan)
  assert.equal(initial.growth.food,200)
  assert.equal(initial.growth.wood,100)
  assert.equal(initial.military.iron,120)
  plan.orders=[{type:'train',kind:'villager'},{type:'train',kind:'spearman'}]
  const paid=forecast(plan)
  assert.equal(paid.growth.food,150)
  assert.equal(paid.military.iron,90)
  plan.orders=[]
  plan.town.queue.push({kind:'villager'})
  plan.barracks[0].queue.push({kind:'soldier',unit:'spearman'})
  assert.deepEqual(forecast(plan),paid)
  plan.town.queue.push({kind:'research'})
  assert.equal(forecast(plan).growth.food,50)
  assert.equal(forecast(plan).growth.wood,0)
})

test('one upgrade for both spearmen, no charge after commitment',()=>{
  const plan=scenario(4)
  plan.limit=2
  assert.equal(forecast(plan).military.iron,55)
  plan.orders=[{type:'upgrade',kind:'phalanx'}]
  assert.equal(forecast(plan).military.iron,0)
  plan.orders=[]
  plan.barracks[0].queue.push({kind:'upgrade',unit:'phalanx'})
  assert.equal(forecast(plan).military.iron,0)
})

test('planned and queued units share the last two population slots',()=>{
  const plan=scenario()
  plan.view.settings.worldLimit=16
  plan.orders=[{type:'train',kind:'spearman'}]
  plan.barracks[0].queue.push({kind:'soldier',unit:'spearman'})
  assert.equal(forecast(plan).growth.food,100)
  assert.equal(forecast(plan).military.iron,0)
})

test('the next age includes only missing barracks and an unpaid advance',()=>{
  const plan=scenario()
  plan.next={price:{food:1000,gold:500,iron:500},required:2}
  const before=forecast(plan).growth
  assert.deepEqual(before,{food:1200,wood:325,stone:0,gold:500,iron:500})
  plan.orders.push({type:'build',kind:'barracks'})
  assert.equal(forecast(plan).growth.wood,100)
  plan.orders.push({type:'advance'})
  const paid=forecast(plan).growth
  assert.deepEqual(paid,{food:200,wood:100,stone:0,gold:0,iron:0})
  plan.orders=[]
  plan.town.queue.push({kind:'advance'})
  assert.deepEqual(forecast(plan).growth,paid)
})

test('the AI only budgets the discounted price for uncommitted citizens',()=>{
  const plan=scenario()
  plan.view.players[0].civilization=presetChoice('EE',3)
  assert.equal(forecast(plan).growth.food,180)
  plan.orders=[{type:'train',kind:'villager'}]
  assert.equal(forecast(plan).growth.food,140)
})
