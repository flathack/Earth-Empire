import {test} from 'node:test'
import assert from 'node:assert/strict'
import {catalogue} from '../web/army.js'
import {buildings} from '../web/construction.js'
import {civic} from '../web/civic.js'
import {specialists} from '../web/faith.js'
import {portrait,portraits,portraitId,columns,rows} from '../web/portraits.js'

test('both editions resolve all playable land troops, specialists, buildings and boats to distinct tiles',()=>{
  const keys=new Set([...Object.keys(buildings),...Object.keys(civic),...Object.keys(specialists),
    'villager','boat','transport',...catalogue('EE').byId.keys(),...catalogue('AoC').byId.keys()])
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
  assert.equal(portraitId({type:'capital'}),'capital')
  assert.equal(portrait(portraitId(undefined)),null)
})
