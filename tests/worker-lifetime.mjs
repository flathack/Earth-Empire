// The Linux gateway owns its native worker. A crash must not leave the
// worker listening on its private socket or keeping the supervisor's pipes open.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {createInterface} from 'node:readline'

for(const signal of ['SIGKILL','SIGTERM'])test('worker exits when host receives '+signal,
  {skip:process.platform!=='linux',timeout:30000},async t=>{
    const dir=await mkdtemp(join(tmpdir(),'earth-lifetime-'))
    const host=spawn(process.env.EARTH_WEB_BIN||'target/debug/earth-web',[],{
      detached:true,env:{...process.env,PORT:'0',SAVE_DIR:dir,TMPDIR:dir},
      stdio:['ignore','pipe','pipe']
    })
    let closed=false
    const finished=once(host,'close').then(result=>{closed=true;return result})
    t.after(async()=>{
      if(!closed&&host.pid){
        try{process.kill(-host.pid,'SIGKILL')}catch(e){if(e.code!=='ESRCH')throw e}
        await finished
      }
      await rm(dir,{recursive:true,force:true})
    })
    host.stderr.resume()
    const lines=createInterface({input:host.stdout})
    const [line]=await once(lines,'line',{signal:AbortSignal.timeout(10000)})
    assert.match(line,/Earth Empire Rust listening/)
    const children=await readFile(`/proc/${host.pid}/task/${host.pid}/children`,'utf8')
    assert.match(children.trim(),/^\d+$/)
    const worker='/proc/'+children.trim()+'/stat'
    assert.match(await readFile(worker,'utf8'),/\(node[^)]*\)/)
    host.kill(signal)
    const watchdog=AbortSignal.timeout(12000)
    const [code,reason]=await Promise.race([finished,once(watchdog,'abort').then(()=>{
      throw Error('Host or worker still holds the process pipes')
    })])
    assert.deepEqual([code,reason],signal==='SIGKILL'?[null,signal]:[0,null])
    // A subreaper may still be collecting the terminated child.
    const state=await readFile(worker,'utf8').catch(e=>{if(e.code!=='ENOENT')throw e})
    if(state)assert.match(state,/\) Z /)
  })
