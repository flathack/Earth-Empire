import test from 'node:test'
import assert from 'node:assert/strict'
import {completeUpgrade,finishImprovements} from '../src/army.js'
import {catalogue} from '../web/army.js'
import {combatValue} from '../web/attributes.js'

for(const profile of ['EE','AoC'])test(profile+' mixed army keeps orders and original receipts through two upgrades and line health',()=>{
  const {byId}=catalogue(profile)
  const soldier=()=>({type:'soldier',owner:0,unit:'clubman',hp:25,maxHp:100,cover:100,
    cooldown:7,order:{type:'attack',target:44}})
  const veteran=soldier(),passenger=soldier(),enemy={...soldier(),owner:1}
  const job={kind:'soldier',unit:'clubman',left:8,total:42,paid:{food:30,iron:20}}
  const ignored={...job,kind:'upgrade'}
  const tech={levels:0,left:2,kind:'health',unit:'clubman'}
  const player={upgrades:[],insurance:1,improvements:{clubman:tech}}
  const game={settings:{profile},players:[player,{}],entities:[
    veteran,enemy,{type:'boat',owner:0,hp:1,passengers:[passenger]},
    {type:'barracks',owner:0,hp:1,queue:[job,ignored]}]}
  const order=veteran.order
  const other=structuredClone([enemy,ignored])
  finishImprovements(game)
  assert.equal(tech.left,1)
  completeUpgrade(game,0,'maceman')
  assert.equal(veteran.hp,38)
  assert.equal(veteran.cover,undefined)
  assert.deepEqual(veteran,passenger)
  finishImprovements(game)
  const unit=byId.get('maceman')
  const hp=combatValue(player,unit,4,1,unit.hp)
  assert.equal(veteran.maxHp,hp)
  assert.equal(veteran.hp,Math.round(38*hp/unit.hp))
  assert.deepEqual(tech,{levels:4})
  completeUpgrade(game,0,'shortsword')
  assert.equal(veteran.unit,'shortsword')
  assert.deepEqual(veteran,passenger)
  assert.equal(veteran.order,order)
  assert.equal(veteran.cooldown,7)
  assert.deepEqual(job,{kind:'soldier',unit:'shortsword',trainedAs:'clubman',left:8,total:42,paid:{food:30,iron:20}})
  assert.deepEqual([enemy,ignored],other)
})
