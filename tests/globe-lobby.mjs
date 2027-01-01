import {launch} from '../tools/bench/launch.js'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL||'http://127.0.0.1:8080'
const errors=[]
async function open(width,height){
  const page=await browser.newPage({viewport:{width,height}})
  page.setDefaultTimeout(process.env.GPU?16000:60000)
  page.on('pageerror',err=>errors.push(err.message))
  return page
}
try{
  await mkdir('build/globe-lobby',{recursive:true})
  const host=await open(1440,900),guest=await open(390,844)
  await host.addInitScript(()=>{
    if(location.hash!=='#host')return
    window.preJoinDraws=0
    const draw=WebGL2RenderingContext.prototype.drawElements
    WebGL2RenderingContext.prototype.drawElements=function(...args){
      if(!location.hash.startsWith('#match='))window.preJoinDraws++
      return draw.apply(this,args)
    }
  })
  const sockets=[]
  host.on('websocket',ws=>sockets.push(new URL(ws.url()).pathname))
  for(const [page,lang] of [[host,'de'],[guest,'en']]){
    await page.goto(base+'/?lang='+lang)
    await page.click('#home [data-mode=multi]')
    await page.selectOption('[name=mapType]','generated')
    await page.fill('[name=room]','bad name')
    await page.fill('[name=seed]','0')
    await page.selectOption('[name=mapShape]','globe')
    await page.waitForSelector('#planet-settings canvas')
    assert.equal(await page.inputValue('#planet-seed'),'0')
    assert.equal(await page.isVisible('[name=room]'),false)
    assert.equal(await page.isVisible('[name=profile]'),false)
    assert.equal(await page.locator('#planet-age option').count(),15)
    await page.fill('#planet-seed','4294967296')
    await page.click('#lobby button[type=submit]')
    assert.ok(await page.isVisible('#planet-settings'))
    await page.fill('#planet-seed','4294967295')
    await page.selectOption('#planet-age','14')
    const picture=()=>document.querySelector('#planet-settings canvas').toDataURL()
    await page.waitForTimeout(400)
    const previous=await page.evaluate(picture)
    await page.fill('#planet-seed','42')
    await page.waitForFunction(old=>document.querySelector('#planet-settings canvas').toDataURL()!==old,previous)
    await page.selectOption('[name=mapShape]','rectangle')
    assert.equal(await page.inputValue('[name=room]'),'bad name')
    assert.equal(await page.inputValue('[name=seed]'),'0')
    await page.selectOption('[name=mapShape]','globe')
    assert.equal(await page.inputValue('#planet-age'),'14')
    assert.equal(await page.inputValue('#planet-seed'),'42')
    assert.ok(await page.locator('#lobby').evaluate(el=>el.scrollWidth<=el.clientWidth))
    await page.screenshot({path:'build/globe-lobby/'+lang+'.jpg'})
  }
  await guest.click('#cancel')
  await guest.click('#home [data-mode=solo]')
  assert.equal(await guest.isVisible('#planet-settings'),false)
  assert.equal(await guest.isEnabled('[name=profile]'),true)
  assert.equal(await guest.isDisabled('[name=mapShape] option[value=globe]'),true)
  await guest.click('#cancel')
  assert.deepEqual(sockets,[])
  await host.click('#lobby button[type=submit]')
  await host.waitForSelector('#invite[href]')
  assert.equal(await host.evaluate(()=>window.preJoinDraws),0)
  await host.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await host.click('#copy-invite')
  assert.equal(await host.inputValue('#manual-invite'),await host.getAttribute('#invite','href'))
  const invite=new URL(await host.getAttribute('#invite','href'))
  assert.match(invite.hash,/^#join=[A-Za-z0-9_-]{32}$/)
  assert.equal(invite.searchParams.get('seed'),'42')
  assert.equal(invite.searchParams.get('startEpoch'),'14')
  invite.searchParams.set('lang','en')
  invite.searchParams.set('startEpoch','1')
  invite.searchParams.set('seed','5')
  await guest.goto(invite.href)
  for(const [page,lang] of [[host,'de'],[guest,'en']]){
    await page.waitForSelector('#controls')
    assert.match(await page.innerText('#intro'),lang==='de'?/Nanozeitalter/:/Nano Age/)
    assert.equal(await page.inputValue('#seed'),'42')
    assert.equal(await page.inputValue('#manual-invite'),'')
    assert.equal(await page.isVisible('#copy-invite'),false)
    assert.equal(new URL(page.url()).searchParams.get('startEpoch'),'14')
    assert.equal(new URL(page.url()).searchParams.get('seed'),'42')
    assert.match(new URL(page.url()).hash,/^#match=/)
    await page.selectOption('#orbit','1')
    await page.waitForFunction(()=>new URL(location.href).searchParams.get('body')==='1')
    assert.equal(new URL(page.url()).searchParams.get('startEpoch'),'14')
    await page.reload()
    await page.waitForSelector('#controls')
    assert.match(await page.innerText('#intro'),lang==='de'?/Nanozeitalter/:/Nano Age/)
  }
  assert.deepEqual(sockets,['/planet-match','/planet-match'])
  guest.once('dialog',d=>d.accept())
  await guest.click('#resign')
  await host.getByText('Sieg',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Globe lobby DE/EN, mobile, mode switching, preview, invitation, resume and victory passed')
}finally{await browser.close()}
