// Wonders on the globe: lobby rule, menu, construction, model, countdown,
// saved session and victory (#621).
import {launch} from '../tools/bench/launch.js'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL??'http://127.0.0.1:8080'
const errors=[]
async function watch(page){
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='warning'&&msg.text().startsWith('Globe models'))errors.push(msg.text())})
  await page.addInitScript(()=>{
    const WS=window.WebSocket
    window.WebSocket=class extends WS{set onmessage(f){super.onmessage=e=>{
      const m=JSON.parse(e.data)
      if(m.entities)window.latest=m
      if(m.bodies)window.config=m
      f(e)
    }}}
  })
}
async function build(page,kind){
  const map=await page.locator('#localMap').boundingBox()
  for(const radius of [.3,.4,.22])for(let i=0;i<8;i++){
    if(await page.inputValue('#action')!==kind)await page.click('[data-build='+kind+']')
    const angle=i*Math.PI/4
    const x=map.x+map.width*(.5+radius*Math.sin(angle)),y=map.y+map.height*(.5-radius*Math.cos(angle))
    await page.mouse.move(x,y)
    await page.mouse.click(x,y)
    try{
      await page.waitForSelector('#contacts .site[data-kind='+kind+']',{timeout:1200})
      return
    }catch{}
  }
  throw Error('No site for '+kind)
}
try{
  await mkdir('build/globe-hud',{recursive:true})
  const page=await browser.newPage({viewport:{width:1600,height:900}})
  await watch(page)
  // The lobby hands the rule to the globe and remembers it.
  await page.goto(base+'/?lang=de')
  await page.click('#home [data-mode=solo]')
  await page.selectOption('[name=mapShape]','globe')
  assert.ok(await page.locator('[name=wonderTarget]').isVisible())
  assert.ok(await page.locator('[name=wonderSeconds]').isDisabled())
  for(const [name,value] of [['startEpoch','14'],['endEpoch','14'],['stock','deathmatch'],['speed','2'],['wonderTarget','1'],['wonderSeconds','60']])
    await page.selectOption('[name='+name+']',value)
  await page.fill('#planet-seed','42')
  await page.click('#lobby button[type=submit]')
  await page.waitForSelector('#contacts .selected')
  assert.deepEqual(await page.evaluate(()=>config.wonders),{required:1,seconds:60})
  await page.evaluate(()=>document.querySelector('#solo-cheats').open=true)
  await page.getByText(/Schnellbau/).first().click()
  await page.evaluate(()=>document.querySelector('#solo-cheats').open=false)
  assert.equal(await page.locator('[data-build=Babel],[data-build=Ishtar],[data-build=Zeus],[data-build=Alexandria],[data-build=Pharos],[data-build=Colosseum]').count(),6)
  assert.match(await page.getAttribute('[data-build=Zeus]','title'),/Zeustempel · 500 Eisen · 500 Holz · 500 Stein/)
  // Every wonder has its own picture in the menu.
  assert.equal(await page.evaluate(()=>new Set(['Babel','Ishtar','Zeus','Alexandria','Pharos','Colosseum']
    .map(kind=>document.querySelector('[data-build='+kind+']').style.getPropertyValue('--art')).filter(Boolean)).size),6)
  await build(page,'Zeus')
  await page.waitForSelector('[data-facility=Wonder]:visible',{timeout:240000})
  await page.keyboard.press('y')
  await page.waitForSelector('[data-facility=Wonder][aria-pressed=true]')
  assert.equal(await page.getAttribute('#health','max'),'3500')
  assert.match(await page.innerText('#tip'),/erholen sich.*Zum Sieg 1 Wunder halten/)
  assert.match(await page.innerText('#wonderClock'),/Dein Wundersieg · \d:\d\d/)
  await page.waitForTimeout(1200)
  await page.screenshot({path:'build/globe-hud/wonder.jpg'})
  await page.click('#saveMatch')
  await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Gespeichert'))
  const left=await page.evaluate(()=>latest.countdowns[0].left)
  await page.reload()
  await page.waitForFunction(()=>window.latest?.countdowns?.length)
  assert.ok(await page.evaluate(()=>latest.countdowns[0].left)<=left)
  await page.getByText('Sieg · Weltwunder',{exact:true}).waitFor({timeout:240000})
  await page.close()

  const english=await browser.newPage({viewport:{width:1600,height:900}})
  await watch(english)
  await english.goto(base+'/planet.html?seed=42&profile=EE&stock=deathmatch&startEpoch=14&endEpoch=14&lang=en#solo')
  await english.waitForSelector('#contacts .selected')
  assert.match(await english.getAttribute('[data-build=Pharos]','title'),/Pharos Lighthouse.*500 iron/i)
  assert.deepEqual(await english.evaluate(()=>config.wonders),{required:0,seconds:0})
  // A fixed first age never unlocks wonders.
  await english.goto(base+'/planet.html?seed=42&profile=AoC&stock=deathmatch&startEpoch=6&endEpoch=6&lang=en#solo')
  await english.waitForSelector('#contacts .selected')
  assert.equal(await english.locator('[data-build=Pharos]').count(),0)
  assert.deepEqual(errors,[])
  console.log('Wonders: lobby, menu, construction, countdown, saved session, victory and both languages passed')
}finally{await browser.close()}
