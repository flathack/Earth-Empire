import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu']})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(pathToFileURL('docs/modelle/index.html').href)
  const count=await page.locator('main img').count()
  assert.ok(count>0)
  await page.evaluate(async()=>{
    for(const pic of document.querySelectorAll('main img')){
      const img=new Image()
      img.src=pic.src
      await img.decode()
      if(img.naturalWidth!==1024||img.naturalHeight!==1024)throw Error(img.src)
    }
  })
  for(const width of [1440,375]){
    await page.setViewportSize({width,height:800})
    await page.click('#reset')
    assert.equal(await page.locator('main button').count(),count)
    for(const [mode,group,base,total,note,first=0] of [
      ['live','Schiffe','hunter-',3,/Wasserlinie/],
      ['live','Schiffe','boat-refit-3-s',2,/Sitzbreite 46 cm.*Lenkrad 34 cm.*1,17 m/,2],
      ['extras','Wracks','wreck-hunter-',3,/Wasserlinie/],
      ['live','Flugzeuge','fighter-',6,/Schwerpunkt/],
      ['live','Gebäude','navalYard-s',2,/Rolltor.*1,12 × 2,16 m.*2,20 m Kopffreiheit.*Rampe/,2],
      ['live','Weltwunder','pharos-s',4,/Bauradius 4 m.*1,05 × 2,16 m.*2,18 m Kopffreiheit.*0,73 m.*Geländer 1,10 m/],
      ['live','Weltwunder','alexandria-s',4,/Bauradius 4 m.*2,30 m Kopffreiheit.*Wasserbecken 1,16 m.*1,04 × 2,16 m/],
      ['live','Weltwunder','zeus-s',4,/Bauradius 4 m.*Doppeltüren.*1,20 × 2,16 m.*Säulensockeln 1,23 m/],
    ]){
      await page.selectOption('#mode',mode)
      await page.selectOption('#group',group)
      await page.fill('input',base)
      assert.equal(await page.locator('main button').count(),total)
      for(let level=0;level<total;level++){
        const id=base+(level+first)
        await page.locator('main button').filter({hasText:id}).click()
        assert.equal(await page.getAttribute('#download','download'),id+'.webp')
        const description=await page.inputValue('textarea')
        assert.match(description,note)
        if(base==='navalYard-s')assert.match(description,level===0?/Handhebel 1,21 m/:/Drucktaster 1,05 und 1,21 m/)
        assert.ok(await page.evaluate(()=>document.querySelector('dialog').clientWidth>=document.querySelector('dialog').scrollWidth))
        await page.keyboard.press('Escape')
      }
      await page.click('#reset')
    }
    for(const [mode,group,base,styles,versions] of [
      ...['settlement','town','capital'].map(type=>['live','Gebäude',type+'-s',[0,1,2,3],[
        ['',/Sockel frei platzierbar/],
        ['-continental',type==='settlement'?/Bauradius 6 m.*1,80 × 2,20 m.*Ein Geschoss/:/Bauradius 6 m.*1,80 × 2,20 m.*Zwei Geschosse/]
      ]]),
      ['live','Gebäude','farm-s',[0,1,2,3],[
        ['',/Bauradius 1,65 m.*Ernteplatz.*0,64 m/],
        ['-continental',/Bauradius 4 m.*1,20 m.*Ernteplatz.*0,80 m/]
      ]],
      ['extras','Ruinen','ruin-farm-continental',[''],[['',/Abgebranntes Feld.*4 m/]]],
      ['live','Gebäude','granary-s',[0,1,2,3],[
        ['',/Bauradius 1,65 m.*0,96 × 2,12 m/],
        ['-continental',/Bauradius 6 m.*1,80 × 2,20 m.*2,40 m Mittelgang/]
      ]],
      ['extras','Ruinen','ruin-granary-continental',[''],[['',/Bauradius 6 m.*8 × 5 m/]]],
      ['live','Weltwunder','colosseum-s',[0,1,2,3],[
        ['',/Bauradius 4 m.*2,76 m Geschosshöhe.*0,94 × 2,12 m.*45 cm/],
        ['-continental',/Bauradius 12 m.*je 32 Bögen.*2,92 m Geschosshöhe.*Sechs Sitzreihen mit vier Treppen/]
      ]],
      ['extras','Ruinen','ruin-colosseum-continental',[''],[['',/Ruine der Kontinentalarena.*Bauradius 12 m/]]],
      ['extras','Ruinen','ruin-barracks-continental',[''],[['',/Ruine der Kontinentalkaserne.*Bauradius von 6 m/]]],
      ['extras','Ruinen','ruin-house-continental',[''],[['',/Ruine des Kontinentalhauses.*Bauradius von 4 m/]]],
      ['live','Gebäude','airfield-s',[2,3],[
        ['',/20 × 1,6 m.*−10 bis \+10 m.*Z = 1,06 m/],
        ['-continental',/100 × 8 m.*−50 bis \+50 m.*Z = 4,26 m/],
        ['-legacy',/alte Spielstände.*ohne separate Pistenkollision/]
      ]]
    ]){
      await page.selectOption('#mode',mode)
      await page.selectOption('#group',group)
      await page.fill('input',base)
      assert.equal(await page.locator('main button').count(),styles.length*versions.length)
      for(const style of styles)for(const [suffix,brief] of versions){
        const id=base+style+suffix
        await page.locator('main button').filter({has:page.getByText(id,{exact:true})}).click()
        assert.equal(await page.getAttribute('#download','download'),id+'.webp')
        const prompt=await page.inputValue('textarea')
        if(base==='airfield-s')assert.match(prompt,/Hangarausfahrt/)
        assert.match(prompt,brief)
        assert.ok(await page.evaluate(()=>document.querySelector('dialog').clientWidth>=document.querySelector('dialog').scrollWidth))
        await page.keyboard.press('Escape')
      }
      await page.click('#reset')
    }
    await page.selectOption('#mode','needs')
    await page.selectOption('#group','Flugzeuge')
    await page.fill('input','jet-pioneer')
    assert.equal(await page.locator('main button').count(),1)
    await page.click('main button')
    assert.equal(await page.getAttribute('#download','download'),'jet-pioneer.webp')
    assert.ok((await page.inputValue('textarea')).length>120)
    assert.ok(await page.evaluate(()=>[document.documentElement,document.querySelector('dialog')].every(e=>e.clientWidth>=e.scrollWidth)))
    await page.keyboard.press('Escape')
    await page.click('#reset')
    await page.locator('main img').first().evaluate(i=>i.decode())
    await page.screenshot({path:'build/gallery-'+width+'.png'})
  }
  assert.deepEqual(errors,[])
  console.log(count,'images decoded, desktop and mobile filters passed')
}finally{await browser.close()}
