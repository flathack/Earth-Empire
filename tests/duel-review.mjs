// Run after tests/duel.mjs against the same Compose project. The browser
// replays a private copy. Never replace a live room or export access keys.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {checkSave,saveMatch} from '../src/saves.js'
import {bindUser} from './docker-user.js'

const result=JSON.parse(readFileSync('build/duel/match.json'))
assert.match(result.room,/^duel-[0-9]+$/)
assert.equal(result.rejoined,true)
assert.deepEqual(result.errors,[])
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',timeout:30000,maxBuffer:64*1024*1024}).trim()
const image=docker('compose','images','-q','earth')
const user=bindUser(JSON.parse(docker('info','--format','{{json .SecurityOptions}}'))??[],process.getuid(),process.getgid())
const input=docker('compose','exec','-T','earth','cat','/data/'+result.room+'.json')
const data=JSON.parse(input)
checkSave(data)
assert.equal(data.game.tick,result.tick)
assert.equal(data.game.winner,result.winner)
assert.equal(data.seats.length,2)
assert.ok(!data.game.roles&&!data.lobby&&!data.solo)
assert.ok(!data.replay.orders.some(o=>o.cmd.type==='resign'))
const report=JSON.parse(execFileSync(process.execPath,['tools/verify-save.mjs','--timeline','-'],{input,encoding:'utf8'}))
for(const row of report.seats){
  assert.equal(row.startEpoch,3)
  for(const event of ['firstLoad','firstDelivery','firstBuilding','firstRecruit','firstResearch','firstAdvance','firstAttackOrder']){
    assert.ok(row[event]>0,'Missing '+event+' for seat '+row.seat)
  }
  assert.ok(row.firstDelivery>=row.firstLoad)
}
writeFileSync('build/duel/review.json',JSON.stringify(report,null,2))
console.log(report)
const dir=mkdtempSync(join(tmpdir(),'earth-review-'))
let id
try{
  saveMatch(join(dir,'review.json'),{...data,seats:[null,null]})
  id=docker('run','--rm','--detach','--pull=never','--publish','127.0.0.1::8080',
    '--user',user,'--mount','type=bind,src='+dir+',dst=/data',image)
  const origin='http://'+docker('port',id,'8080/tcp')
  for(let i=0;;i++){
    const response=await fetch(origin+'/health',{signal:AbortSignal.timeout(1000)}).catch(()=>null)
    if(response?.ok){
      assert.equal(response.headers.get('x-earth-transport'),'rust-1')
      break
    }
    if(i===50)throw Error('Replay server did not start')
    await delay(100)
  }
  execFileSync(process.execPath,['tests/playback.mjs'],{stdio:'inherit',timeout:180000,
    env:{...process.env,EARTH_URL:origin,PLAYBACK_ROOM:'review',DUEL_CAPTURE:'1'}})
}finally{
  try{if(id)docker('stop','--time=10',id)}finally{rmSync(dir,{recursive:true,force:true})}
}
