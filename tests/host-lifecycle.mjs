// Exercise only our private host and its own simulation child on Linux.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp,readFile,rename,mkdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {connectTo,room} from './helpers/lobby.js'

import {siege} from './helpers/siege.js'
import {recordFrom,checksum,replay} from '../src/replay.js'
import {step} from '../src/sim.js'
import {checkSave,saveMatch} from '../src/saves.js'
import {updateVision} from '../src/visibility.js'

async function exercise(mode,profile='EE'){
  const root=await mkdtemp(join(tmpdir(),'earth-host-'))
  const host=spawn(process.env.EARTH_TEST_WEB??'target/debug/earth-web',[],{
    env:{...process.env,PORT:'0',SAVE_DIR:root},stdio:['ignore','pipe','pipe']})
  const signal=AbortSignal.timeout(15000)
  const exited=once(host,'exit')
  let errors=''
  host.stderr.on('data',data=>{errors+=data})
  try{
    const [line]=await once(host.stdout,'data',{signal})
    const port=Number(String(line).match(/listening on .*:(\d+)/)?.[1])
    const file=join(root,room+'.json')
    let siteId
    if(mode==='clean'){
      const {game,site}=siege(profile)
      siteId=site.id
      const fog=updateVision(game)
      const log=recordFrom(game,fog)
      step(game)
      assert.equal(game.projectiles[0].due,6)
      saveMatch(file,{version:1,seats:[null,null],game,fog:updateVision(game,fog),replay:log})
    }
    const client=await connectTo(port)
    await client.join()
    await client.state(s=>s.game.tick>0)
    if(mode==='clean')await client.state(s=>s.game.tick>=6)
    if(mode==='crash'){
      const path='/proc/'+host.pid+'/task/'+host.pid+'/children'
      const child=(await readFile(path,'utf8')).trim()
      assert.match(child,/^[1-9]\d*$/)
      assert.deepEqual((await readFile('/proc/'+child+'/cmdline','utf8')).split('\0').slice(0,2),['node','src/server.js'])
      process.kill(Number(child),'SIGKILL')
    }else{
      if(mode==='write-failure'){
        await rename(file,file+'.prior')
        await mkdir(file)
      }
      host.kill('SIGTERM')
    }
    const [code,killed]=await Promise.race([exited,once(signal,'abort').then(()=>{throw Error('Host did not stop')})])
    assert.equal(killed,null)
    if(mode==='clean'){
      assert.equal(code,0)
      const saved=JSON.parse(await readFile(file,'utf8'))
      checkSave(saved)
      assert.ok(saved.game.tick>=6)
      assert.equal(saved.game.entities.find(e=>e.id===siteId)?.hp,45)
      assert.equal(checksum(saved.game),checksum(replay(saved.replay,saved.game.tick)))
    }else{
      assert.equal(code,1)
      assert.match(errors,mode==='crash'?/simulation channel closed unexpectedly/:/Save failed/)
    }
    console.log('Rust host',mode,profile,'passed')
  }finally{
    if(host.exitCode===null&&host.signalCode===null)host.kill()
    await exited
    await rm(root,{recursive:true,force:true})
  }
}
for(const profile of ['EE','AoC'])await exercise('clean',profile)
for(const mode of ['write-failure','crash'])await exercise(mode)
