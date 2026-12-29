import test from 'node:test'
import assert from 'node:assert/strict'
import {bindUser} from './docker-user.js'

test('private bind mount keeps host ownership on regular and rootless Docker',()=>{
  const regular=['name=seccomp,profile=builtin','name=cgroupns']
  assert.equal(bindUser(regular,1001,1002),'1001:1002')
  assert.equal(bindUser([...regular,'name=rootless'],1001,1002),'0:0')
  assert.equal(bindUser(['name=rootless,version=1'],1001,1002),'0:0')
  assert.equal(bindUser(['name=seccomp,profile=rootless'],1001,1002),'1001:1002')
})
