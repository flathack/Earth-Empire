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
  for(const [profile,lang,mode,pick] of [['EE','de','custom'],['AoC','en','preset','3'],['AoC','en','preset','24']]){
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
    assert.equal(await p.locator('#civ-presets option').count(),profile==='EE'?21:24)
    const age=p.locator('#civ-age')
    assert.equal(await age.locator('option').count(),profile==='EE'?14:15)
    const startAge=await p.inputValue('[name=startEpoch]')
    assert.equal(await age.inputValue(),startAge)
    const frame=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
      const canvas=document.querySelector('#civ-figures')
      const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
      const tones=[new Set(),new Set(),new Set()]
      let hash=0,total=0
      for(let j=0;j<pixels.length;j+=16){
        if(pixels[j+3])total++
        if(pixels[j+3]===255){
          const group=Math.floor(((j/4)%canvas.width)*3/canvas.width)
          tones[group].add((pixels[j]>>3)*1024+(pixels[j+1]>>3)*32+(pixels[j+2]>>3))
        }
        hash=Math.imul(hash^pixels[j]^pixels[j+1]<<8^pixels[j+2]<<16,16777619)
      }
      resolve({hash,total,tones:tones.map(set=>set.size),label:canvas.getAttribute('aria-label')})
    })))
    const first=await frame()
    assert.ok(first.total>3000&&first.total<70000)
    const groups=new Set([first.hash])
    for(let i=1;i<4;i++){
      await p.click('#civ-variants')
      groups.add((await frame()).hash)
    }
    assert.equal(groups.size,4)
    await p.screenshot({path:dir+'/faces-'+profile+'.png'})
    await p.click('#civ-prev')
    assert.equal(await p.inputValue('#civ-presets'),profile==='EE'?'21':'24')
    assert.notEqual((await frame()).label,first.label)
    await p.click('#civ-next')
    assert.equal(await p.inputValue('#civ-presets'),'1')
    await p.click('#civ-variants')
    assert.equal((await frame()).hash,first.hash)
    await age.selectOption('7')
    assert.notEqual((await frame()).hash,first.hash)
    for(const preset of await p.locator('#civ-presets option').allTextContents()){
      await p.selectOption('#civ-presets',{label:preset})
      const {label,total,tones}=await frame()
      assert.ok(tones.every(n=>n>40),preset+" palette "+tones)
      assert.ok(label.startsWith(preset),label)
      assert.ok(total>3000&&total<70000,preset)
    }
    const samples=profile==='EE'?
      [3,6,4,4,4,4,5,6,4,6,6,4,6,8,4,6,7,5,8,4,3]:
      [7,7,4,6,6,5,7,5,6,4,4,6,4,5,4,4,7,7,8,6,7,8,8,7]
    const follow=p.locator('#civ-follow')
    await follow.check()
    for(const [index,epoch] of samples.entries()){
      const preset=index+1
      await p.selectOption('#civ-presets',String(preset))
      const marker=lang==='de'?'Gewand':'Costume'
      assert.ok((await age.locator('option[value="'+epoch+'"]').innerText()).includes(marker))
      assert.ok(!(await age.locator('option[value="1"]').innerText()).includes(marker))
      assert.equal(await age.inputValue(),String(epoch))
      const wearing=await frame()
      assert.ok(wearing.tones.every(n=>n>40),wearing.label)
      if([9,14,19,21,24].includes(preset))await p.screenshot({path:dir+'/fabric-'+profile+'-'+preset+'.png'})
    }
    await follow.uncheck()
    assert.equal(await age.inputValue(),'7')
    await follow.check()
    await age.selectOption('1')
    assert.ok(!await follow.isChecked())
    await age.selectOption('7')
    await p.selectOption('#civ-presets',profile==='EE'?'17':'2')
    for(const [width,height] of [[390,800],[960,660],[1280,660],[1280,800]]){
      await p.setViewportSize({width,height})
      assert.ok(await p.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth))
      assert.ok(await p.evaluate(()=>document.querySelector("#civ-variants").getBoundingClientRect().bottom<=document.querySelector("#civ-note").getBoundingClientRect().top))
      await p.screenshot({path:dir+'/preview-'+profile+'-'+width+'.png'})
    }
    assert.equal(await p.inputValue('[name=startEpoch]'),startAge)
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
    const roll=p.locator('#solo-roll')
    await roll.click()
    assert.ok(await start.isEnabled())
    const opponent=await edit(1).innerText()
    assert.ok(!opponent.includes(name))
    await roll.click()
    assert.notEqual(await edit(1).innerText(),opponent)
    await setProfile(profile==='EE'?'AoC':'EE')
    assert.ok(await roll.isDisabled())
    assert.ok(!(await edit(0).innerText()).includes(name))
    await p.selectOption('#solo-civ-mode',mode)
    await edit(0).click()
    assert.equal(await p.isVisible('#civ-prev'),mode==='preset')
    await p.click('#civ-close')
    assert.ok(await start.isDisabled())
    await setProfile(profile)
    for(const i of [0,1]){
      await edit(i).click()
      if(mode==='custom'){
        for(const id of i?[2]:[0,1,6,7,8,9,10])await p.click('#civ-list button[value="'+id+'"]')
      }else await p.selectOption('#civ-presets',i?'2':pick)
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
      await p.getByRole('button',{name:lang==='de'?/^Bürger · 40 Nahrung/:pick==='24'?/^Citizen · 50 Food/:/^Citizen · 40 Food/}).waitFor()
      assert.equal(await p.evaluate(()=>Object.keys(sessionStorage).some(k=>k.startsWith('earth:solo:'))),false)
      await overview.click()
      await p.locator('#heritage[open]').waitFor()
      assert.match(await p.locator('#heritage h2').innerText(),new RegExp(profile+'$'))
      if(pick==='24')assert.match(await p.locator('#heritage h2').innerText(),/Spanish/)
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
  await p.click('#solo-roll')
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
