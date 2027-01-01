import test from 'node:test'
import assert from 'node:assert/strict'
import {kernel} from '../web/kernel.js'

test('Rust WASM combat reaction, automatic post and stance validation match all cases',()=>{
  for(const sourceAlive of [false,true])
    for(const concealed of [false,true])
      for(const targetAlive of [false,true])
        for(const soldier of [false,true])
          for(const idle of [false,true])
            for(let mode=0;mode<=5;mode++)
              for(const hostile of [false,true])
                for(const canDamage of [false,true]){
                  const actual=kernel.retaliate_decision(
                    sourceAlive,concealed,targetAlive,soldier,idle,mode,hostile,canDamage)
                  const ok=sourceAlive&&!concealed&&targetAlive&&soldier&&idle
                  const expected=!ok?0:mode===0&&canDamage?2:mode===1&&hostile?1:0
                  assert.equal(actual,expected)
                }

  for(const hasOrder of [false,true])
    for(const tower of [false,true])
      for(let mode=0;mode<=5;mode++){
        const actual=kernel.automatic_post_mode(hasOrder,mode,tower)
        const expected=hasOrder||tower?0:(mode===2||mode===4)?1:mode===3?2:0
        assert.equal(actual,expected)
      }

  assert.equal(Boolean(kernel.behaviour_record_valid(8,true,false,0,false,false,false,false,false,false)),true)
  assert.equal(Boolean(kernel.behaviour_record_valid(8,true,false,0,true,true,true,true,false,true)),false)
  assert.equal(Boolean(kernel.behaviour_record_valid(8,true,true,0,false,false,false,false,false,false)),false)
  assert.equal(Boolean(kernel.behaviour_record_valid(7,true,true,3,false,false,false,false,false,false)),false)
  assert.equal(Boolean(kernel.behaviour_record_valid(8,true,true,3,true,true,true,true,true,true)),true)
  assert.equal(Boolean(kernel.behaviour_record_valid(8,true,true,3,true,true,true,true,false,true)),false)
  assert.equal(Boolean(kernel.behaviour_record_valid(8,true,true,1,true,true,true,true,false,false)),true)
  assert.equal(Boolean(kernel.behaviour_record_valid(8,true,true,1,true,true,true,true,false,true)),false)
})
