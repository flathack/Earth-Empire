// Run only against the specified disposable Docker test server. Inspect its
// autosave in memory, never expose the other seat's orders to the client.
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {checkSave,interval} from '../src/saves.js'
import {playerView} from '../src/visibility.js'
import {checksum,replayCursor} from '../src/replay.js'

const {EARTH_URL,EARTH_FORT_CONTAINER,CHROMIUM_PATH,GPU}=process.env
assert.ok(EARTH_URL&&EARTH_FORT_CONTAINER,'Specify the test container and its URL')
const until=4*interval

function verifyDeployment(game,replay){
  assert.equal(game.settings.difficulty,'hard')
  assert.equal(game.settings.speed,2)
  assert.equal(game.settings.mapType??'river','river')
  const orders=replay.orders.filter(entry=>entry.player===1&&entry.seq===null)
  const wave=orders.find(entry=>entry.cmd.type==='move')
  const attack=orders.find(entry=>entry.cmd.type==='attack')
  assert.equal(wave?.tick,300)
  assert.equal(wave.cmd.engage,true)
  assert.ok(attack?.tick>wave.tick&&attack.tick<until)
  const seek=replayCursor(replay)
  const army=seek(wave.tick).game.entities.filter(e=>e.owner===1&&e.type==='soldier')
  assert.ok(army.length>1)
  assert.deepEqual(wave.cmd.ids,army.map(e=>e.id))
  const contact=seek(attack.tick)
  const view=playerView(contact.game,1,contact.fog[1],false)
  assert.ok(view.entities.some(e=>e.id===attack.cmd.target&&e.owner===0&&!e.remembered))
  assert.ok(attack.cmd.ids.some(id=>wave.cmd.ids.includes(id)))
  console.log(game.settings.profile,'wave',wave.tick,'soldiers',army.length,'attack',attack.tick)
}

function verify(saved,profile){
  checkSave(saved)
  const {game,replay}=saved
  assert.ok(saved.solo&&game.tick>=until)
  assert.equal(game.settings.profile,profile)
  assert.equal(saved.seats[1],'computer')
  verifyDeployment(game,replay)
  const seek=replayCursor(replay)
  const assigned=new Set(),paid=new Set()
  let cursor=seek(0),index=0
  for(let tick=0;tick<game.tick;tick++){
    const workers=cursor.game.entities.filter(e=>e.owner===1&&e.type==='villager')
    const sent=new Set()
    while(index<cursor.index){
      const {player,seq,cmd}=replay.orders[index++]
      if(player!==1||cmd.type!=='gather')continue
      assert.equal(seq,null)
      for(const id of cmd.ids){
        const worker=workers.find(e=>e.id===id)
        assert.equal(worker?.order?.target,cmd.target)
        assert.ok(!worker.load&&!sent.has(id),'reassigned a carrier or issued duplicate work')
        sent.add(id)
        assigned.add(id)
      }
    }
    const cargo=workers.filter(e=>assigned.has(e.id)&&e.load>0&&e.order?.type==='gather')
      .map(e=>({worker:e,key:e.resource,stock:cursor.game.players[1][e.resource]}))
    // Inspect deposits after the simulation step, before new purchases.
    cursor=seek(tick+1,state=>{
      for(const {worker,key,stock} of cargo){
        if(worker.load!==0||worker.order?.returning!==false)continue
        assert.ok(state.players[1][key]>stock,'cargo cleared without a stock increase')
        paid.add(worker.id)
      }
    })
  }
  assert.ok(assigned.size>=2&&paid.size>=2,'expected at least two workers to deliver')
  assert.equal(cursor.index,replay.orders.length)
  assert.equal(checksum(cursor.game),checksum(game))
  console.log(profile,game.tick,'ticks,',assigned.size,'assigned,',paid.size,'delivered, replay matched')
}

const browser=await chromium.launch({executablePath:CHROMIUM_PATH,args:GPU==='1'?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
async function run(profile){
  const room='workers-'+profile+'-'+Date.now()
  const page=await browser.newPage({viewport:{width:900,height:600}})
  const errors=[]
  let tick=0
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='error')errors.push(packet.message)
    if(packet.type==='state')tick=packet.game.tick
  }))
  try{
    const query=new URLSearchParams({profile,room,solo:1,difficulty:'hard',speed:2,lite:1,fps:2})
    await page.goto(EARTH_URL+'/?'+query)
    const end=Date.now()+65000
    while(!errors.length&&tick<until&&Date.now()<end)await page.waitForTimeout(100)
    assert.deepEqual(errors,[])
    assert.ok(tick>=until,profile+' stalled at '+tick)
    const raw=execFileSync('docker',['exec',EARTH_FORT_CONTAINER,'cat','/data/'+room+'.json'],
      {encoding:'utf8',maxBuffer:8*1024*1024})
    verify(JSON.parse(raw),profile)
  }finally{await page.close()}
}
try{await Promise.all(['EE','AoC'].map(run))}finally{await browser.close()}
