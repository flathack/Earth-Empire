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
    await p.click('#room')
    const start=p.locator('#solo')
    const edit=i=>p.locator('#solo-civ-choices [data-seat="'+i+'"]')
    const setProfile=value=>p.selectOption('#lobby [name=profile]',value)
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
}finally{await browser.close()}
