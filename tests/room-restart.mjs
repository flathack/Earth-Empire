// Exercise eight real WebSocket connections in a private Docker directory.
// Failure injection only moves files created for this test.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,rmdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {room,connectTo} from './helpers/lobby.js'
import {bindUser} from './docker-user.js'
import {checkSave,saveMatch} from '../src/saves.js'
import {checksum,replay} from '../src/replay.js'

const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',timeout:30000}).trim()
const image=docker('image','inspect','--format','{{.Id}}',process.env.EARTH_IMAGE||'dawn-to-orbit-earth:latest')
const user=bindUser(JSON.parse(docker('info','--format','{{json .SecurityOptions}}'))??[],process.getuid(),process.getgid())
// Optional Linux cgroup v2 baseline. Count wire JSON only, never retain
// message contents or credentials. Timings are observed at the client.
function roomMeter(){
  const sample=id=>{
    const [cpu,memory]=docker('exec',id,'sh','-c',
      'head -1 /sys/fs/cgroup/cpu.stat; cat /sys/fs/cgroup/memory.current').split('\n')
    assert.match(cpu,/^usage_usec [0-9]+$/)
    return {cpu:Number(cpu.split(' ')[1]),memory:Number(memory),time:performance.now()}
  }
  let start,bytes=0,frames=0
  const gaps=[]
  return {
    observer(){
      let last
      return (msg,size)=>{
        if(!start||msg.type!=='state'||msg.lobby||msg.game.tick<1||msg.game.tick>100)return
        const now=performance.now()
        if(last!==undefined)gaps.push(now-last)
        last=now
        frames++
        bytes+=size
      }
    },
    begin(id){start=sample(id)},
    report(id,profile){
      const end=sample(id)
      const ms=end.time-start.time
      gaps.sort((a,b)=>a-b)
      assert.equal(frames,800)
      assert.equal(gaps.length,792)
      console.log(JSON.stringify({profile,frames,bytes,ms:Math.round(ms),
        gapP95ms:+gaps[Math.ceil(gaps.length*0.95)-1].toFixed(2),
        gapMaxMs:+gaps.at(-1).toFixed(2),cpuMs:Math.round((end.cpu-start.cpu)/1000),
        memoryBytes:[start.memory,end.memory]}))
      start=null
    },
  }
}

async function exercise(profile){
  const dir=mkdtempSync(join(tmpdir(),'earth-eight-'))
  const file=join(dir,room+'.json')
  let id,port
  const meter=process.env.MEASURE_ROOMS==='1'?roomMeter():null
  const connect=()=>connectTo(port,20000,meter?.observer())
  async function start(){
    id=docker('run','--rm','--detach','--pull=never','--publish','127.0.0.1::8080',
      '--user',user,'--mount','type=bind,src='+dir+',dst=/data',image)
    const address=docker('port',id,'8080/tcp')
    assert.match(address,/^127\.0\.0\.1:\d+$/)
    port=Number(address.split(':')[1])
    for(let i=0;i<80;i++){
      const health=await fetch('http://'+address+'/health',{signal:AbortSignal.timeout(1000)}).catch(()=>null)
      if(health?.ok){
        assert.equal(health.headers.get('x-earth-transport'),'rust-1')
        assert.equal(health.headers.get('x-earth-store'),'rust-1')
        assert.equal(docker('exec',id,'cat','/proc/1/comm'),'earth-web')
        return
      }
      await delay(100)
    }
    throw Error('Room server unavailable')
  }
  function stop(crash=false){
    if(!id)return
    docker(crash?'kill':'stop',id)
    id=null
  }
  function read(path=file){
    const raw=readFileSync(path,'utf8')
    const data=JSON.parse(raw)
    checkSave(data)
    assert.equal(data.game.settings.profile,profile)
    assert.equal(checksum(replay(data.replay,data.game.tick)),checksum(data.game))
    // Compare the entire v2 envelope with the previous writer from #63.
    const reference=join(dir,'reference.json')
    saveMatch(reference,data)
    assert.ok(readFileSync(reference,'utf8')===raw,'v2 encoding mismatch')
    return data
  }
  try{
    await start()
    const seats=[],tokens=[]
    for(let i=0;i<8;i++){
      const client=await connect()
      const welcome=await client.join({count:8,lobby:true,settings:{profile}})
      assert.equal(welcome.player,i)
      seats.push(client)
      tokens.push(welcome.token)
    }
    const host=seats[0]
    await host.state(s=>s.online.length===8)
    // A directory in place of the destination forces rename to fail even
    // when the container uses rootless Docker. Restore it before proceeding.
    renameSync(file,file+'.prior')
    mkdirSync(file)
    await host.reject({type:'slot',seat:7,role:'open',confirm:true})
    rmdirSync(file)
    renameSync(file+'.prior',file)
    const old=seats[7].closed()
    seats[7]=await connect()
    assert.equal((await seats[7].join({token:tokens[7]})).player,7)
    assert.equal(await old,4001)
    for(let i=2;i<8;i++)seats[i].send({type:'team',team:i%2})
    await host.state(s=>s.lobby.teams.every((v,i)=>v===i%2))
    for(const seat of seats)seat.send({type:'ready',ready:true})
    await host.state(s=>s.lobby.ready.every(Boolean))
    meter?.begin(id)
    host.send({type:'start'})
    const initial=await Promise.all(seats.map(seat=>seat.state(s=>!s.lobby)))
    for(const [i,seat] of seats.entries()){
      const town=initial[i].game.entities.find(e=>e.owner===i&&e.type==='town')
      seat.send({type:'command',seq:1,cmd:{type:'train',ids:[town.id],kind:'villager'}})
      await seat.state(s=>s.game.players[i].food<initial[i].game.players[i].food)
    }
    await Promise.all(seats.map(seat=>seat.state(s=>s.game.tick>=100)))
    meter?.report(id,profile)
    stop(true)
    const saved=read()
    assert.equal(saved.game.tick,100)
    assert.equal(read(file+'.auto-1').format.checksum,saved.format.checksum)
    assert.deepEqual(saved.replay.orders.map(o=>o.player),[0,1,2,3,4,5,6,7])
    await start()
    for(const i of [7,0,6,1,5,2,4,3]){
      const client=await connect()
      const welcome=await client.join({token:tokens[i]})
      assert.equal(welcome.player,i)
      assert.equal(welcome.lastSeq,1)
      const {game}=await client.state()
      assert.deepEqual(game.players[i],saved.game.players[i])
      assert.deepEqual(game.teams,saved.game.teams)
      assert.equal(game.players[(i+1)%8],null)
      await client.reject({type:'command',seq:1,cmd:{type:'resign'}})
      seats[i]=client
    }
    seats[7].send({type:'chat',text:'return'})
    assert.equal((await seats[1].chat()).player,7)
    await seats[0].state(s=>s.online.length===8&&s.game.tick>100)
    stop()
    const final=read()
    assert.ok(final.game.tick>100)
    assert.deepEqual(final.replay.orders,saved.replay.orders)
    assert.ok(JSON.stringify(final.seats)===JSON.stringify(saved.seats),'credential rotation on restart')
    console.log(profile,'eight seats, failed release, crash, autosave, v2 parity and graceful stop passed',final.game.tick)
  }finally{stop();rmSync(dir,{recursive:true,force:true})}
}
for(const profile of ['EE','AoC'])await exercise(profile)
