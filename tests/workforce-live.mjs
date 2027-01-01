// Run only against the specified disposable Docker test server. Inspect its
// autosave in memory, never expose the other seat's orders to the client.
import {applyChoices} from '../src/civilizations.js'
import {presetChoice} from '../web/civilizations.js'
import {createHash,randomBytes} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {createGame,withRoles} from '../src/sim.js'
import {checkSave,encodeMatch,interval} from '../src/saves.js'
import {playerView,updateVision} from '../src/visibility.js'
import {checksum,recordFrom,replayCursor} from '../src/replay.js'

const {EARTH_URL,EARTH_FORT_CONTAINER,CHROMIUM_PATH,GPU}=process.env
assert.ok(EARTH_URL&&EARTH_FORT_CONTAINER,'Specify the test container and its URL')
const farming=process.env.EARTH_FARM_TEST==='1'
const metals=process.env.EARTH_METAL_TEST==='1'
assert.ok(!(metals&&farming))
const until=(farming||metals?2:4)*interval

// Seed only a new, private test room. Never replace an existing save.
function seedRoom(room,profile){
  const token=randomBytes(24).toString('hex')
  const seat=createHash('sha256').update(token).digest('hex')
  const game=withRoles(createGame(2,{profile,difficulty:'hard',speed:2,...(metals?{civilizations:'preset'}:{})}),['human','computer'])
  if(metals){
    applyChoices(game,[presetChoice(profile,2),presetChoice(profile,16)])
    Object.assign(game.players[1],{gold:1150,iron:0})
  }else for(const e of game.entities)if(e.type==='berries')e.hp=1
  const fog=updateVision(game)
  const {payload,format}=encodeMatch({game,fog,version:1,solo:true,seats:[seat,'computer'],replay:recordFrom(game,fog)})
  const saved={...payload,format}
  checkSave(saved)
  execFileSync('docker',['exec','-i',EARTH_FORT_CONTAINER,'node','-e',
    "const fs=require('node:fs');fs.writeFileSync(process.argv[1],fs.readFileSync(0),{flag:'wx',mode:0o600})",
    '/data/'+room+'.json'],{input:JSON.stringify(saved)})
  return token
}

function verifyMetals(game,replay){
  const seek=replayCursor(replay)
  assert.equal(game.players[1].metallurgy,1)
  const start=seek(0).game
  const queue=(state,type)=>state.entities.filter(e=>e.owner===1&&e.type===type).flatMap(e=>e.queue)
  assert.equal(queue(start,'barracks')[0].metalShift,30)
  assert.deepEqual([start.players[1].gold,start.players[1].iron],[1120,0])
  const advance=replay.orders.find(o=>o.cmd.type==='advance'&&o.player===1&&o.seq===null)
  assert.ok(advance)
  const town=queue(seek(advance.tick).game,'town')
  assert.equal(town[0].kind,'advance')
  assert.ok(town[0].metalShift>0)
  console.log('Metallurgy, advance at',advance.tick,'extra gold',town[0].metalShift)
}

function verifyFarming(game,replay){
  const sites=replay.orders.filter(o=>o.player===1&&o.seq===null&&o.cmd.type==='build')
  assert.deepEqual(sites.slice(0,2).map(o=>[o.tick,o.cmd.kind]),[[0,'granary'],[70,'farm']])
  for(const {cmd} of sites.slice(0,2)){
    assert.ok(!Number.isInteger(cmd.z))
    assert.ok(game.entities.some(e=>e.owner===1&&e.type===cmd.kind&&e.x===cmd.x&&e.z===cmd.z&&!e.buildLeft))
  }
}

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
  // Compare stock immediately before and after each batch, excluding
  // deliveries on that same tick. The opening also pays for a barracks.
  const stock=state=>['food','wood','stone','gold','iron'].map(key=>state.players[1][key])
  const sites=new Set()
  for(const [tick,project,cost] of [[0,'research',[130,325,0,0,30]],[100,'advance',[1030,0,0,500,530]]]){
    let before=stock(replay.initial.game)
    const state=seek(tick,g=>{if(g.tick===tick)before=stock(g)}).game
    const batch=orders.filter(o=>o.tick===tick&&o.cmd.type!=='gather').map(o=>o.cmd)
    assert.deepEqual(batch.map(c=>c.kind??c.type),tick===0?['barracks',project,'spearman']:[project,'spearman'])
    const [civic,recruit]=batch.slice(-2)
    const site=cmd=>state.entities.find(e=>e.id===cmd.ids[0]&&e.owner===1)
    assert.equal(site(civic).type,'town')
    assert.equal(site(civic).queue[0].kind,project)
    assert.equal(site(recruit).type,'barracks')
    assert.equal(site(recruit).queue[0].unit,'spearman')
    sites.add(site(recruit).id)
    assert.deepEqual(stock(state).map((value,i)=>before[i]-value),cost)
  }
  assert.equal(sites.size,2)
  assert.ok(game.players[1].researched)
  assert.equal(game.players[1].epoch,4)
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
  if(metals)verifyMetals(game,replay)
  else if(farming)verifyFarming(game,replay)
  else verifyDeployment(game,replay)
  const seek=replayCursor(replay)
  const assigned=new Set(),paid=new Set()
  let cursor=seek(0),index=0,harvests=0
  for(let tick=0;tick<game.tick;tick++){
    const workers=cursor.game.entities.filter(e=>e.owner===1&&e.type==='villager')
    const sent=new Set()
    while(index<cursor.index){
      const {player,seq,cmd}=replay.orders[index++]
      if(player!==1)continue
      // The builder starts harvesting automatically when the field is done.
      if(farming&&cmd.type==='build'&&cmd.kind==='farm'){
        assert.equal(seq,null)
        for(const id of cmd.ids)assigned.add(id)
      }
      if(cmd.type!=='gather')continue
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
        if(key==='food'&&state.entities.some(f=>f.id===worker.order.target&&f.type==='farm'))harvests++
        paid.add(worker.id)
      }
    })
  }
  if(farming)assert.ok(harvests>0,'no food delivered from a farm')
  assert.ok(assigned.size>=2&&paid.size>=2,'expected at least two workers to deliver')
  assert.equal(cursor.index,replay.orders.length)
  assert.equal(checksum(cursor.game),checksum(game))
  console.log(profile,game.tick,'ticks,',assigned.size,'assigned,',paid.size,'delivered, replay matched, harvests',harvests)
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
    const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload).toString())
    if(packet.type==='error')errors.push(packet.message)
    if(packet.type==='state')tick=packet.game.tick
  }))
  try{
    if(farming||metals){
      const token=seedRoom(room,profile)
      await page.addInitScript(({room,token})=>localStorage.setItem('earth:'+room,token),{room,token})
    }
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
try{await Promise.all((metals?['AoC']:['EE','AoC']).map(run))}finally{await browser.close()}
