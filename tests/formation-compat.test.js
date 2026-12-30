import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {formations,layout} from '../web/formations.js'

// Per-shape hashes of all (x, z, facing) triples from 6ff9377.
// Keep fractional angles, both sides of the bridge threshold, the 1024 m
// map and both polarities of the edges in the historical sample.
const baseline={
  "short": "7e3db87da09d8d673e2b4c50cdb8968a7c518e392258d36318c542d5d1571e9a",
  "long": "9a98d7396b77caedd73f8b9a6d198fb0d3a446359d90537985869b314fe76577",
  "loose": "a7cb889a3d7e511e8d3aa8ce2add5e9c77f24a781b1e4dbc7d1eccc0a4b85905",
  "staggered": "a940fb6cabeb75bb4b723e8f6a98feac7ff4c0521ce28d296a77ee344a54c4db",
  "deep": "35b64ce20edcbe6357477d1b727e01a3680d6ca08241e943c5c63d5bfceff616",
  "shallow": "0e97de84c2c7af93a7890573248adbca83029e09f9f39765aaa24328a100daca",
  "circle": "ac1362c1a8c3e3d15ebed3ebbbeb1dbd22ebbbd41f442afc6dcf43126ab7fdd1",
  "outward": "8be281ddbdab130d61e3d429afd445a885d9c97a6d3e105a472bd982c2d13970"
}
test('directed formations retain pre-port coordinates and facing through 200 seats',()=>{
  const inland={mapType:'generated',mapPlayers:8,mapSize:7,terrainKind:1,seed:42}
  const actual={}
  for(const kind of formations){
    const hash=createHash('sha256'),buf=Buffer.alloc(24*200)
    for(let n=1;n<=200;n++){
      for(const [x,z,a,s] of [[0,0,0],[4.99,-3.999,1.3],[-50,4,-Math.PI/2],[49.9,-4,Math.PI],
        [0,24,n*.031-3],[50,-50,.712,{mapType:'plains'}],[-512,512,-1.57,inland]]){
        let offset=0
        for(const p of layout(n,x,z,kind,a,s)){
          for(const value of [p.x,p.z,p.facing])offset=buf.writeDoubleLE(value,offset)
        }
        assert.equal(offset,24*n)
        hash.update(buf.subarray(0,offset))
      }
    }
    actual[kind]=hash.digest('hex')
  }
  assert.deepEqual(actual,baseline)
})
