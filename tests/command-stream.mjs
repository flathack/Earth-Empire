// Feed the exact same bytes to the native worker and the deployed WASM.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {chromium} from 'playwright'
import {command,createGame,step} from '../src/sim.js'

const batches=Array.from({length:140},()=>[])
function add(at,peer,sequence,building,{player=peer,tick=at,action=1,rules=1,reject=0}={}){
  const frame=Buffer.alloc(17)
  frame.set([peer,1,rules,player,action])
  for(const [i,n] of [sequence,tick,building].entries())frame.writeUInt32LE(n,5+4*i)
  batches[at].push({frame,reject,peer,sequence,building,action})
}
add(0,0,1,1)
add(0,0,1,1,{reject:5})
add(0,1,1,25)
add(0,0,2,2)
add(0,1,2,26)
add(1,1,3,1,{player:0,reject:2})
add(1,1,3,1,{reject:6})
add(1,1,3,25,{tick:0,reject:4})
add(1,1,3,25,{tick:2,reject:4})
add(1,1,3,25,{rules:2,reject:3})
add(2,1,3,25,{action:2})
add(2,1,4,25)
add(5,0,3,1)
add(64,0,4,2)
const input=Buffer.concat(batches.flatMap(batch=>[Buffer.from([batch.length]),...batch.map(x=>x.frame)]))

// Independently encode the common state of the existing playable scenario.
function reference(profile){
  const game=createGame(2,{profile})
  const seq=[0,0]
  return batches.map(batch=>{
    for(const {peer,sequence,building,action,reject} of batch){
      if(reject)continue
      const kind=building%24===1?'villager':'soldier'
      assert.equal(command(game,peer,{type:action===1?'train':'cancel',kind,ids:[building]}),null)
      seq[peer]=sequence
    }
    step(game)
    let hash=0xcbf29ce484222325n
    function push(value,float=false){
      const bytes=Buffer.alloc(8)
      if(float)bytes.writeDoubleLE(value)
      else bytes.writeBigUInt64LE(BigInt(value))
      for(const b of bytes)hash=BigInt.asUintN(64,(hash^BigInt(b))*0x100000001b3n)
    }
    push(1);push(game.tick);push(2)
    for(const [player,p] of game.players.entries()){
      push(seq[player])
      for(const resource of ['food','wood','stone','gold','iron'])push(p[resource],true)
      for(const [site,unit] of [['town','villager'],['barracks','soldier']]){
        const owned=game.entities.filter(e=>e.owner===player)
        push(owned.filter(e=>e.type===unit).length)
        const {queue}=owned.find(e=>e.type===site)
        push(queue.length)
        for(const job of queue)push(job.left)
      }
    }
    return hash.toString(16).padStart(16,'0')
  })
}
const expected=reference('EE')
function check(label,actual){
  assert.equal(actual.length,expected.length)
  for(const [i,hash] of actual.entries())
    assert.equal(hash,expected[i],label+' first mismatch at tick '+(i+1))
}
check('AoC',reference('AoC'))
for(let run=0;run<3;run++){
  const args=['run','--quiet','--locked','--release','-p','earth-server','--','2']
  if(run||!process.env.REALTIME)args.push('--fast')
  const result=spawnSync('cargo',args,{input,encoding:'utf8',timeout:120000})
  assert.equal(result.status,0,result.stderr)
  assert.deepEqual(result.stderr.trim().split('\n'),[
    'tick=0 index=1 reject=Sequence','tick=1 index=0 reject=Player','tick=1 index=1 reject=Building',
    'tick=1 index=2 reject=Tick','tick=1 index=3 reject=Tick','tick=1 index=4 reject=Rules'])
  check('native '+run,result.stdout.trim().split('\n').map((line,i)=>{
    const [tick,hash]=line.split(' ')
    assert.equal(Number(tick),i+1)
    return hash
  }))
}

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage()
  await page.goto(new URL('/health',process.env.EARTH_URL||'http://127.0.0.1:8080').href)
  const runs=await page.evaluate(async batches=>{
    const {instance}=await WebAssembly.instantiateStreaming(fetch('/earth_sim.wasm'))
    const sim=instance.exports
    // Each frame contributes elapsed ms at a playback rate. Keep residual time.
    return [[[100,1]],[[16,1],[500,0],[340,0.5],[270,4]]].map(frames=>{
      if(!sim.room_start(2))throw Error('start failed')
      const hashes=[]
      let pending=0
      for(let f=0;hashes.length<batches.length;f++){
        const [ms,speed]=frames[f%frames.length]
        pending+=ms*speed
        while(pending>=100&&hashes.length<batches.length){
          pending-=100
          for(const [bytes,expected] of batches[hashes.length]){
            const data=new DataView(Uint8Array.from(bytes).buffer)
            const actual=sim.room_submit(bytes[0],...[1,5,9,13].map(i=>data.getUint32(i,true)))
            if(actual!==expected)throw Error('rejection mismatch at tick '+hashes.length)
          }
          hashes.push(BigInt.asUintN(64,sim.room_step()).toString(16).padStart(16,'0'))
        }
      }
      return hashes
    })
  },batches.map(batch=>batch.map(({frame,reject})=>[[...frame],reject])))
  runs.forEach((hashes,i)=>check('Chromium '+i,hashes))
  console.log('140 ticks match EE, AoC, 3 native runs and 2 browser schedules.',expected.at(-1))
}finally{await browser.close()}
