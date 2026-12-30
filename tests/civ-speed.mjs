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
  for(const [profile,lang,label] of [['EE','de','Bewegungstempo'],['AoC','en','Movement speed']]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    const errors=[]
    let choice
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type==='state')choice=packet.game.players[0]?.civilization
    }))
    await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
    await page.goto(origin+'/?room=CivSpeed'+Date.now())
    await page.click('#room')
    await page.selectOption('#lobby [name=profile]',profile)
    await page.selectOption('#solo-civ-mode','custom')
    const edit=i=>page.click('#solo-civ-choices [data-seat="'+i+'"]')
    const bonus=id=>page.locator('#civ-list button[value="'+id+'"]')
    const speed=bonus(11)
    const expected={version:2,profile,preset:0,mask:(1<<11)|(1<<9)}
    const slot=i=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),'earth:civ:1:'+profile+':'+i)
    await edit(0)
    assert.equal(await page.locator('#civ-list button').count(),12)
    assert.equal(await speed.locator('xpath=../h3').textContent(),lang==='de'?'Bürger und Fischerboote':'Citizens and fishing boats')
    assert.ok((await speed.textContent()).includes(label))
    assert.equal(await speed.locator('span').textContent(),'+20 %')
    assert.equal(await speed.locator('small').textContent(),'+4')
    await bonus(9).click()
    assert.equal(await speed.locator('small').textContent(),'+6')
    await speed.click()
    assert.equal(await speed.locator('small').textContent(),'−6')
    assert.match(await page.textContent('#civ-summary'),/^9 \/ 100/)
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),expected)
    await speed.click()
    assert.match(await page.textContent('#civ-summary'),/^3 \/ 100/)
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),{...expected,version:1,mask:1<<9})
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-load')
    assert.equal(await speed.getAttribute('aria-pressed'),'true')
    await page.screenshot({path:dir+'/speed-'+lang+'.jpg',quality:92})
    await page.click('#civ-apply')
    await edit(1)
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-load')
    assert.equal(await speed.getAttribute('aria-pressed'),'false')
    await page.click('#civ-apply')
    await page.click('#solo')
    await page.waitForURL(/solo=1/)
    for(const reload of [false,true]){
      if(reload){
        choice=undefined
        await page.reload()
      }
      await page.click('#heritage-open')
      assert.deepEqual(choice,expected)
      assert.match(await page.textContent('#heritage-summary'),/^9 \/ 100/)
      assert.ok(await page.locator('#heritage-bonuses').getByText(label,{exact:true}).isVisible())
      await page.click('#heritage-close')
    }
    assert.deepEqual(errors,[])
    console.log(profile,lang,'custom speed, v1/v2 slots, solo start and reload passed')
    await page.close()
  }
}finally{await browser.close()}
