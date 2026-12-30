// Compare paired, replay-verified small-island duels from island-pairs.mjs.
// Preserve deliveries in seat order, and report both seat and geographical camp.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

function read(file){
  const samples=new Map()
  for(const line of readFileSync(file,'utf8').trim().split('\n')){
    const {seed,profile,difficulty,normal,swapped}=JSON.parse(line)
    const key=JSON.stringify([seed,profile,difficulty])
    assert(!samples.has(key),'duplicate '+key)
    function result(run,swap){
      const {winner,camp,tick,hash,rejected,players}=run
      assert.equal(camp,winner===null?null:swap?1-winner:winner)
      assert.equal(players.length,2)
      return {winner,camp,tick,hash,rejected,deliveries:players.map(p=>p.delivered)}
    }
    samples.set(key,{normal:result(normal,false),swapped:result(swapped,true)})
  }
  return samples
}

const before=read(process.argv[2]),after=read(process.argv[3])
assert.equal(before.size,after.size)
for(const [key,revision4] of before){
  const revision5=after.get(key)
  assert.ok(revision5,'missing '+key)
  const [seed,profile,difficulty]=JSON.parse(key)
  console.log(JSON.stringify({seed,profile,difficulty,revision4,revision5}))
}
