// Build a globe scenario in the map editor, reopen it and play it against the AI.
import {launch} from '../tools/bench/launch.js'
import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'

const browser=await launch(process.env.GPU?'hardware':'software')
const base=process.env.EARTH_URL||'http://127.0.0.1:8080',out='build/globe-editor'
await mkdir(out,{recursive:true})
try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}})
  const errors=[],el=q=>page.locator(q)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('dialog',d=>d.accept())
  const rows=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('earth:globe-scenario:1'))?.rows)
  await page.goto(base+'/editor.html?lang=de')
  await page.waitForSelector('[name=title]')
  await page.selectOption('#shape','globe')
  assert.ok(await el('#terrain').isHidden())
  await page.fill('[name=globe-title]','Insel am Rand der Karte')
  // Seed 12 has dry land at the north pole and on both sides of the date line.
  await page.fill('[name=globe-seed]','12')
  await page.press('[name=globe-seed]','Tab')
  await page.waitForTimeout(300)
  await page.screenshot({path:out+'/planet.jpg'})
  const set=async(i,lon,lat)=>{
    const card=el('#globe-fields article').nth(i)
    await card.locator('[name=globe-lat]').fill(String(lat))
    await card.locator('[name=globe-lat]').press('Tab')
    const again=el('#globe-fields article').nth(i)
    await again.locator('[name=globe-lon]').fill(String(lon))
    await again.locator('[name=globe-lon]').press('Tab')
  }
  await set(0,180,0)
  await set(1,0,90)
  // Click on the picture at the date line, 60 m to either side of the seam.
  await page.click('#globe-own')
  await page.waitForTimeout(300)
  const box=await el('#planet').boundingBox()
  const at=async(x,y)=>{
    const metres=Number(await el('#planet').getAttribute('data-metres'))
    return {position:{x:box.width*(.5+x/metres),y:box.height*(.5-y/metres)}}
  }
  await page.selectOption('#globe-tool','house')
  await el('#planet').click(await at(60,0))
  await page.selectOption('#globe-tool','gold')
  await el('#planet').click(await at(-60,0))
  assert.equal(await el('#globe-fields article').count(),4)
  // Overlap is refused and explained.
  await el('#planet').click(await at(-60,0))
  await el('#status.bad').waitFor()
  assert.equal(await el('#globe-fields article').count(),4)
  await page.screenshot({path:out+'/seam.jpg'})
  // At the pole, place the rival's barracks.
  await page.click('#globe-rival')
  await page.waitForTimeout(300)
  await page.selectOption('#globe-tool','barracks')
  await page.selectOption('#globe-side','1')
  await el('#planet').click(await at(0,55))
  assert.equal(await el('#globe-fields article').count(),5)
  await page.screenshot({path:out+'/pole.jpg'})
  await page.click('#save')
  assert.equal(await page.innerText('#status'),'Im Browser gespeichert.')
  const saved=await rows()
  assert.deepEqual(saved.slice(0,2),[[0,180000000,0],[1,0,90000000]])
  const metre=180e6/Math.PI/2048
  assert.ok(saved[2][1]<0&&Math.abs(180e6+saved[2][1]-60*metre)<2*metre,'House east of the date line')
  assert.ok(saved[3][1]>0&&Math.abs(180e6-saved[3][1]-60*metre)<2*metre,'Gold west of the date line')
  assert.equal(saved[4][0],10)
  assert.ok(Math.abs(90e6-saved[4][2]-55*metre)<2*metre,'Barracks beside the pole')

  await page.reload()
  await page.waitForSelector('[name=globe-title]')
  assert.equal(await page.inputValue('[name=globe-title]'),'Insel am Rand der Karte')
  assert.equal(await el('#globe-fields article').count(),5)
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('#export')])
  const file=await readFile(await download.path())
  assert.deepEqual(JSON.parse(file).rows,saved)
  // Importing opens the matching mode. A broken file leaves the draft alone.
  await page.selectOption('#shape','rectangle')
  assert.ok(await el('#planet').isHidden())
  assert.ok(await el('[name=title]').isVisible())
  await page.setInputFiles('#file',{name:'x.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...JSON.parse(file),rows:[[0,0,0]]}))})
  await el('#status.bad').waitFor()
  assert.ok(await el('#planet').isHidden())
  await page.setInputFiles('#file',{name:'p.json',mimeType:'application/json',buffer:file})
  await el('#status').getByText('Import geprüft').waitFor()
  assert.ok(await el('#planet').isVisible())
  await page.click('#language')
  assert.equal(await page.innerText('#globe-whole'),'Whole planet')

  // Record the authoritative frames of the match.
  await page.addInitScript(()=>{
    const Native=WebSocket
    window.WebSocket=class extends Native{
      constructor(...args){
        super(...args)
        this.addEventListener('message',({data})=>{
          try{const msg=JSON.parse(data);if(msg.entities)window.frameData=msg;if(msg.bodies)window.matchConfig=msg}catch{}
        })
      }
    }
  })
  await page.click('#play')
  await page.waitForSelector('#contacts .selected')
  await page.waitForFunction(()=>window.frameData?.entities.some(e=>e.kind==='House'))
  const state=await page.evaluate(()=>({
    solo:matchConfig.solo,seed:matchConfig.seed,
    town:frameData.entities.find(e=>e.kind==='TownCentre'&&e.owner===0).up,
    house:frameData.entities.find(e=>e.kind==='House'&&e.owner===0).up
  }))
  assert.ok(state.solo)
  assert.equal(state.seed,12)
  const house=saved[2].map(n=>n*Math.PI/180e6),c=Math.cos(house[2])
  const want=[c*Math.sin(house[1]),Math.sin(house[2]),c*Math.cos(house[1])]
  want.forEach((v,i)=>assert.ok(Math.abs(v-state.house[i])*2048<.01,'House position'))
  assert.ok(state.town[2]<-.999,'Town at the chosen starting position')
  await page.waitForTimeout(800)
  await page.screenshot({path:out+'/match.jpg'})
  assert.match(await page.getAttribute('#exitMatch','href'),/editor\.html\?shape=globe/)
  assert.deepEqual(errors,[])
  console.log('Globe scenario: date line, pole, save, reload, export, import and match against the AI passed')
}finally{await browser.close()}
