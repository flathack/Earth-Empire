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
  return page
}
try{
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
