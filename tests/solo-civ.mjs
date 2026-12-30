import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir='build/civilizations'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const [profile,lang,mode] of [['EE','de','custom'],['AoC','en','preset']]){
    const p=await browser.newPage({viewport:{width:1280,height:800}})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.addInitScript(lang=>localStorage.setItem('language',lang),lang)
    await p.goto(origin+'/?room=SoloCheck'+Date.now())
    await p.locator('#room').filter({hasText:'SoloCheck'}).click()
    const start=p.locator('#solo')
    const edit=i=>p.locator('#solo-civ-choices [data-seat="'+i+'"]')
    const setProfile=value=>p.selectOption('#lobby [name=profile]',value)
    const quick=p.locator('#solo-pick')
    await setProfile(profile)
    assert.ok(await start.isEnabled())
    await quick.click()
    assert.equal(await p.locator('#civ-presets option').count(),profile==='EE'?21:23)
    await p.click('#civ-close')
    assert.ok(await start.isEnabled())
    assert.equal(await p.inputValue('#solo-civ-mode'),'')
    await quick.click()
    await p.selectOption('#civ-presets','3')
    const name=await p.locator('#civ-presets option:checked').innerText()
    assert.ok(await p.locator('#civ-list button:visible').count()>0)
    assert.equal(await p.locator('#civ-list button[aria-pressed=false]:visible').count(),0)
    await p.click('#civ-apply')
    assert.ok((await edit(0).innerText()).includes(name))
    assert.ok(await start.isDisabled())
    await setProfile(profile==='EE'?'AoC':'EE')
    assert.ok(!(await edit(0).innerText()).includes(name))
    await p.selectOption('#solo-civ-mode',mode)
    await edit(0).click()
    await p.click('#civ-close')
    assert.ok(await start.isDisabled())
    await setProfile(profile)
    for(const i of [0,1]){
      await edit(i).click()
      if(mode==='custom'){
        for(const id of i?[2]:[0,1,6,7,8,9,10])await p.click('#civ-list button[value="'+id+'"]')
      }else await p.selectOption('#civ-presets',i?'2':'3')
      await p.click('#civ-apply')
      assert.equal(await start.isDisabled(),i===0)
    }
    await start.scrollIntoViewIfNeeded()
    await p.screenshot({path:dir+'/solo-'+profile+'.png'})
    await start.click()
    await p.waitForURL(/solo=1/)
    assert.doesNotMatch(p.url(),/civilizations|soloChoices|mask/)
    for(const reload of [false,true]){
      if(reload)await p.reload()
      const overview=p.getByRole('button',{name:lang==='de'?'Zivilisation':'Civilization',exact:true})
      await overview.waitFor()
      await p.getByRole('button',{name:lang==='de'?/^Bürger · 40 Nahrung/:/^Citizen · 40 Food/}).waitFor()
      assert.equal(await p.evaluate(()=>Object.keys(sessionStorage).some(k=>k.startsWith('earth:solo:'))),false)
      await overview.click()
      await p.locator('#heritage[open]').waitFor()
      assert.match(await p.locator('#heritage h2').innerText(),new RegExp(profile+'$'))
      if(reload)await p.screenshot({path:dir+'/solo-reload-'+profile+'.png'})
    }
    assert.deepEqual(errors,[])
    console.log(profile,mode,'solo creation and reload passed')
    await p.close()
  }
  const p=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await p.addInitScript(()=>localStorage.setItem('language','de'))
  await p.goto(origin+'/?room=Atlas'+Date.now()+'&solo=1&mapType=generated&terrainKind=1&mapSize=7&seed=42')
  await p.locator('#room').filter({hasText:'Atlas'}).click()
  await p.selectOption('[name=startEpoch]','7')
  await p.click('#solo-pick')
  await p.selectOption('#civ-presets','17')

  await p.click('#civ-apply')
  await p.click('#solo-civ-choices [data-seat="1"]')
  await p.selectOption('#civ-presets','2')
  await p.click('#civ-apply')
  await p.click('#solo')
  await p.waitForURL(/Solo-/)
  assert.equal(new URL(p.url()).searchParams.get('mapSize'),'7')
  assert.equal(new URL(p.url()).searchParams.get('startEpoch'),'7')
  // 200 base places, 15% for this preset, five from Sanitation I.
  await p.locator('#population').filter({hasText:/6\/235$/}).waitFor()
  await p.click('#idle')
  await p.mouse.move(930,447)
  await p.mouse.wheel(0,-1250)
  await p.click('#idle')
  await p.evaluate(async()=>{for(let i=0;i<35;i++)await new Promise(r=>requestAnimationFrame(r))})
  await p.screenshot({path:dir+'/japan.png'})
  await p.getByRole('button',{name:'Zivilisation',exact:true}).click()
  assert.match(await p.locator('#heritage h2').innerText(),/Japaner/)
  assert.deepEqual(errors,[])
  await p.close()
  console.log('Japanese preset on Titan, Renaissance start and capacity verified')
}finally{await browser.close()}
