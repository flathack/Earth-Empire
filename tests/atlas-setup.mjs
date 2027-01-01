import {launch} from '../tools/bench/launch.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const base=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await launch(process.env.GPU?'hardware':'software')
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[],sockets=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',ws=>sockets.push(new URL(ws.url()).pathname))
  // The link router loads the renderer asynchronously. A click before
  // its handlers exist must not be possible, even over a slow connection.
  for(const [name,button] of [['planet','#camp'],['atlas','#launch']]){
    const module='**/'+name+'.js'
    let visible
    await page.route(module,async route=>{
      visible=await page.locator('html').isVisible()
      await route.continue()
    },{times:1})
    await page.goto(base+'/'+name+'.html?atlas=1&seed=42')
    await page.waitForSelector(button)
    assert.equal(visible,false,name+' controls exposed before module startup')
  }
  async function settings(url,shape){
    await page.goto(base+url)
    await page.waitForSelector('#lobby[open][data-mode=solo]')
    assert.equal(new URL(page.url()).pathname,'/')
    assert.equal(await page.inputValue('[name=mapShape]'),shape)
    assert.equal(await page.locator('#result').count(),0)
    assert.deepEqual(sockets,[])
  }
  await settings('/planet.html?kind=4&size=8&seats=2&seed=2928088087&body=0&radius=2048','globe')
  assert.equal(await page.inputValue('#planet-seed'),'2928088087')
  assert.equal(await page.inputValue('#planet-radius'),'2048')
  await page.waitForSelector('#planet-settings canvas')
  await mkdir('build/globe-lobby',{recursive:true})
  await page.screenshot({path:'build/globe-lobby/atlas-setup.jpg'})
  await page.selectOption('[name=mapShape]','rectangle')
  assert.equal(await page.inputValue('[name=terrainKind]'),'4')
  assert.equal(await page.inputValue('[name=mapSize]'),'8')
  assert.equal(await page.inputValue('[name=seed]'),'2928088087')
  await settings('/atlas.html?kind=2&size=5&seed=0&seats=4&lang=en','rectangle')
  assert.equal(await page.textContent('#lobby-title'),'Single player')
  assert.equal(await page.inputValue('[name=mapType]'),'generated')
  assert.equal(await page.inputValue('[name=terrainKind]'),'2')
  assert.equal(await page.inputValue('[name=mapSize]'),'5')
  assert.equal(await page.inputValue('[name=seed]'),'0')
  await settings('/planet.html?seed=42&radius=4096&profile=EE&startEpoch=7&stock=deathmatch&speed=0.5','globe')
  assert.equal(await page.inputValue('#planet-radius'),'4096')
  assert.equal(await page.inputValue('#planet-profile'),'EE')
  assert.equal(await page.inputValue('#planet-age'),'7')
  assert.equal(await page.inputValue('[name=stock]'),'deathmatch')
  assert.equal(await page.inputValue('[name=speed]'),'0.5')
  await page.click('#lobby button[type=submit]')
  await page.waitForSelector('#controls')
  await page.waitForSelector('#contacts .selected')
  assert.deepEqual(sockets,['/planet-match'])
  assert.deepEqual(errors,[])
  console.log('Legacy atlas URLs open single-player configuration and connect only on explicit start')
}finally{await browser.close()}
