import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const root=process.env.EARTH_URL||'http://127.0.0.1:8080',dir='build/menus'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
async function run(lang){
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.setDefaultTimeout(45000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('response',r=>{if(!r.ok()&&r.status()!==304&&/menus.css|compass.svg/.test(r.url()))errors.push([r.status(),r.url()])})
  const current=()=>page.inputValue('#menu-scale')
  const room=root+'/?lite=1&room=menu-'+lang+'-'+Date.now()+'&lang='+lang
  async function check(kind){
    for(const [width,height,size] of [[1280,720,100],[1920,1080,115],[2560,1440,125],[960,620,125],[390,844,125],[640,480,85]]){
      await page.setViewportSize({width,height})
      await page.selectOption('#menu-scale',String(size))
      const report=await page.evaluate(lobby=>{
        const area=document.querySelector(lobby?'#lobby':'body')
        const clipped=[area,...area.querySelectorAll('button,label,a,nav,article,.row,.lobby-title,fieldset')]
          .filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2)
          .map(e=>[e.id||e.tagName,e.scrollWidth-e.clientWidth])
        const join=document.querySelector('#lobby button[type=submit]')
        return {clipped,label:document.querySelector('.menu-size span').textContent,
          font:parseFloat(getComputedStyle(document.querySelector('#menu-scale')).fontSize),
          joinBottom:join?.getBoundingClientRect().bottom}
      },kind==='lobby')
      console.log(lang,kind,width,size,report)
      assert.deepEqual(report.clipped,[])
      assert.equal(report.label,lang==='en'?'Interface':'Oberfläche')
      assert.ok(Math.abs(report.font - size*.14)<.01)
      if(kind==='lobby'&&width>=1280)assert.ok(report.joinBottom<=height)
      await page.screenshot({path:dir+'/'+lang+'-'+kind+'-'+width+'.jpg',quality:92})
    }
  }
  try{
    await page.goto(room)
    await page.click('#controls-open')
    await page.selectOption('#key-up','ArrowUp')
    await page.selectOption('#hud-scale','115')
    await page.click('#keys-save')
    await page.click('#room')
    assert.equal(await current(),'115')
    await page.fill('#lobby [name=room]',lang==='en'?'Riverwatch':'Flusswacht')
    await page.selectOption('#lobby [name=mapType]','generated')
    await check('lobby')
    assert.equal(await page.inputValue('#lobby [name=mapType]'),'generated')
    await page.click('#stories a:first-child')
    await page.waitForSelector('#chapters button')
    assert.equal(await current(),'85')
    await check('campaigns')
    await page.selectOption('#menu-scale','125')
    await page.click('header a:last-child')
    await page.waitForSelector('[name=title]')
    assert.equal(await current(),'125')
    const title=lang==='en'?'Crossing the river':'Der Flussübergang'
    await page.fill('[name=title]',title)
    await check('editor')
    assert.equal(await page.inputValue('[name=title]'),title)
    await page.goto(room)
    await page.click('#controls-open')
    assert.equal(await page.inputValue('#hud-scale'),'85')
    assert.equal(await page.inputValue('#key-up'),'ArrowUp')
    assert.deepEqual(errors,[])
  }finally{await page.close()}
}
try{for(const lang of ['de','en'])await run(lang)}finally{await browser.close()}
