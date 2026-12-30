import {test} from 'node:test'
import assert from 'node:assert/strict'
import {catalogue} from '../web/army.js'
import {buildings} from '../web/construction.js'
import {civic} from '../web/civic.js'
import {specialists} from '../web/faith.js'
import {portrait,portraits,portraitId,columns,rows} from '../web/portraits.js'

test('both editions resolve all playable land troops, specialists, buildings and boats to distinct tiles',()=>{
  const keys=new Set([...Object.keys(buildings),...Object.keys(civic),...Object.keys(specialists),
    'villager','boat','transport','warRaft',...catalogue('EE').byId.keys(),...catalogue('AoC').byId.keys()])
  assert.deepEqual(new Set(portraits),keys)
  assert.equal(portraits.length,keys.size)
  assert.equal(new Set([...keys].map(portrait)).size,keys.size)
  assert.equal(rows,Math.ceil(keys.size/columns))
})
test('promotion, refit and legacy entity IDs follow the selected type',()=>{
  assert.equal(portraitId({type:'soldier'}),'spearman')
  assert.equal(portraitId({type:'soldier',unit:'phalanx'}),'phalanx')
  assert.equal(portraitId({type:'boat',transport:true}),'transport')
  assert.equal(portraitId({type:'boat',transport:false}),'boat')
  assert.equal(portraitId({type:'boat',warRaft:true}),'warRaft')
  assert.match(portrait('warRaft'),/war-raft\.svg/)
  assert.equal(portraitId({type:'capital'}),'capital')
  assert.equal(portrait(portraitId(undefined)),null)
})

test('both tower portraits share the siege strip without reusing the workshop or ram frames',()=>{
  const units=['siege','ram','heavy-ram','siege-tower','heavy-siege-tower']
  for(const [index,id] of units.entries()){
    const entity=id==='siege'?{type:id}:{type:'soldier',unit:id,passengers:[]}
    assert.equal(portrait(portraitId(entity)),"url('/siege-art.svg') "+index*25+"% center / 500% 100% no-repeat")
  }
})
