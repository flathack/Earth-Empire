import {launch} from '../tools/bench/launch.js'
import assert from 'node:assert/strict'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL||'http://127.0.0.1:8080'
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const enter=mode=>page.click('#home [data-mode='+mode+']')
  const field=name=>'[name='+name+']'
  const check=async values=>{
    for(const [selector,value] of Object.entries(values))assert.equal(await page.inputValue(selector),value,selector)
  }
  const shape=field('mapShape')
  await page.goto(base+'/?lang=de')
  await enter('multi')
  await check({[shape]:'globe'})
  await page.selectOption(shape,'rectangle')
  await page.fill(field('room'),'PrivateRoom')
  const flat={mapType:'generated',terrainKind:'2',mapSize:'9',profile:'AoC',startEpoch:'14',endEpoch:'15'}
  for(const [name,value] of Object.entries(flat))await page.selectOption(field(name),value)
  await page.fill(field('seed'),'0')
  await page.selectOption(shape,'globe')
  await page.selectOption('#planet-radius','12000')
  await page.selectOption('#planet-age','15')
  await page.fill('#planet-seed','4294967295')
  await page.click('#cancel')
  await enter('solo')
  await check({[shape]:'globe',[field('mapType')]:'river',[field('profile')]:'AoC'})
  await page.selectOption(shape,'globe')
  await page.selectOption('#planet-age','5')
  await page.click('#planet-settings button')
  const seed=await page.inputValue('#planet-seed')
  await page.fill('#planet-seed','4294967296')
  await page.goto(base+'/?lang=en')
  await enter('solo')
  await check({[shape]:'globe','#planet-age':'5','#planet-radius':'2048','#planet-seed':seed})
  await page.click('#cancel')
  await enter('multi')
  await check({[shape]:'globe','#planet-age':'15','#planet-radius':'12000','#planet-seed':'4294967295'})
  assert.match(await page.innerText('#planet-settings output'),/space flight/)
  await page.selectOption(shape,'rectangle')
  assert.notEqual(await page.inputValue(field('room')),'PrivateRoom')
  await check({[field('seed')]:'0'})
  for(const [name,value] of Object.entries({...flat,startEpoch:"15"}))await check({[field(name)]:value})
  await page.fill(field('seed'),'')
  await page.reload()
  await enter('multi')
  await check({[shape]:'rectangle',[field('seed')]:'',[field('mapSize')]:'9'})
  await page.evaluate(()=>{
    localStorage.setItem('earth.maps.v1.multi','{')
    localStorage.setItem('earth.maps.v1.solo',JSON.stringify({radius:'17',age:'99',mapShape:'globe',planetSeed:'-8'}))
  })
  await page.reload()
  await enter('multi')
  await check({[shape]:'globe'})
  await page.click('#cancel')
  await enter('solo')
  await check({'#planet-radius':'2048','#planet-age':'1'})
  assert.ok(await page.locator('#planet-seed').evaluate(el=>el.validity.valid))
  assert.deepEqual(errors,[])
  console.log('Map drafts passed: solo, multiplayer, both shapes, reload, language, invalid data')
}finally{await browser.close()}
