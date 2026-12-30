import assert from 'node:assert/strict'
import {chromium} from 'playwright'

const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage()
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
const bonus=id=>page.locator('#civ-list button[value="'+id+'"]')
const select=slot=>page.selectOption('#civ-slots',String(slot))
const toggle=ids=>page.locator('#civ-list').evaluate((list,ids)=>{
  for(const id of ids)list.querySelector('button[value="'+id+'"]').click()
},ids)
const selected=()=>page.locator('#civ-list [aria-pressed=true]').evaluateAll(rows=>rows.map(r=>Number(r.value)).sort((a,b)=>a-b))
const points=()=>page.locator('#civ-points').evaluate(el=>el.value)
const open=async()=>{
  await page.locator('#waiting[open]').waitFor()
  await page.locator('#civ-choices button').click()
  assert.deepEqual(await selected(),[])
}
const rooms=new Map()
const url=profile=>origin+'/?room='+rooms.get(profile)+'&profile='+profile+'&lobby=1&civilizations=custom&lite=1&fps=1'
try{
  // Both profiles deliberately share one origin, one browser context and the same slot numbers.
  for(const [profile,first] of [['EE',0],['AoC',1]]){
    rooms.set(profile,'draft-'+profile+'-'+Date.now())
    await page.goto(url(profile))
    await open()
    const drafts=[
      [[first,31,32],8,[2**31+2**first,1],24+2*first],
      [[first,63,64],11,[2**first,2**31,1],14+2*first],
      [first?[0,1,2,5,6,95,96,99]:[0,2,3,4,6,95,96,99],20,[first?103:93,0,2**31,9],100],
    ]
    for(const [i,[ids,version,mask,cost]] of drafts.entries()){
      await select(i+1)
      await toggle(ids)
      assert.equal(await points(),cost)
      await page.click('#civ-save')
      const stored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),`earth:civ:1:${profile}:${i+1}`)
      assert.deepEqual(stored,{profile,version,preset:0,mask})
      await toggle(ids)
      assert.ok(await page.isDisabled('#civ-save'))
    }
    await page.reload()
    await open()
    for(const [i,[ids,,,cost]] of drafts.entries()){
      await select(i+1)
      await page.click('#civ-load')
      assert.deepEqual(await selected(),ids)
      assert.equal(await points(),cost)
    }
    assert.ok(await bonus(7).isDisabled())
    await select(1)
    const valid={profile,version:20,preset:0,mask:drafts[2][2]}
    for(const invalid of ['{',{...valid,profile:first?'EE':'AoC'},{...valid,version:19},
      {...valid,mask:[2047,0,2**31,9]},{...valid,mask:[1,0,0,16]}]){
      await page.evaluate(([key,raw])=>localStorage.setItem(key,raw),
        [`earth:civ:1:${profile}:1`,typeof invalid==='string'?invalid:JSON.stringify(invalid)])
      await page.click('#civ-load')
      assert.match(await page.textContent('#civ-note'),/Kein gültiger|No valid draft/)
      assert.deepEqual(await selected(),drafts[2][0])
    }
    assert.ok(await page.isDisabled('#ready'))
    await page.click('#civ-apply')
    await page.locator('#ready:enabled').waitFor()
    console.log(profile,'three slots restored, invalid drafts rejected, 100 points accepted')
  }
  await page.goto(url('EE'))
  await page.locator('#waiting[open]').waitFor()
  await page.locator('#civ-choices button').click()
  await bonus(99).click()
  await select(3)
  await page.click('#civ-load')
  assert.deepEqual(await selected(),[0,2,3,4,6,95,96,99])
  assert.deepEqual(errors,[])
}finally{await browser.close()}
