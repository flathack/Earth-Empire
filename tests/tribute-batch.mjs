import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const url=origin+'/?room=batch-'+Date.now()+'&count=3&profile=EE&lite=1&fps=0.1'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--enable-unsafe-swiftshader','--disable-gpu-compositing']})
const sent=[],errors=[]
async function join(lang){
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(45000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('websocket',socket=>socket.on('framesent',({payload})=>{
    const {cmd}=JSON.parse(payload)
    if(cmd?.type==='tribute')sent.push(cmd.gifts)
  }))
  await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
  await page.goto(url)
  await page.locator('#status').getByText(/online/).waitFor()
  return page
}

try{
  const a=await join('de'),b=await join('en'),c=await join('en')
  await a.click('#tribute-open')
  const button=(to,key)=>a.locator(`[data-to="${to}"][data-resource="${key}"]`)
  await button(2,'iron').click()
  await button(1,'stone').click()
  await a.click('#tribute-clear')
  assert.ok(await a.isDisabled('#tribute-send'))
  const gifts=[{to:1,food:100,wood:100},{to:2,stone:100,gold:100,iron:100}]
  for(const {to,...amounts} of gifts)for(const key of Object.keys(amounts))await button(to,key).click()
  assert.deepEqual(await a.locator('#tribute-totals td').allTextContents(),Array(5).fill('140'))
  await a.click('#tribute-send')
  for(const [page,label,stock] of [
    [a,'Spieler 1 sendet Tribut an Spieler 2, Spieler 3.',[1060,410,60,360,510]],
    [b,'Player 1 sent tribute to Player 2, Player 3.',[1300,650,200,500,650]],
    [c,'Player 1 sent tribute to Player 2, Player 3.',[1200,550,300,600,750]],
  ]){
    await page.locator('#messages').getByText(label,{exact:true}).waitFor({state:'attached'})
    await page.click('#tribute-open')
    await page.waitForFunction(expected=>Array.from(document.querySelectorAll('#tribute-stock td'),cell=>Number(cell.textContent)).join()===expected.join(),stock)
    assert.deepEqual((await page.locator('#tribute-stock td').allTextContents()).map(Number),stock)
    assert.equal(await page.locator('#messages .tribute-event').count(),1)
  }
  assert.deepEqual(sent,[gifts])
  assert.deepEqual(errors,[])
  console.log('EE: three clients, five resources, one command and two recipients OK')
}finally{await browser.close()}
