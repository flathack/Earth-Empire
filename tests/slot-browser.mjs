import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--enable-unsafe-swiftshader']})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const dir='build/slots'
const errors=[]
async function open(url){
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  page.setDefaultTimeout(45000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto(url+(process.env.LITE?'&lite=1&fps=0.1':''))
  await page.waitForSelector('#waiting[open]')
  return page
}
async function match(profile){
  const room='slots-'+profile+'-'+Date.now()
  const host=await open(origin+'/?room='+room+'&lobby=1&observe=1&count=4&worldLimit=400&profile='+profile)
  assert.ok(await host.isChecked('#observe'))
  assert.ok(await host.isDisabled('#team'))
  const invite=await host.inputValue('#invite')
  assert.ok(!new URL(invite).searchParams.has('observe'))
  const guest=await open(invite)
  const slot=(seat,value)=>host.waitForFunction(([s,v])=>document.querySelector('[data-slot="'+s+'"]')?.value===v,[seat,value])
  await slot(1,'human')
  await host.selectOption('[data-slot="1"]','open')
  await host.click('#slot-no')
  await slot(1,'human')
  await host.selectOption('[data-slot="1"]','open')
  await host.click('#slot-yes')
  await guest.locator('#status').getByText('offline').waitFor()
  await slot(1,'open')
  await guest.reload()
  await slot(1,'human')
  await host.selectOption('[data-slot="2"]','computer')
  await slot(2,'computer')
  await host.selectOption('[data-team="2"]','0')
  await host.waitForFunction(()=>document.querySelector('[data-team="2"]').value==='0')
  await host.selectOption('[data-slot="3"]','closed')
  await slot(3,'closed')
  await host.reload()
  await slot(3,'closed')
  assert.ok(await host.isChecked('#observe'))
  assert.equal(await host.inputValue('[data-team="2"]'),'0')
  await guest.click('#ready')
  await host.click('#ready')
  await host.waitForSelector('#start-match:enabled')
  await host.screenshot({path:dir+'/'+profile+'-slots.png'})
  await host.click('#start-match')
  await host.locator('#age').getByText('Beobachter').waitFor()
  await guest.locator('#population').getByText('6/200').waitFor()
  assert.equal(await host.textContent('#stock'),'')
  assert.ok(await host.isHidden('#resign'))
  await host.click('#chat-toggle')
  await host.fill('#chat-input','Nur für Zuschauer')
  await host.press('#chat-input','Enter')
  await host.locator('#messages').getByText(/Nur für Zuschauer/).waitFor()
  await host.screenshot({path:dir+'/'+profile+'-observer.png'})
  await guest.click('#chat-toggle')
  await guest.selectOption('#chat-channel','all')
  await guest.fill('#chat-input','Alle aktiven Spieler')
  await guest.press('#chat-input','Enter')
  await guest.locator('#messages').getByText(/Alle aktiven Spieler/).waitFor()
  assert.equal(await guest.locator('#messages p').count(),1)
  await guest.click('#room')
  await guest.click('#resign')
  await guest.click('#resign-yes')
  await host.locator('#notice').getByText('Gewinner · Team 1').waitFor()
  await guest.locator('#notice').getByText('Niederlage · Team 1').waitFor()
  assert.equal(await host.locator('#messages p').count(),1)
  assert.deepEqual(errors,[])
  await guest.close()
  await host.close()
  console.log(room,'host observer, released seat, computer, closed seat, chat and result passed')
}
try{
  await mkdir(dir,{recursive:true})
  for(const profile of ['EE','AoC'])await match(profile)
}finally{await browser.close()}
