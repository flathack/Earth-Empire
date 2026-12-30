// Seed a disposable Docker volume with a mixed load, then use real UI orders.
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {command} from '../src/sim.js'
import {saveMatch} from '../src/saves.js'
import {convoy} from './helpers/cargo.js'

const {EARTH_URL,EARTH_CARGO_CONTAINER,CHROMIUM_PATH,GPU}=process.env
assert.ok(EARTH_URL&&EARTH_CARGO_CONTAINER)
const dir='build/cargo'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:CHROMIUM_PATH,args:GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const [profile,lang] of [['EE','de'],['AoC','en']]){
    const full=!!process.env.FULL_HULL
    const {game,units,ship}=convoy(profile,full?4:3)
    let party=units.slice(0,7)
    if(full){
      game.players[0].epoch=8
      game.players[0].ferryLevel=3
      ship.hp=ship.maxHp=530
      party=Array.from({length:14},(_,i)=>({...units[4],id:game.nextId++,x:-27+i%7*.85,z:-5-Math.floor(i/7)}))
      game.entities=game.entities.filter(e=>!units.includes(e)).concat(party)
    }
    const ids=party.map(e=>e.id)
    assert.equal(command(game,0,{type:'board',ids,target:ship.id}),null)
    const room=(full?'Full':'Cargo')+profile+Date.now(),file=dir+'/'+room+'.json'
    saveMatch(file,{game,seats:[null,null],version:1})
    execFileSync('docker',['cp',file,EARTH_CARGO_CONTAINER+':/data/'+room+'.json'])
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    const errors=[]
    let state
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',s=>s.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='state')state=packet.game
      if(packet.type==='error')errors.push(packet.message)
    }))
    await page.goto(EARTH_URL+'/?room='+room+'&lang='+lang)
    await page.locator('#status').getByText(/online/).waitFor()
    await page.locator('#map').click({position:{x:45,y:83}})
    await page.waitForTimeout(500)
    await page.mouse.click(640,398)
    await page.locator('#info').getByText(full?/14\/14/:/10\/10/).waitFor({timeout:5000})
    if(!full)assert.match(await page.locator('#info').textContent(),lang==='de'?/Passagiere 7/:/Passengers 7/)
    const members=page.locator('#members [role=img]')
    assert.equal(await members.count(),4)
    const prefix=dir+'/'+profile+(full?'-late':'')
    await page.screenshot({path:prefix+'-full.jpg'})
    if(full)for(let i=0;i<2;i++){
      await page.locator('#members button').last().click()
      assert.equal(await members.count(),4)
    }
    await page.locator('#members button').last().click()
    assert.equal(await members.count(),full?2:3)
    await page.click('#disembark')
    await page.mouse.move(605,343)
    await page.locator('#notice').getByText(/Jetzt ausladen|Unload now/).waitFor({timeout:4000})
    await page.screenshot({path:prefix+'-preview.jpg'})
    await page.mouse.click(605,343)
    await page.locator('#disembark').waitFor({state:'hidden',timeout:5000})
    assert.ok(ids.every(id=>state.entities.some(e=>e.id===id)))
    assert.equal(state.entities.find(e=>e.id===ship.id).passengers.length,0)
    assert.deepEqual(errors,[])
    console.log(profile,lang,ids.length,'passengers landed')
    await page.close()
  }
}finally{await browser.close()}
