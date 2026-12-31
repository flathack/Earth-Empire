import test from 'node:test'
import assert from 'node:assert/strict'
import {soundPack,responseKey} from '../web/sound-pack.js'
import {audioSettings} from '../web/sound-events.js'

test('private pack supports legacy lists and rejects paths and unknown voice roles',()=>{
  assert.deepEqual(soundPack(['wood','wood','../voice']).effects,['wood'])
  const pack=soundPack({tracks:['track1','https://invalid','a/b','a.b',null],voices:{
    'other-1-select':['a'],'soldier-3-order':['ok','../bad'],'boat-1-select':null
  }})
  assert.deepEqual(pack.tracks,['track1'])
  assert.deepEqual([...pack.voices],[['soldier-3-order',['ok']]])
  assert.equal(audioSettings({units:0}).units,0)
  assert.equal(audioSettings({voice:0}).units,55)
})

test('unit replies use three periods, separate selection and attack, and fall back to orders',()=>{
  const keys=new Map([['soldier-3-attack',['go']]])
  for(const type of ['soldier','villager','boat','priest','prophet']){
    for(const [epoch,stage] of [[1,1],[6,1],[7,2],[9,2],[10,3],[15,3]]){
      assert.equal(responseKey(type,epoch,'select',keys),type+'-'+stage+'-select')
      assert.equal(responseKey(type,epoch,'move',keys),type+'-'+stage+'-order')
    }
  }
  assert.equal(responseKey('villager',3,'attack',keys),'villager-1-order')
  assert.equal(responseKey('soldier',11,'attack',keys),'soldier-3-attack')
  assert.equal(responseKey('town',11,'select',keys),undefined)
})
