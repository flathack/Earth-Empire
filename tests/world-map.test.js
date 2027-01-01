import test from 'node:test'
import assert from 'node:assert/strict'
import {kernel} from '../web/kernel.js'
import {terrainPath,worldSize} from '../web/terrain-rules.js'
import {createGame} from '../src/sim.js'
import {playerView,updateVision} from '../src/visibility.js'

test('World keeps the full camp and increases nearest town spacing on every landscape',()=>{
  function closest(terrainKind,mapSize,mapPlayers,seed){
    const settings={mapType:'generated',terrainKind,mapSize,mapPlayers,seed}
    const width=worldSize(settings)
    assert.equal(width,mapSize===9?3072:2048)
    const length=kernel.terrain_rows(true)
    const rows=new Float64Array(kernel.memory.buffer,kernel.terrain_ptr(),length)
    const towns=[]
    let minimum=Infinity
    for(let i=0;i<mapPlayers;i++){
      const start=i*24*3,x=rows[start+1],z=rows[start+2]
      const counts=Array(9).fill(0)
      for(let j=start;j<start+72;j+=3){
        counts[rows[j]]++
        assert.ok(Math.hypot(rows[j+1]-x,rows[j+2]-z)<20)
      }
      assert.deepEqual(counts,[1,1,1,12,1,1,4,2,1])
      assert.equal(rows[start],4)
      assert.equal(rows[start+3],5)
      assert.equal(Math.hypot(rows[start+4]-x,rows[start+5]-z),13)
      for(const [a,b] of towns)minimum=Math.min(minimum,Math.hypot(x-a,z-b))
      towns.push([x,z])
    }
    return minimum
  }
  for(const seed of [0,42,4294967295])for(let kind=0;kind<7;kind++)for(let seats=2;seats<=8;seats++){
    const old=closest(kind,8,seats,seed),current=closest(kind,9,seats,seed)
    assert.ok(current>old*1.45&&current>1000,[kind,seats,seed,current].join('/'))
    if(seats===2)assert.ok(current>2000)
  }
})

test('World preserves private sight within one coarse fog cell and across the old map edge',()=>{
  const game=createGame(2,{mapType:'generated',terrainKind:3,mapSize:9,seed:42})
  const [a,b]=[0,1].map(owner=>game.entities.find(e=>e.type==='soldier'&&e.owner===owner))
  Object.assign(a,{x:1230,z:100})
  Object.assign(b,{x:1257,z:100})
  assert.equal(kernel.vision_index(a.x,a.z,3072),kernel.vision_index(b.x,b.z,3072))
  const visible=()=>playerView(game,0,updateVision(game)[0]).entities.some(e=>e.id===b.id)
  assert.equal(visible(),false)
  b.x=a.x+1
  assert.equal(visible(),true)
})

test('suspended searches for a surrounded destination finish beyond 31 slices',()=>{
  for(const mapSize of [8,9]){
    const game=createGame(2,{mapType:'generated',terrainKind:0,mapSize,seed:42})
    const [a,b]=game.entities.filter(e=>e.type==='town')
    const ring=Array.from({length:18},(_,i)=>[b.x+16*Math.cos(i*Math.PI/9),b.z+16*Math.sin(i*Math.PI/9),5])
    let path,completed=0
    do{
      path=terrainPath(game.settings,a,b,false,ring,[],completed++)
      assert.ok(completed<=kernel.terrain_slice_limit(mapSize)+1)
    }while(path===undefined)
    assert.ok(completed>32)
    assert.equal(path,null)
  }
})
