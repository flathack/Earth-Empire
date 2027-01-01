import {inspectSelection} from './helpers/hud-layout.js'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='build/hud'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
async function run(lang){
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.setDefaultTimeout(15000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(!r.ok()&&/\.(svg|webp)$/.test(r.url()))errors.push(r.url())})
  const el=id=>page.locator('#'+id)
  const group=el('groups').locator('button').first()
  const capture=name=>page.screenshot({path:dir+'/'+lang+'-'+name+'.jpg',quality:90})
  const commands=async required=>{
    const tiles=await el('actions').locator('button').evaluateAll(buttons=>buttons.map(button=>{
      const style=getComputedStyle(button,'::before')
      return {id:button.dataset.command,image:style.backgroundImage,position:style.backgroundPosition,
        size:parseFloat(style.width),text:button.textContent}
    }))
    for(const tile of tiles){
      assert.ok(tile.id&&tile.text&&tile.size>=22)
      assert.match(tile.image,/\/((action-art|ability-art|build-art|hud-relief|fort-art|research-art|warrior-line|strategists|siege-art|stable-art)\.svg|portraits\.webp)/)
    }
    const selected=required.map(id=>tiles.find(tile=>tile.id===id))
    assert.ok(selected.every(Boolean),JSON.stringify(tiles))
    assert.equal(new Set(selected.map(tile=>tile.image+tile.position)).size,required.length)
  }
  const layout=()=>page.evaluate(()=>{
    const rect=id=>document.getElementById(id).getBoundingClientRect()
    const stock=rect('stock'),map=rect('map'),selection=rect('selection')
    const fits=['selection','actions','stock','groups','map','navigation','commands','economy']
      .filter(id=>{
        const el=document.getElementById(id),r=rect(id)
        return r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||el.scrollWidth>el.clientWidth+1
      })
    const positioned=innerWidth===390?
      selection.bottom<=rect('commands').top&&selection.width===innerWidth&&rect('name').height<25:
      selection.right<=stock.left
    return {fits,anchored:stock.y>innerHeight*.72&&positioned&&stock.right<=map.left,
      x:map.x,y:map.y,stock:stock.y,square:Math.abs(map.width-map.height)<1}
  })
  try{
    await page.goto(origin+'/?room=hud-'+lang+'-'+Date.now()+'&lang='+lang+'&stock=deathmatch&startEpoch=4')
    await el('status').getByText(/online/).waitFor()
    await el('idle').getByText(/4$/).waitFor()
    await page.waitForTimeout(300)
    const town=await el('name').textContent()
    assert.equal(await el('groups').locator('button').count(),10)
    const clock=el('game-time')
    assert.match(await clock.textContent(),/×$/)
    await clock.click()
    await clock.getByText(/^\d+(\.\d+)? FPS$/).waitFor()
    assert.equal(await clock.getAttribute('aria-pressed'),'true')
    await capture('fps')
    await clock.click()
    assert.match(await clock.textContent(),/×$/)
    const initial=await layout()
    await commands(['villager','advance','research','rally'])
    const rally=el('actions').locator('[data-command=rally]')
    await rally.click()
    assert.equal(await rally.getAttribute('aria-current'),'true')
    await page.keyboard.press('Escape')
    assert.equal(await rally.getAttribute('aria-current'),null)
    const relief=el('relief')
    assert.match(await relief.evaluate(el=>getComputedStyle(el).backgroundImage),/portraits\.webp/)
    const citizen=await el('actions').locator('[data-unit=villager]').evaluate(el=>
      getComputedStyle(el,'::before').backgroundPosition.split(',')[0])
    const size=await page.evaluate(async()=>{
      const img=new Image()
      img.src='/portraits.webp'
      await img.decode()
      return [img.naturalWidth,img.naturalHeight]
    })
    assert.deepEqual(size,[1008,1440])
    await capture('town')
    await inspectSelection(page,lang,'town')
    await page.mouse.move(450,225)
    await page.mouse.down()
    await page.mouse.move(845,415,{steps:4})
    await page.mouse.up()
    const members=el('members').locator('button.member')
    assert.equal(await members.count(),4)
    assert.equal(await el('member-page').textContent(),'1 / 2')
    assert.equal(await members.first().getAttribute('data-kind'),'villager')
    const forward=el('members').getByRole('button',{name:lang==='en'?'Next units':'Weitere Einheiten'})
    await forward.click()
    await page.waitForTimeout(300)
    assert.equal(await members.count(),2)
    assert.match(await members.last().getAttribute('title'),/6\/6$/)
    assert.equal(await el('member-page').textContent(),'2 / 2')
    await capture('members')
    await members.last().click()
    assert.equal(await el('relief').getAttribute('data-kind'),'phalanx')
    assert.ok(await el('members').isHidden())
    await el('idle').click()
    assert.equal(await el('name').textContent(),lang==='en'?'Citizen':'Bürger')
    assert.equal(await relief.getAttribute('data-kind'),'villager')
    assert.equal(await relief.evaluate(el=>getComputedStyle(el).backgroundPosition.split(',')[0]),citizen)
    assert.deepEqual(await layout(),initial)
    await commands(['patrol','guard','stop','settlement','house','populate','barracks','farm','temple','dock','forts'])
    const house=el('actions').locator('[data-command=house]')
    await page.mouse.move(160,170)
    await el('actions').locator('[data-command=settlement]').focus()
    await page.keyboard.press('Tab')
    assert.ok(await house.evaluate(el=>el===document.activeElement))
    assert.equal(await el('action-help').textContent(),await house.textContent())
    await house.hover()
    assert.equal(await el('action-help').textContent(),await house.textContent())
    await capture('build')
    await inspectSelection(page,lang,'build')
    await house.click()
    await el('notice').getByText(/Bauplatz anklicken|Click site/).waitFor()
    assert.equal(await house.getAttribute('aria-current'),'true')
    await page.keyboard.press('Escape')
    assert.equal(await house.getAttribute('aria-current'),null)
    const forts=el('actions').locator('[data-command=forts]')
    await forts.click()
    await page.click('[data-fort=wall]')
    assert.equal(await forts.getAttribute('aria-current'),'true')
    await page.keyboard.press('Escape')
    assert.equal(await forts.getAttribute('aria-current'),null)
    await el('idle').click({modifiers:['Shift']})
    await group.click({modifiers:['Shift']})
    assert.equal(await group.getAttribute('data-count'),'2')
    assert.match(await el('info').textContent(),/150 \/ 150/)
    await el('idle').click()
    await page.keyboard.press('1')
    assert.equal(await el('name').textContent(),lang==='en'?'2 selected':'2 ausgewählt')
    await el('idle').click()
    await group.dblclick()
    assert.equal(await group.getAttribute('aria-pressed'),'true')
    await page.waitForFunction(()=>document.querySelector('#notice').hidden)
    for(const [width,height] of [[1280,720],[1920,1080],[2560,1440],[800,600],[640,480],[390,844]]){
      await page.setViewportSize({width,height})
      await page.waitForTimeout(250)
      const bounds=await layout()
      console.log(lang,width,bounds)
      await capture(width)
      assert.equal(await members.count(),2)
      assert.ok(await el('members').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      assert.ok(await el('actions').evaluate(el=>el.scrollHeight<=el.clientHeight+1),
        'citizen commands clipped at '+width)
      assert.deepEqual(bounds.fits,[])
      assert.ok(bounds.anchored&&bounds.square)
    }
    await el('world').focus()
    await page.evaluate(()=>document.activeElement.blur())
    await page.keyboard.press('Space')
    assert.equal(await el('name').textContent(),town)
    assert.deepEqual(errors,[])
  }finally{await page.close()}
}
async function touch(){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  try{
    await page.goto(origin+'/?room=hud-touch-'+Date.now()+'&lang=de&startEpoch=4')
    await page.locator('#idle').getByText(/4$/).waitFor()
    const age=page.locator('[data-command=advance]')
    await age.waitFor()
    assert.ok(await age.isDisabled())
    assert.match(await age.locator('span').evaluate(span=>getComputedStyle(span,'::after').content),/fertige Kasernen/)
    await page.tap('#idle')
    const house=page.getByRole('button',{name:/^Wohnhaus ·/})
    await house.scrollIntoViewIfNeeded()
    assert.ok(await house.locator('span').evaluate(s=>s.clientWidth>40))
    await page.screenshot({path:dir+'/touch.jpg'})
    await house.tap()
    await page.locator('#notice').getByText(/Bauplatz anklicken/).waitFor()
  }finally{await page.close()}
}
try{
  for(const lang of ['de','en'])await run(lang)
  await touch()
}finally{await browser.close()}
