import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const touch=process.env.TOUCH==='1'
const dir=touch?'build/hud-touch':'build/hud'
await mkdir(dir,{recursive:true})
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:gpu?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})

async function waitFor(check,errors,label,ms=45000){
  const end=Date.now()+ms
  while(!check()){
    assert.deepEqual(errors,[],label)
    if(Date.now()>end)throw Error('Timeout waiting for '+label)
    await new Promise(r=>setTimeout(r,60))
  }
}

async function sampleFps(page){
  return page.evaluate(async()=>{
    const stamps=[]
    for(let i=0;i<=30;i++)stamps.push(await new Promise(requestAnimationFrame))
    return Number((30000/(stamps.at(-1)-stamps[0])).toFixed(1))
  })
}

async function run(profile,lang){
  const de=lang==='de'
  const page=await browser.newPage({hasTouch:touch,viewport:{width:1280,height:800}})
  page.setDefaultTimeout(process.env.LITE?90000:45000)
  const errors=[],commands=[]
  let game
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',socket=>{
    socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(typeof payload==='string'?payload:gunzipSync(payload).toString())
      if(packet.type==='state')game=packet.game
      if(packet.type==='error')errors.push(packet.message)
    })
    socket.on('framesent',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='command')commands.push(packet.cmd)
    })
  })
  const snap=name=>page.screenshot({path:`${dir}/${profile}-${lang}-cmd-${name}.jpg`,quality:92})
  try{
    // Part 1: Selection switching, building shortfall locks, free placement,
    // cancel-construction hotkey, training, research, queue & refunds.
    await page.goto(`${origin}/?room=uicmd-${profile}-${Date.now()}&profile=${profile}&lang=${lang}&stock=river&startEpoch=4&speed=2${process.env.LITE?'&lite=1&fps=2':''}`)
    await page.locator('#status').getByText(/online/).waitFor()
    await waitFor(()=>game?.entities?.length>0,errors,'initial river state')
    assert.equal(game.settings.profile,profile)

    // Prerequisite lock reason on age advance at Town Centre.
    const advance=page.locator('#actions [data-command=advance]')
    await advance.waitFor()
    assert.ok(await advance.isDisabled())
    assert.match(await advance.textContent(),/1\/2/)
    assert.match(await advance.getAttribute('title'),de?/fertige Kasernen/:/completed barracks/)

    // Select citizens with initial camera centered on Town Centre, check free placement
    // (non-integer world coordinates) and live building resource lock reasons from Rust.
    await page.mouse.move(510,330)
    await page.mouse.down()
    await page.mouse.move(650,398,{steps:5})
    await page.mouse.up()
    await page.locator('#members button.member').first().waitFor()
    // Control group assign + member switch + group recall.
    await page.keyboard.press('Shift+1')
    await page.locator('#notice').getByText(de?/Gruppe gespeichert/:/Group saved/).waitFor()
    await page.locator('#members button.member').last().click()
    await page.locator('#name').getByText(de?'Bürger':'Citizen',{exact:true}).waitFor()
    await page.keyboard.press('1')
    await page.locator('#members button.member').first().waitFor()

    const barracksBtn=page.locator('#actions [data-command=barracks]')
    await barracksBtn.waitFor()
    assert.ok(await barracksBtn.isEnabled())
    // Place two barracks (2 × 225 = 450 wood out of 550 -> 100 wood left).
    await barracksBtn.click()
    assert.equal(await barracksBtn.getAttribute('aria-current'),'true')
    await page.keyboard.down('Shift')
    await page.mouse.click(283,397)
    await page.mouse.click(1057,431)
    await page.keyboard.up('Shift')
    assert.equal(await barracksBtn.getAttribute('aria-current'),'true')
    await page.keyboard.press('Escape')
    assert.equal(await barracksBtn.getAttribute('aria-current'),null)
    await waitFor(()=>game.entities.filter(e=>e.owner===0&&e.type==='barracks'&&e.buildLeft).length===2,errors,'two barracks sites')
    const sites=game.entities.filter(e=>e.owner===0&&e.type==='barracks'&&e.buildLeft)
    assert.ok(sites.some(s=>!Number.isInteger(s.x)||!Number.isInteger(s.z)),'Expected free fractional placement: '+JSON.stringify(sites))
    const buildOrders=commands.filter(c=>c.type==='build'&&c.kind==='barracks')
    assert.equal(buildOrders.length,2)
    assert.ok(buildOrders.some(c=>!Number.isInteger(c.x)||!Number.isInteger(c.z)))

    // Freeze progress before slow screenshot capture. A completed first site
    // must not satisfy the later wait for removal of the second site.
    await page.click('#stop')
    await waitFor(()=>commands.at(-1)?.type==='stop'&&
      game.entities.every(e=>!buildOrders[0].ids.includes(e.id)||!e.order),errors,'builders stopped')
    const second=sites.find(e=>e.x===buildOrders[1].x&&e.z===buildOrders[1].z)
    assert.ok(second)
    const stopped=game.entities.find(e=>e.id===second.id)
    assert.equal(stopped.buildLeft,stopped.buildTotal)
    assert.equal(game.players[0].wood,100)

    // With 100 wood left, barracks (225 wood) must be disabled with exact shortfall.
    await page.locator('#actions [data-command=barracks][data-blocked=resources]:disabled').waitFor()
    const shortage=await barracksBtn.locator('span').getAttribute('data-reason')
    assert.match(shortage,de?/Rohstoffe fehlen.*125 Holz/:/Insufficient resources.*125 Wood/)
    assert.ok((await barracksBtn.getAttribute('aria-description')).includes(shortage))
    await barracksBtn.hover()
    assert.ok((await page.locator('#action-help').textContent()).includes(shortage))
    await snap('build-shortage')

    // Fortifications picker shows costs and stats cleanly.
    await page.click('#actions [data-command=forts]')
    const tower=page.locator('#wonder-cards [data-fort=tower]')
    await tower.waitFor()
    assert.ok(await tower.isEnabled())
    assert.match(await tower.textContent(),de?/Stein/:/Stone/)
    await page.click('#wonder-close')

    // Select queued foundation -> verify progress bar & cancel-construction hotkey -> cancel with Delete.
    await page.mouse.click(1057,431)
    const cancelBuild=page.locator('#actions [data-command=cancel]')
    await cancelBuild.waitFor()
    assert.match(await cancelBuild.textContent(),de?/Bau abbrechen · Entf/:/Cancel construction · Delete/)
    assert.ok(await page.locator('#progress').isVisible())
    await snap('build-cancel-hotkey')
    await page.keyboard.press('Delete')
    await waitFor(()=>!game.entities.some(e=>e.id===second.id),errors,'abandoned second barracks')
    assert.equal(commands.at(-1).type,'abandon')
    assert.deepEqual(commands.at(-1).ids,[second.id])
    assert.equal(game.players[0].wood,325)

    // Back to citizen: barracks button live-unlocked after refund.
    await page.click('#idle')
    await page.locator('#actions [data-command=barracks]:enabled').waitFor()
    assert.equal(await barracksBtn.locator('span').getAttribute('data-reason'),'')

    // Town Centre: research + Shift-batch training + progress + right-click dequeue + cancel refund.
    await page.evaluate(()=>document.activeElement?.blur())
    await page.keyboard.press('Space')
    const foodBefore=game.players[0].food
    await page.click('#actions [data-tech=metal]')
    await page.locator('#production-queue [data-job=metal]').waitFor()
    const trainBtn=page.locator('#actions [data-command=villager]')
    await trainBtn.click({modifiers:['Shift']})
    await page.locator('#actions [data-command=villager][data-waiting="5"]').waitFor()
    await page.waitForFunction(()=>document.querySelector('#progress').value>0)
    await trainBtn.click({button:'right'})
    await page.locator('#actions [data-command=villager][data-waiting="4"]').waitFor()
    assert.equal(commands.at(-1).type,'dequeue')
    assert.match(await trainBtn.getAttribute('title'),/ · V/)
    await page.keyboard.press('v')
    await page.locator('#actions [data-command=villager][data-waiting="5"]').waitFor()
    assert.equal(commands.at(-1).type,'train')
    assert.equal(commands.at(-1).kind,'villager')
    await page.click('#actions [data-command=cancel]')
    await page.locator('#production-queue [data-job=metal]').waitFor({state:'detached'})
    assert.equal(commands.at(-1).type,'cancel')
    assert.ok(game.players[0].food<foodBefore)

    // Part 2: Special abilities over real commands (Temple -> Prophet -> Earthquake).
    game=undefined
    commands.length=0
    await page.goto(`${origin}/?room=uispell-${profile}-${Date.now()}&profile=${profile}&lang=${lang}&stock=deathmatch&startEpoch=4&speed=2${process.env.LITE?'&lite=1&fps=2':''}`)
    await page.locator('#status').getByText(/online/).waitFor()
    await waitFor(()=>game?.entities?.length>0,errors,'initial deathmatch state')

    // Build temple with all 4 citizens so it finishes fast.
    await page.mouse.move(510,330)
    await page.mouse.down()
    await page.mouse.move(650,398,{steps:5})
    await page.mouse.up()
    await page.click('#actions [data-command=temple]')
    await page.mouse.click(283,397)
    await waitFor(()=>game.entities.some(e=>e.owner===0&&e.type==='temple'&&!e.buildLeft),errors,'completed temple',60000)
    await page.mouse.click(283,397)
    await page.locator('#actions [data-command=prophet]').waitFor()
    await page.click('#actions [data-command=prophet]')
    await waitFor(()=>game.entities.some(e=>e.owner===0&&e.type==='prophet'),errors,'trained prophet',60000)

    // Select Prophet via box/click or canvas: click near temple where prophet spawns.
    const prophet=game.entities.find(e=>e.owner===0&&e.type==='prophet')
    await page.mouse.move(140,220)
    await page.mouse.down()
    await page.mouse.move(460,520,{steps:6})
    await page.mouse.up()
    const memberProphet=page.locator('#members button.member[data-kind=prophet]')
    if(await memberProphet.count())await memberProphet.first().click()
    await page.locator('#actions [data-command=quake]').waitFor()
    const quake=page.locator('#actions [data-command=quake]')
    assert.ok(await quake.isEnabled())
    assert.match(await quake.textContent(),/70/)
    assert.match(await quake.getAttribute('title'),de?/Bauwerke an Land/:/Structures on land/)

    const powers={storm:'F',quake:'R',hurricane:'H',volcano:'L',malaria:'I',plague:'T'}
    for(const [kind,key] of Object.entries(powers)){
      const button=page.locator('#actions [data-command='+kind+']')
      assert.ok((await button.getAttribute('title')).endsWith(' · '+key),kind)
      assert.equal(await button.getAttribute('data-shortcut'),key)
      assert.equal(await button.locator('span').getAttribute('data-recovery'),null)
      if(touch)await button.tap()
      else await page.keyboard.press(key.toLowerCase())
      await page.locator('#notice').getByText(de?/Ziel anklicken/:/Choose target/).waitFor()
      assert.equal(await button.getAttribute('aria-current'),'true')
      assert.equal(await page.locator('#actions [aria-current]').count(),1)
      if(kind==='volcano')await snap('active')
      await page.keyboard.press('Escape')
      assert.equal(await button.getAttribute('aria-current'),null)
      assert.equal(await page.textContent('#notice'),'')
    }
    await page.click('#controls-open')
    await page.selectOption('#key-quake','KeyY')
    await page.selectOption('#key-plague','Space')
    await page.click('#keys-save')
    assert.match(await quake.getAttribute('title'),/ · Y$/)
    assert.equal(await quake.getAttribute('data-shortcut'),'Y')
    assert.ok(await page.locator('[data-command=plague][data-wide-key]').isVisible())

    // Walk Prophet east toward the barracks so it is in casting range and outside the Temple's ward.
    const startX=prophet.x
    await page.mouse.click(720,360,{button:'right'})
    await waitFor(()=>{
      const p=game.entities.find(e=>e.id===prophet.id)
      return p&&p.x!==startX&&!p.order
    },errors,'prophet moved east')

    // Target preview + Esc cancels cleanly without sending an order.
    await page.keyboard.press('y')
    await page.locator('#notice').getByText(de?/Ziel anklicken/:/Choose target/).waitFor()
    await page.keyboard.press('Escape')
    assert.equal(commands.filter(c=>c.type==='invoke').length,0)

    // Cast real Earthquake on our starting barracks (in casting range and outside the Temple's ward),
    // verify real invoke command + cooldown/power lock reason.
    await page.keyboard.press('y')
    await page.mouse.move(830,430)
    await page.mouse.click(830,430)
    await waitFor(()=>commands.some(c=>c.type==='invoke'&&c.kind==='quake'),errors,'invoke quake command')
    await page.locator('#actions [data-command=quake]:disabled').waitFor()
    const cards=await page.locator('#actions .invocation').evaluateAll(buttons=>buttons.map(button=>{
      const label=button.querySelector('span')
      const box=button.getBoundingClientRect(),area=button.parentElement.getBoundingClientRect()
      return {wait:label.dataset.recovery,reason:label.dataset.reason,disabled:button.disabled,
        title:button.title,shown:getComputedStyle(label,'::after').content,
        key:getComputedStyle(button,'::after').content,shortcut:button.dataset.shortcut,
        clipped:button.scrollWidth>button.clientWidth+1||box.bottom>area.bottom+1||box.top<area.top-1}
    }))
    assert.equal(cards.length,6)
    for(const card of cards){
      assert.ok(card.disabled&&!card.clipped,JSON.stringify(card))
      assert.match(card.wait,/^[1-9]\d* s$/)
      assert.ok(card.title.includes(card.wait))
      assert.ok(card.shown.includes(touch?card.reason:card.wait),JSON.stringify(card))
      assert.ok(card.key.includes(card.shortcut))
    }
    const lock=cards.find(c=>c.shortcut==='Y').reason
    assert.ok(lock&&lock.length>0,'Expected cooldown or energy lock reason on quake')
    assert.ok(cards.find(c=>c.shortcut==='Y').title.includes(lock))
    const fps=await sampleFps(page)
    await snap('prophet-ability')
    await page.keyboard.press('y')
    await page.mouse.click(830,430)
    await page.waitForTimeout(200)
    assert.equal(commands.filter(c=>c.type==='invoke').length,1)
    assert.deepEqual(errors,[])
    console.log(profile,lang,{gpu,viewport:'1280x800',fps,freeSite:sites.map(s=>[s.x,s.z]),invoked:commands.filter(c=>c.type==='invoke').length})
  }catch(error){
    await snap('error').catch(()=>{})
    console.error(profile,lang,errors,commands.slice(-8))
    throw error
  }finally{await page.close()}
}

try{
  await run('EE','de')
  await run('AoC','en')
}finally{await browser.close()}
