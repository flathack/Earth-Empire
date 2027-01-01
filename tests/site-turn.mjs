import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {launch} from '../tools/bench/launch.js'

const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const browser=await launch(process.env.GPU?'hardware':'software')
const dir='build/site-turn'
await mkdir(dir,{recursive:true})
try{
  for(const kind of ['house','airfield']){
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    const orders=[],errors=[]
    let game
    page.on('pageerror',e=>errors.push(e.message))
    page.on('websocket',socket=>{
      socket.on('framereceived',({payload})=>{
        const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload).toString())
        if(packet.type==='state')game=packet.game
        if(packet.type==='error')errors.push(packet.message)
      })
      socket.on('framesent',({payload})=>{
        const {cmd}=JSON.parse(payload)
        if(cmd?.type==='build')orders.push(cmd)
      })
    })
    await page.goto(base+'/?frameProbe=1&room=turn-'+kind+'-'+Date.now()+'&profile=EE&startEpoch=10')
    await page.locator('#status').getByText(/online/).waitFor()
    await page.mouse.move(742,410)
    await page.mouse.down()
    await page.mouse.move(1000,556,{steps:6})
    await page.mouse.up()
    const button=page.locator('button[data-command="'+kind+'"]')
    await button.waitFor()
    const map=await page.locator('#map').boundingBox()
    await page.mouse.click(map.x+map.width*.295,map.y+map.height*.59)
    await page.mouse.move(960,475)
    await page.mouse.wheel(0,-775)
    await button.click()
    await page.mouse.move(964,539)
    const capture=async name=>{
      await page.locator('#world').evaluate(canvas=>new Promise(resolve=>
        canvas.addEventListener('earth-render',()=>resolve(true),{once:true})))
      await page.screenshot({path:dir+'/'+kind+'-'+name+'.jpg',quality:94})
    }
    await capture('initial')
    for(let i=0;i<4;i++)await page.keyboard.press('Comma')
    for(let i=0;i<(kind==='house'?1:3);i++)await page.keyboard.press('Period')
    await capture('turned')
    assert.equal(orders.length,0)
    await page.mouse.click(964,539)
    const site=()=>game?.entities.find(e=>e.type===kind&&e.owner===0&&e.buildLeft)
    for(let n=0;n<150&&!site()&&!errors.length;n++)await page.waitForTimeout(100)
    assert.deepEqual(errors,[])
    assert.equal(orders.length,1)
    assert.ok(site())
    assert.deepEqual([orders[0].x,orders[0].z],[site().x,site().z])
    if(kind==='house')assert.equal(site().siteTurn,3)
    else assert.equal(site().runway.yaw,Math.PI/12)
    await capture('site')
    await page.close()
  }
  console.log('Keyboard placement of house and runway passed')
}finally{await browser.close()}
