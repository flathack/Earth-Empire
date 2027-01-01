// Use a disposable Docker server. Never replace an existing room.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import {command,createGame} from '../src/sim.js'
import {checkSave,encodeMatch} from '../src/saves.js'
import {checksum,recordFrom,replay} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'

const {EARTH_URL,EARTH_FORT_CONTAINER,CHROMIUM_PATH,GPU}=process.env
assert.ok(EARTH_URL&&EARTH_FORT_CONTAINER,'Specify the disposable container and its URL')

function seed(room,profile,endEpoch,volley){
  const game=createGame(2,{profile,startEpoch:3,endEpoch})
  assert.equal(game.volley,volley)
  game.entities=[0,1].map(owner=>{
    const unit=game.entities.find(e=>e.owner===owner&&e.unit==='spearman')
    return Object.assign(unit,{hp:1,x:-15+owner,z:10})
  })
  for(const unit of game.entities){
    const target=game.entities[1-unit.owner].id
    assert.equal(command(game,unit.owner,{type:'attack',ids:[unit.id],target}),null)
  }
  const fog=updateVision(game)
  const {payload,format}=encodeMatch({game,fog,version:1,seats:[null,null],solo:false,replay:recordFrom(game,fog)})
  const saved={...payload,format}
  checkSave(saved)
  execFileSync('docker',['exec','-i',EARTH_FORT_CONTAINER,'node','-e',
    "const fs=require('node:fs');fs.writeFileSync(process.argv[1],fs.readFileSync(0),{flag:'wx',mode:0o600})",
    '/data/'+room+'.json'],{input:JSON.stringify(saved)})
}

async function check(browser,profile,endEpoch,volley){
  const room='draw-'+profile+'-'+endEpoch+'-'+Date.now()
  seed(room,profile,endEpoch,volley)
  const pages=await Promise.all(['de','en'].map(()=>browser.newPage({viewport:{width:1280,height:800}})))
  const errors=[]
  try{
    await Promise.all(pages.map(async (page,i)=>{
      page.on('pageerror',error=>errors.push(error.message))
      const lang=i?'en':'de'
      const query=new URLSearchParams({profile,room,lang,endEpoch,lite:1,fps:2})
      await page.goto(EARTH_URL+'/?'+query)
      const result=page.locator('#notice').filter({hasText:i?/^Draw$/:/^Unentschieden$/})
      await result.waitFor({state:'visible'})
      await page.reload()
      await result.waitFor({state:'visible'})
    }))
    assert.deepEqual(errors,[])
    const saved=JSON.parse(execFileSync('docker',['exec',EARTH_FORT_CONTAINER,'cat','/data/'+room+'.json'],{encoding:'utf8'}))
    checkSave(saved)
    assert.equal(saved.game.volley,volley)
    assert.equal(saved.game.settings.endEpoch,endEpoch)
    assert.equal(saved.game.tick,1)
    assert.equal(saved.game.winner,-1)
    assert.equal(saved.game.entities.length,0)
    assert.equal(checksum(replay(saved.replay,1)),checksum(saved.game))
    console.log(profile,endEpoch,volley,'draw in both languages, reload, save and replay matched')
  }finally{await Promise.all(pages.map(page=>page.close()))}
}

const browser=await chromium.launch({executablePath:CHROMIUM_PATH,args:GPU==='1'?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const profile of ['EE','AoC']){
    await check(browser,profile,11,1)
    await check(browser,profile,12,2)
  }
}finally{await browser.close()}
