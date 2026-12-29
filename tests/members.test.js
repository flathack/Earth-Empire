import {test} from 'node:test'
import assert from 'node:assert/strict'
import {memberList} from '../web/members.js'

test('selection separates passengers from selectable world entities and hides other holds',()=>{
  const units=[{owner:0,id:1,type:'villager'},{owner:0,id:2,type:'soldier'}]
  const ship={id:3,owner:0,transport:true,passengers:units}
  assert.deepEqual(memberList([],0),[])
  assert.deepEqual(memberList([units[0]],0),[])
  assert.equal(memberList(units,0),units)
  assert.equal(memberList([ship],0),units)
  assert.deepEqual(memberList([ship],1),[])
  assert.deepEqual(memberList([{...ship,passengers:undefined}],0),[])
  assert.deepEqual(memberList([ship,units[0]],0),[ship,units[0]])
  assert.deepEqual(memberList([units[0],{owner:1}],0),[])
})
