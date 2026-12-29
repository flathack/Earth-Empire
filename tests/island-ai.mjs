import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const url=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']})
await mkdir('build/ai',{recursive:true})
async function run(profile,terrainKind){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const errors=[]
  let game,boat,landing
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const packet=JSON.parse(payload)
    if(packet.type==='error')errors.push(packet.message)
    if(packet.type!=='state')return
    game=packet.game
    for(const entity of game.entities){
      if(entity.owner!==1)continue
      if(entity.transport){
        boat??=game.tick
        if('passengers' in entity)errors.push('Private hold visible')
      }
      if(entity.type==='soldier'&&entity.x<0)landing??=game.tick
    }
  }))
  const params=new URLSearchParams({profile,terrainKind,solo:1,mapType:'generated',seed:42,mapSize:0,
    difficulty:'hard',speed:2,room:'island-'+profile+'-'+Date.now()})
  try{
    await page.goto(url+'/?'+params)
    const limit=Date.now()+65000
    while(!landing&&Date.now()<limit){
      assert.deepEqual(errors,[])
      await page.waitForTimeout(100)
    }
    assert.equal(game.settings.terrainKind,terrainKind)
    assert.equal(game.settings.profile,profile)
    assert.ok(landing)
    // On large land masses the boat remains beyond the defenders' sight.
    if(terrainKind===4)assert.equal(boat,undefined)
    else assert.ok(boat&&landing>=boat)
    assert.deepEqual(errors,[])
    await page.screenshot({path:'build/ai/island-'+profile+'.jpg',quality:90})
    console.log({profile,terrainKind,boat,landing})
  }finally{await page.close()}
}
try{await Promise.all([run('EE',4),run('AoC',5)])}finally{await browser.close()}
