// Optional private measurements. No original data are distributed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {damage} from '../src/damage.js'
import {kernel} from '../web/kernel.js'

const expected=new Set()
for(const profile of ['EE','AoC'])
  for(const unit of [32,24,64,35,37,136,13,328,5,1,14,467,473,47,261])
    for(const [x,z] of [[0,0],[.25,0],[.8,0],[1.099,0],[1.1,0],[1.101,0],[.77,.77],[.78,.78],[-.8,0],[0,1.05]])
      for(const own of [true,false])
        for(const shield of [0,5,25])expected.add([profile,unit,x,z,own,shield].join('/'))

const forts=new Map([[467,kernel.fort_object(1)],[473,kernel.fort_object(2)],[47,kernel.fort_object(3)]])
const probes=JSON.parse(readFileSync(process.argv[2]??'build/trample297.json','utf8'))
for(const {profile,unit,x,z,own,shield,points} of probes){
  const key=[profile,unit,x,z,own,shield].join('/')
  assert.ok(expected.delete(key),key)
  kernel.march_reset(100)
  kernel.march_insert(x,z,.35,own?0:1,2)
  const ptr=kernel.march_trample(3,0,0,0,99)
  const reached=new Uint32Array(kernel.memory.buffer,ptr,1)[0]===0
  assert.equal(reached?damage(profile,13,forts.get(unit)??unit,{armor:shield}):0,points,key)
}
assert.equal(expected.size,0)
console.log(probes.length,'trample probes verified')
