import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {formation} from '../src/traffic.js'

test('automatic march and patrol targets preserve pre-port coordinates through 200 units',()=>{
  const hash=createHash('sha256')
  const bytes=Buffer.alloc(16)
  const maps=[undefined,{mapType:'plains'},{mapType:'generated',mapPlayers:8,mapSize:7,terrainKind:1,seed:42}]
  for(const settings of maps)for(const modern of [undefined,8]){
    const edge=settings?.mapType==='generated'?512:50
    for(const [x,z] of [[0,0],[4.99,-3.999],[-4.99,4],[12.34,-4],[edge,edge],[-edge,-edge],[2.25,25.125]]){
      for(let n=1;n<=200;n++){
        const slot=formation(n,x,z,modern,settings)
        for(let i=0;i<n;i++){
          const point=slot(i)
          bytes.writeDoubleLE(point.x)
          bytes.writeDoubleLE(point.z,8)
          hash.update(bytes)
        }
      }
    }
  }
  // Frozen at c107cb8, little-endian pairs in stable entity order.
  assert.equal(hash.digest('hex'),'a945ca15d927eb266b08e7cc3783785f3478312e6e0e745b383672375d3f9bd3')
})

test('queued targets survive another formation calculation',()=>{
  const original=formation(8,0,20,8)
  const before=original(7)
  formation(200,40,-30,8)
  assert.deepEqual(original(7),before)
})
