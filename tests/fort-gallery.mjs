// Fixed visual fixture. Use a disposable Docker volume for the two saves.
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createGame} from '../src/sim.js'
import {saveMatch} from '../src/saves.js'
import {buildings} from '../web/construction.js'

const {EARTH_URL,EARTH_FORT_CONTAINER,CHROMIUM_PATH,GPU}=process.env
assert.ok(EARTH_URL&&EARTH_FORT_CONTAINER,'Specify the test container and its URL')
const dir='build/fort-gallery'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:CHROMIUM_PATH,args:GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const profile of ['EE','AoC']){
    const game=createGame(2,{profile,startEpoch:14,stock:'deathmatch'})
    const room='Stone'+profile+Date.now(),file=dir+'/'+room+'.json'
    // Parallel to the camera's local x axis, away from the starting town.
    for(const [type,dx] of [['tower',-6.1],['wall',-3.98],['wall',-2.28],['gate',0],['wall',2.28],['wall',3.98],['tower',6.1]]){
      const {hp,ticks}=buildings[type]
      game.entities.push({type,x:-23.83+dx*Math.cos(.38),z:10+dx*Math.sin(.38),
        id:game.nextId++,queue:[],owner:0,buildLeft:0,buildTotal:ticks,hp,maxHp:hp})
    }
    saveMatch(file,{game,seats:[null,null],version:1})
    execFileSync('docker',['cp',file,EARTH_FORT_CONTAINER+':/data/'+room+'.json'])
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.goto(EARTH_URL+'/?room='+room)
    await page.locator('#status').getByText(/online/).waitFor()
    await page.click('#game-time')
    await page.locator('#map').click({position:{x:45,y:103}})
    await page.mouse.click(965,680)
    await page.mouse.wheel(0,-920)
    await page.waitForTimeout(2000)
    await page.locator('#game-time').getByText(/[0-9] FPS/).waitFor()
    console.log(profile,browser.version(),await page.locator('#game-time').textContent())
    await page.screenshot({path:dir+'/'+profile+'-hud.png'})
    await page.addStyleTag({content:'body > :not(#world){visibility:hidden!important}'})
    await page.screenshot({path:dir+'/'+profile+'-line.png'})
    await page.mouse.wheel(0,-520)
    await page.waitForTimeout(1200)
    await page.screenshot({path:dir+'/'+profile+'-gate.png'})
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
