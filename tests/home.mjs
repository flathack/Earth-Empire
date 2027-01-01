import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:['--enable-unsafe-swiftshader']})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const errors=[]
async function open(lang){
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  page.setDefaultTimeout(16000)
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  let connections=0
  page.on('websocket',()=>connections++)
  await page.goto(origin+'/?lang='+lang)
  await page.waitForSelector('#home[open]')
  assert.equal(connections,0)
  const options=page.locator('#home nav > :nth-child(-n+3)')
  assert.deepEqual(await options.allTextContents(),lang==='en'?
    ['Single player','Multiplayer','Map editor']:['Einzelspieler','Mehrspieler','Karteneditor'])
  const fonts=await options.evaluateAll(items=>items.map(item=>getComputedStyle(item).font))
  assert.equal(new Set(fonts).size,1)
  assert.equal(await page.locator('#home nav a[href*="planet.html"],#lobby a[href*="atlas.html"]').count(),0)
  return page
}
try{
  for(const lang of ['en','de']){
    const editor=await open(lang)
    await editor.click('#open-editor')
    await editor.waitForSelector('#terrain')
    await editor.waitForSelector('#tool option',{state:'attached'})
    assert.equal(new URL(editor.url()).pathname,'/editor.html')
    assert.equal(await editor.getAttribute('html','lang'),lang)
    await editor.close()
  }
  const a=await open('de')
  await a.screenshot({path:'build/menu.jpg'})
  await a.click('#home-options')
  await a.click('#keys-cancel')
  await a.click('#home [data-mode=solo]')
  assert.equal(await a.isVisible('[name=room]'),false)
  assert.equal(await a.inputValue('[name=mapShape]'),'globe')
  await a.selectOption('[name=mapShape]','rectangle')
  await a.selectOption('[name=difficulty]','easy')
  await a.click('#solo')
  await a.waitForSelector('#ai-difficulty:not([hidden])')
  assert.match(a.url(),/solo=1/)
  console.log('Solo',await a.textContent('#ai-difficulty'))
  await a.close()
  const room='Menu-'+Date.now()
  for(const lang of ['en','de']){
    const p=await open(lang)
    await p.getByRole('button',{name:lang==='en'?'Multiplayer':'Mehrspieler',exact:true}).click()
    assert.equal(await p.inputValue('[name=mapShape]'),'globe')
    await p.selectOption('[name=mapShape]','rectangle')
    await p.fill('[name=room]',room)
    assert.equal(await p.isVisible('#solo'),false)
    await p.click('#lobby button[type=submit]')
    await p.locator('#status').filter({hasText:lang==='en'?/online/:/2\/2/}).waitFor()
    console.log(lang,await p.textContent('#status'))
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
