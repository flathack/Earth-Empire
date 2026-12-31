// Native hosts share temporary saves. Docker hosts use separate disposable volumes.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {upgradeVolumes} from './helpers/upgrade-volume.js'
import {chromium} from 'playwright'
import {checkSave} from '../src/saves.js'
import {checksum,replay} from '../src/replay.js'

const previous=process.env.EARTH_PREVIOUS
const previousImage=process.env.EARTH_PREVIOUS_IMAGE
assert.ok(Boolean(previous)!==Boolean(previousImage),'Set either EARTH_PREVIOUS or EARTH_PREVIOUS_IMAGE')
if(previousImage)assert.ok(process.env.EARTH_IMAGE,'Set EARTH_IMAGE to the new Docker build')
const profiles=['EE','AoC']
const root=await mkdtemp(join(tmpdir(),'earth-upgrade-'))

async function serve(cwd,run){
  const host=spawn('target/debug/earth-web',[],{
    cwd,env:{...process.env,PORT:'0',SAVE_DIR:root},stdio:['ignore','pipe','inherit']})
  const stopped=once(host,'exit')
  try{
    const [line]=await once(host.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const port=String(line).match(/listening on .*:(\d+)/)?.[1]
    assert.ok(port,'No server address')
    await run('http://127.0.0.1:'+port)
  }finally{
    host.kill('SIGTERM')
    const timer=setTimeout(()=>host.kill('SIGKILL'),15000)
    try{assert.deepEqual(await stopped,[0,null])}finally{clearTimeout(timer)}
  }
}

async function play(browser,origin,profile,stage,token){
  const page=await browser.newPage()
  try{
    await page.goto(origin+'/health')
    const result=await page.evaluate(({profile,stage,token})=>new Promise((resolve,reject)=>{
      const socket=new WebSocket('/ws')
      const room=(stage==='fresh'?'fresh':'upgrade')+profile.toLowerCase()
      const settings={profile,startEpoch:profile==='EE'?14:15,stock:'deathmatch'}
      socket.onopen=()=>socket.send(JSON.stringify({type:'join',room,settings,token}))
      socket.onclose=()=>reject(Error('Socket closed before '+stage))
      setTimeout(()=>reject(Error(profile+' timeout in '+stage)),60000)
      let welcome,seq
      socket.onmessage=({data})=>{
        const packet=JSON.parse(data)
        if(packet.type==='error')return reject(Error(packet.message))
        if(packet.type==='welcome'){
          welcome=packet
          seq=packet.lastSeq
        }
        if(packet.type!=='state')return
        const {player,lastSeq,rules}=welcome
        const {tick,entities,flight}=packet.game
        const own=entities.filter(e=>e.owner===player)
        const base=own.find(e=>e.type==='airfield')
        const send=cmd=>socket.send(JSON.stringify({type:'command',player,tick,rules,seq:++seq,cmd}))
        if(stage==='before'){
          if(seq===0)send({type:'build',ids:own.filter(e=>e.type==='villager').map(e=>e.id),
            kind:'airfield',x:-20.54213,z:8.95762})
          if(seq===1&&base?.buildLeft===0)send({type:'train',ids:[base.id],kind:'fighter'})
          if(!flight?.jobs.length)return
        }
        if(stage==='resume'){
          const plane=flight?.planes[0]
          if(plane?.phase==='Hangar'&&seq===lastSeq)send({type:'dispatch',ids:[base.id],plane:0,x:0,z:0})
          if(plane?.phase!=='Patrol')return
        }
        resolve({token:welcome.token,player,lastSeq})
      }
    }),{profile,stage,token})
    assert.equal(result.player,0)
    assert.equal(result.lastSeq,stage==='resume'?2:0)
    assert.ok(result.token&&(!token||result.token===token),'Seat changed')
    return result.token
  }finally{await page.close()}
}

async function inspect(profile,stage){
  const fresh=stage==='fresh'
  const room=(fresh?'fresh':'upgrade')+profile.toLowerCase()
  const data=JSON.parse(await readFile(join(root,room+'.json'),'utf8'))
  checkSave(data)
  assert.equal(data.game.settings.profile,profile)
  assert.equal(data.game.settings.startEpoch,profile==='EE'?14:15)
  assert.equal(data.game.aviation,fresh?3:2)
  if(stage==='before')assert.ok(data.game.wings[0].wing.bases[0].job.remaining>0)
  assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
  return data.replay.orders
}

let browser,volumes
try{
  if(previousImage)volumes=upgradeVolumes(previousImage,process.env.EARTH_IMAGE)
  const before=play=>volumes?volumes.before(root,play):serve(previous,play)
  const resume=play=>volumes?volumes.resume(root,play):serve(process.cwd(),play)
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  let tokens
  await before(async origin=>{
    tokens=await Promise.all(profiles.map(profile=>play(browser,origin,profile,'before')))
  })
  const orders=await Promise.all(profiles.map(profile=>inspect(profile,'before')))
  for(const log of orders)assert.deepEqual(log.map(o=>o.cmd.type),['build','train'])
  await resume(async origin=>{
    await Promise.all(profiles.map(async(profile,i)=>{
      await play(browser,origin,profile,'resume',tokens[i])
      await play(browser,origin,profile,'fresh')
    }))
  })
  for(const [i,profile] of profiles.entries()){
    const log=await inspect(profile,'resume')
    assert.deepEqual(log.slice(0,2),orders[i])
    assert.equal(log.length,3)
    assert.equal(log[2].seq,3)
    assert.equal(log[2].cmd.type,'dispatch')
    assert.deepEqual(await inspect(profile,'fresh'),[])
    console.log('-',profile,volumes?'Docker-Rücksicherung':'Nativ','Chromium',browser.version(),'– Luftfahrt 2 fortgesetzt, Patrouille erreicht, Neustart mit 3, Replays geprüft')
  }
}finally{
  try{await browser?.close()}finally{
    try{volumes?.close()}finally{await rm(root,{recursive:true,force:true})}
  }
}
