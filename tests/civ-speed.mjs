import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir='build/civilizations'
await mkdir(dir,{recursive:true})
const origin=process.env.EARTH_URL||'http://127.0.0.1:8080'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:process.env.GPU?
  ['--enable-features=Vulkan','--use-angle=vulkan','--disable-vulkan-surface','--disable-gpu-compositing']:
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  for(const [profile,lang,label] of [['EE','de','Bewegungstempo'],['AoC','en','Movement speed']]){
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    const errors=[]
    let choice,submitted,town
    page.on('websocket',socket=>socket.on('framesent',({payload})=>{
      if(typeof payload!=='string')return
      const packet=JSON.parse(payload)
      if(packet.type==='join'&&packet.soloChoices)submitted=packet.soloChoices
    }))
    page.on('pageerror',err=>errors.push(err.message))
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const packet=JSON.parse(payload)
      if(packet.type==='error')errors.push(packet.message)
      if(packet.type==='state'){
        choice=packet.game.players[0]?.civilization
        town=packet.game.entities.find(e=>e.type==='town'&&e.owner===0)
      }
    }))
    await page.addInitScript(lang=>localStorage.setItem('language',lang),lang)
    await page.goto(origin+'/?room=CivSpeed'+Date.now())
    // The room button exists before the client module installs its click handler.
    await page.locator('#status').getByText(/online/).waitFor()
    await page.click('#room')
    await page.selectOption('#lobby [name=profile]',profile)
    await page.selectOption('#solo-civ-mode','custom')
    const edit=i=>page.click('#solo-civ-choices [data-seat="'+i+'"]')
    const bonus=id=>page.locator('#civ-list button[value="'+id+'"]')
    const speed=bonus(11),citizenRange=bonus(87)
    const expected={version:2,profile,preset:0,mask:(1<<11)|(1<<9)}
    const slot=i=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),'earth:civ:1:'+profile+':'+i)
    await edit(0)
    assert.equal(await page.locator('#civ-list button').count(),100)
    assert.equal(await citizenRange.locator('xpath=../h3').textContent(),lang==='de'?'Bürger und Fischerboote':'Citizens and fishing boats')
    assert.equal(await citizenRange.locator('span').textContent(),'+35 %')
    assert.equal(await citizenRange.locator('small').textContent(),'+2')
    const citizenRangeLabel=await citizenRange.evaluate(b=>b.firstChild.textContent)
    assert.equal(await speed.locator('xpath=../h3').textContent(),lang==='de'?'Bürger und Fischerboote':'Citizens and fishing boats')
    assert.ok((await speed.textContent()).includes(label))
    assert.equal(await speed.locator('span').textContent(),'+20 %')
    assert.equal(await speed.locator('small').textContent(),'+4')
    await bonus(9).click()
    assert.equal(await citizenRange.locator('small').textContent(),'+4')
    assert.equal(await speed.locator('small').textContent(),'+6')
    await speed.click()
    assert.equal(await speed.locator('small').textContent(),'−6')
    assert.match(await page.textContent('#civ-summary'),/^9 \/ 100/)
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),expected)
    await speed.click()
    assert.match(await page.textContent('#civ-summary'),/^3 \/ 100/)
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),{...expected,version:1,mask:1<<9})
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-load')
    assert.equal(await speed.getAttribute('aria-pressed'),'true')
    await page.screenshot({path:dir+'/speed-'+lang+'.jpg',quality:92})
    await page.click('#civ-apply')
    await edit(1)
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-load')
    assert.equal(await speed.getAttribute('aria-pressed'),'false')
    assert.equal(await bonus(9).getAttribute('aria-pressed'),'true')
    await bonus(9).click()
    const time=bonus(12),cost=bonus(13),march=bonus(14),attack=bonus(15),range=bonus(16)
    const health=bonus(17),armor=bonus(18)
    for(const [row,de,en,effect,price] of [
      [time,'Schützen-Ausbildungszeit','Archer training time','−30 %','+3'],
      [cost,'Schützen-Ausbildungskosten','Archer training costs','−20 %','+8'],
      [march,'Schützentempo','Archer movement speed','+20 %','+4'],
      [attack,'Schützenangriff','Archer attack','+20 %','+4'],
      [range,'Schützenreichweite','Archer range','+20 %','+5'],
      [health,'Schützen-Lebenspunkte','Archer hit points','+25 %','+4'],
      [armor,'Schützenrüstung','Archer armor','+20 %','+2']
    ]){
      assert.equal(await row.locator('xpath=../h3').textContent(),lang==='de'?'Fußschützen':'Foot archers')
      assert.ok((await row.textContent()).includes(lang==='de'?de:en))
      assert.equal(await row.locator('span').textContent(),effect)
      assert.equal(await row.locator('small').textContent(),price)
    }
    await time.click()
    assert.equal(await cost.locator('small').textContent(),'+12')
    await cost.click()
    assert.equal(await time.locator('small').textContent(),'−7')
    assert.match(await page.textContent('#civ-summary'),/^15 \/ 100/)
    const archers={version:3,profile,preset:0,mask:(1<<12)|(1<<13)}
    await page.selectOption('#civ-slots','3')
    await page.click('#civ-save')
    assert.deepEqual(await slot(3),archers)
    await time.click()
    await page.click('#civ-load')
    assert.equal(await time.getAttribute('aria-pressed'),'true')
    assert.equal(await cost.getAttribute('aria-pressed'),'true')
    assert.equal(await march.locator('small').textContent(),'+12')
    await march.click()
    const mobileArchers={...archers,version:4,mask:archers.mask|(1<<14)}
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),mobileArchers)
    await march.click()
    await page.selectOption('#civ-slots','3')
    await page.click('#civ-save')
    assert.deepEqual(await slot(3),archers)
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-load')
    assert.equal(await march.getAttribute('aria-pressed'),'true')
    assert.equal(await march.locator('small').textContent(),'−12')
    assert.match(await page.textContent('#civ-summary'),/^27 \/ 100/)
    assert.equal(await attack.locator('small').textContent(),'+16')
    await attack.click()
    assert.equal(await range.locator('small').textContent(),'+21')
    await range.click()
    const eliteArchers={...mobileArchers,version:5,mask:mobileArchers.mask|(1<<15)|(1<<16)}
    await page.selectOption('#civ-slots','3')
    await page.click('#civ-save')
    assert.deepEqual(await slot(3),eliteArchers)
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-load')
    assert.equal(await attack.getAttribute('aria-pressed'),'false')
    assert.equal(await range.getAttribute('aria-pressed'),'false')
    await page.selectOption('#civ-slots','3')
    await page.click('#civ-load')
    assert.equal(await attack.getAttribute('aria-pressed'),'true')
    assert.equal(await range.getAttribute('aria-pressed'),'true')
    assert.match(await page.textContent('#civ-summary'),/^64 \/ 100/)
    assert.equal(await health.locator('small').textContent(),'+24')
    await health.click()
    assert.match(await page.textContent('#civ-summary'),/^88 \/ 100/)
    assert.equal(await armor.locator('small').textContent(),'+26')
    assert.ok(await armor.isDisabled())
    await march.click()
    assert.ok(await armor.isEnabled())
    await armor.click()
    assert.ok(await march.isDisabled())
    const armoredArchers={...eliteArchers,version:6,mask:(eliteArchers.mask&~(1<<14))|(1<<17)|(1<<18)}
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),armoredArchers)
    await page.selectOption('#civ-slots','3')
    await page.click('#civ-load')
    assert.equal(await health.getAttribute('aria-pressed'),'false')
    assert.equal(await armor.getAttribute('aria-pressed'),'false')
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-load')
    assert.equal(await health.getAttribute('aria-pressed'),'true')
    assert.equal(await armor.getAttribute('aria-pressed'),'true')
    assert.ok(await march.isDisabled())
    assert.match(await page.textContent('#civ-summary'),/^86 \/ 100/)
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await armor.scrollIntoViewIfNeeded()
      for(const control of ['#civ-summary','#civ-apply','#civ-close']){
        const box=await page.locator(control).boundingBox()
        assert.ok(box&&box.y>=0&&box.y+box.height<=page.viewportSize().height,control)
      }
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/archers-'+lang+'-'+width+'.jpg',quality:92})
    }
    const mountedTime=bonus(19),mountedArmor=bonus(25)
    for(const [index,price] of [3,8,4,4,5,4,2].entries()){
      const row=bonus(19+index)
      assert.equal(await row.locator('xpath=../h3').textContent(),lang==='de'?'Berittene Fernkämpfer':'Ranged cavalry')
      assert.equal(await row.locator('span').textContent(),await bonus(12+index).locator('span').textContent())
      assert.equal(await row.locator('small').textContent(),'+'+price)
    }
    await mountedTime.click()
    assert.equal(await mountedArmor.locator('small').textContent(),'+6')
    assert.equal(await armor.locator('small').textContent(),'−22')
    await mountedArmor.click()
    assert.ok(await bonus(20).isDisabled())
    assert.match(await page.textContent('#civ-summary'),/^95 \/ 100/)
    const mixed={...armoredArchers,version:7,mask:armoredArchers.mask|(1<<19)|(1<<25)}
    await page.selectOption('#civ-slots','3')
    await page.click('#civ-save')
    assert.deepEqual(await slot(3),mixed)
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-load')
    assert.equal(await mountedTime.getAttribute('aria-pressed'),'false')
    assert.equal(await mountedArmor.getAttribute('aria-pressed'),'false')
    await page.selectOption('#civ-slots','3')
    await page.click('#civ-load')
    assert.equal(await mountedTime.getAttribute('aria-pressed'),'true')
    assert.equal(await mountedArmor.getAttribute('aria-pressed'),'true')
    assert.equal(await armor.getAttribute('aria-pressed'),'true')
    assert.match(await page.textContent('#civ-summary'),/^95 \/ 100/)
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await mountedArmor.scrollIntoViewIfNeeded()
      await page.screenshot({path:dir+'/mounted-'+lang+'-'+width+'.jpg',quality:92})
    }
    await page.click('#civ-apply')
    await edit(0)
    assert.equal(await speed.getAttribute('aria-pressed'),'true')
    const infantryHealth=bonus(31),infantryArmor=bonus(32)
    const healthLabel=lang==='de'?'Infanterie-Lebenspunkte':'Infantry hit points'
    const armorLabel=lang==='de'?'Infanterierüstung':'Infantry armor'
    for(const [index,price] of [4,9,5,5,6,5,3].entries()){
      const row=bonus(26+index)
      assert.equal(await row.locator('xpath=../h3').textContent(),lang==='de'?'Fernkampfinfanterie':'Ranged infantry')
      assert.equal(await row.locator('span').textContent(),await bonus(12+index).locator('span').textContent())
      assert.equal(await row.locator('small').textContent(),'+'+price)
    }
    await infantryArmor.click()
    assert.equal(await bonus(0).getAttribute('aria-pressed'),'false')
    assert.equal(await infantryHealth.locator('small').textContent(),'+10')
    await infantryHealth.click()
    assert.equal(await infantryArmor.locator('small').textContent(),'−8')
    assert.match(await page.textContent('#civ-summary'),/^22 \/ 100/)
    const ranged={...expected,version:8,mask:[2**31+expected.mask,1]}
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),ranged)
    await infantryArmor.click()
    await infantryHealth.click()
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),expected)
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-load')
    assert.deepEqual(await slot(3),mixed)
    for(const id of [9,11,31,32])assert.equal(await bonus(id).getAttribute('aria-pressed'),'true')
    assert.equal(await bonus(0).getAttribute('aria-pressed'),'false')
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await infantryArmor.scrollIntoViewIfNeeded()
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/ranged-'+lang+'-'+width+'.jpg',quality:92})
    }
    const swordLabel=lang==='de'?'Schwertangriff':'Sword attack'
    const spearLabel=lang==='de'?'Speerangriff':'Spear attack'
    for(const [start,de,en] of [[33,'Schwertinfanterie','Sword infantry'],[39,'Speerinfanterie','Spear infantry']]){
      for(const [index,price] of [2,7,3,3,3,2].entries()){
        const row=bonus(start+index)
        assert.equal(await row.locator('xpath=../h3').textContent(),lang==='de'?de:en)
        assert.equal(await row.locator('span').textContent(),['−30 %','−20 %','+20 %','+25 %','+20 %','+20 %'][index])
        assert.equal(await row.locator('small').textContent(),'+'+price)
      }
    }
    const swordAttack=bonus(36),swordArmor=bonus(38),spearAttack=bonus(42),spearArmor=bonus(44)
    await swordAttack.click()
    assert.equal(await swordArmor.locator('small').textContent(),'+5')
    assert.equal(await spearArmor.locator('small').textContent(),'+2')
    await swordArmor.click()
    assert.equal(await spearAttack.locator('small').textContent(),'+3')
    await spearAttack.click()
    assert.equal(await spearArmor.locator('small').textContent(),'+5')
    await spearArmor.click()
    assert.equal(await swordAttack.locator('small').textContent(),'−6')
    assert.equal(await spearAttack.locator('small').textContent(),'−6')
    assert.equal(await infantryArmor.locator('small').textContent(),'−8')
    assert.match(await page.textContent('#civ-summary'),/^38 \/ 100/)
    const melee={...ranged,version:9,mask:[ranged.mask[0],1|(1<<4)|(1<<6)|(1<<10)|(1<<12)]}
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),melee)
    for(const row of [swordAttack,swordArmor,spearAttack,spearArmor])await row.click()
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),ranged)
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-load')
    assert.deepEqual(await slot(3),mixed)
    for(const id of [9,11,31,32,36,38,42,44])assert.equal(await bonus(id).getAttribute('aria-pressed'),'true')
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await spearArmor.scrollIntoViewIfNeeded()
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/melee-'+lang+'-'+width+'.jpg',quality:92})
    }
    for(const [start,prices,effects] of [
      [45,[1,3,2,2,2,2,1],['−30 %','−20 %','+25 %','+25 %','+20 %','+30 %','+20 %']],
      [52,[3,8,4,4,5,4,2],['−30 %','−20 %','+20 %','+20 %','+20 %','+25 %','+20 %']]
    ]){
      const heading=await bonus(start).locator('xpath=../h3').textContent()
      assert.match(heading,start===45?(lang==='de'?/Belagerung/:/Siege/):(lang==='de'?/Feld/:/Field/))
      for(const [index,price] of prices.entries()){
        const row=bonus(start+index)
        assert.equal(await row.locator('xpath=../h3').textContent(),heading)
        assert.equal(await row.locator('span').textContent(),effects[index])
        assert.equal(await row.locator('small').textContent(),'+'+price)
      }
    }
    const siegeTime=bonus(45),siegeAttack=bonus(48),fieldCost=bonus(53),fieldArmor=bonus(58)
    const siegeLabels=await Promise.all([siegeTime,siegeAttack,fieldCost,fieldArmor].map(row=>row.evaluate(b=>b.firstChild.textContent)))
    await siegeTime.click()
    assert.equal(await siegeAttack.locator('small').textContent(),'+4')
    await siegeAttack.click()
    assert.equal(await siegeTime.locator('small').textContent(),'−3')
    assert.equal(await fieldCost.locator('small').textContent(),'+8')
    await fieldCost.click()
    assert.equal(await fieldArmor.locator('small').textContent(),'+6')
    await fieldArmor.click()
    assert.equal(await fieldCost.locator('small').textContent(),'−12')
    assert.match(await page.textContent('#civ-summary'),/^57 \/ 100/)
    const siege={...melee,version:10,mask:[melee.mask[0],melee.mask[1]|(1<<13)|(1<<16)|(1<<21)|(1<<26)]}
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),siege)
    for(const row of [siegeTime,siegeAttack,fieldCost,fieldArmor])await row.click()
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),melee)
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-load')
    for(const id of [9,11,31,32,36,38,42,44,45,48,53,58])assert.equal(await bonus(id).getAttribute('aria-pressed'),'true')
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await fieldArmor.scrollIntoViewIfNeeded()
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/siege-'+lang+'-'+width+'.jpg',quality:92})
    }
    for(const [start,prices] of [[59,[2,4,2,4,2]],[64,[1,3,2,4,2]]]){
      const heading=await bonus(start).locator('xpath=../h3').textContent()
      assert.match(heading,start===59?(lang==='de'?/Priester/:/Priest/):/Prophet/)
      for(const [index,price] of prices.entries()){
        const row=bonus(start+index)
        assert.equal(await row.locator('xpath=../h3').textContent(),heading)
        assert.equal(await row.locator('span').textContent(),['−30 %','−20 %','+20 %','+20 %','+20 %'][index])
        assert.equal(await row.locator('small').textContent(),'+'+price)
      }
    }
    const priestTime=bonus(59),priestHealth=bonus(63),prophetTime=bonus(64),prophetHealth=bonus(68)
    const faithRows=[priestTime,priestHealth,prophetTime,prophetHealth]
    const faithLabels=await Promise.all(faithRows.map(row=>row.evaluate(b=>b.firstChild.textContent)))
    await priestTime.click()
    assert.equal(await priestHealth.locator('small').textContent(),'+4')
    await priestHealth.click()
    assert.equal(await priestTime.locator('small').textContent(),'−4')
    assert.equal(await prophetTime.locator('small').textContent(),'+1')
    const priest={...siege,version:11,mask:[siege.mask[0],siege.mask[1]+2**27+2**31,0]}
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),priest)
    await prophetTime.click()
    assert.equal(await prophetHealth.locator('small').textContent(),'+4')
    await prophetHealth.click()
    assert.equal(await prophetTime.locator('small').textContent(),'−3')
    assert.match(await page.textContent('#civ-summary'),/^68 \/ 100/)
    const faith={...priest,mask:[priest.mask[0],priest.mask[1],17]}
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),faith)
    for(const row of faithRows)await row.click()
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),siege)
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-load')
    assert.deepEqual(await slot(3),mixed)
    for(const row of faithRows)assert.equal(await row.getAttribute('aria-pressed'),'true')
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await prophetHealth.scrollIntoViewIfNeeded()
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/faith-'+lang+'-'+width+'.jpg',quality:92})
    }
    const fishing=bonus(69),farm=bonus(5)
    const fishingLabel=lang==='de'?'Fischfang':'Fishing'
    assert.equal(await fishing.locator('xpath=../h3').textContent(),lang==='de'?'Wirtschaft':'Economy')
    assert.equal(await fishing.evaluate(row=>row.firstChild.textContent),fishingLabel)
    assert.equal(await fishing.locator('span').textContent(),'+20 %')
    assert.equal(await fishing.locator('small').textContent(),'+9')
    await farm.click()
    assert.equal(await fishing.locator('small').textContent(),'+15')
    await fishing.click()
    assert.equal(await farm.locator('small').textContent(),'−15')
    assert.equal(await fishing.locator('small').textContent(),'−15')
    assert.ok(await bonus(0).isDisabled())
    assert.match(await page.textContent('#civ-summary'),/^92 \/ 100/)
    const fleet={...faith,version:12,mask:[faith.mask[0]+2**5,faith.mask[1],faith.mask[2]+2**5]}
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),fleet)
    await farm.click()
    assert.equal(await fishing.locator('small').textContent(),'−9')
    await fishing.click()
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),faith)
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-load')
    for(const row of [farm,fishing])assert.equal(await row.getAttribute('aria-pressed'),'true')
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await fishing.evaluate(row=>row.scrollIntoView({block:'center'}))
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/fishing-'+lang+'-'+width+'.jpg',quality:92})
    }
    const population=bonus(10),resistance=bonus(70),mountain=bonus(71)
    const generalLabels=lang==='de'?['Bekehrungswiderstand','Bergkampf']:['Conversion resistance','Mountain combat']
    for(const [row,name,effect,price] of [[resistance,generalLabels[0],'+50 %','+10'],[mountain,generalLabels[1],'+20 %','+4']]){
      assert.equal(await row.locator('xpath=../h3').textContent(),lang==='de'?'Allgemein':'General')
      assert.equal(await row.evaluate(b=>b.firstChild.textContent),name)
      assert.equal(await row.locator('span').textContent(),effect)
      assert.equal(await row.locator('small').textContent(),price)
    }
    assert.ok(await resistance.isDisabled())
    await farm.click()
    await population.click()
    assert.equal(await resistance.locator('small').textContent(),'+10')
    await resistance.click()
    assert.equal(await mountain.locator('small').textContent(),'+4')
    await mountain.click()
    for(const [row,refund] of [[population,'−9'],[resistance,'−10'],[mountain,'−4']])
      assert.equal(await row.locator('small').textContent(),refund)
    assert.match(await page.textContent('#civ-summary'),/^100 \/ 100/)
    const general={...fleet,version:13,mask:[faith.mask[0]+2**10,fleet.mask[1],fleet.mask[2]+2**6+2**7]}
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),general)
    for(const row of [population,resistance,mountain,farm])await row.click()
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),fleet)
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-load')
    for(const row of [population,resistance,mountain])assert.equal(await row.getAttribute('aria-pressed'),'true')
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await resistance.evaluate(row=>row.scrollIntoView({block:'center'}))
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/general-'+lang+'-'+width+'.jpg',quality:92})
    }
    const frigateTime=bonus(72),frigateRange=bonus(76)
    const frigateLabels=await Promise.all([frigateTime,frigateRange].map(row=>row.evaluate(b=>b.firstChild.textContent)))
    for(const [index,price] of [2,7,3,3,4,3].entries()){
      const row=bonus(72+index)
      assert.equal(await row.locator('xpath=../h3').textContent(),lang==='de'?'Fregatten und Kreuzer':'Frigates and cruisers')
      assert.equal(await row.locator('span').textContent(),['−30 %','−20 %','+20 %','+20 %','+20 %','+25 %'][index])
      assert.equal(await row.locator('small').textContent(),'+'+price)
      assert.ok(await row.isDisabled())
    }
    await population.click()
    await frigateTime.click()
    assert.equal(await frigateRange.locator('small').textContent(),'+7')
    await frigateRange.click()
    assert.equal(await frigateTime.locator('small').textContent(),'−5')
    assert.equal(await frigateRange.locator('small').textContent(),'−7')
    assert.equal(await bonus(77).locator('small').textContent(),'+9')
    assert.match(await page.textContent('#civ-summary'),/^100 \/ 100/)
    const naval={...general,version:14,mask:[general.mask[0]-2**10,general.mask[1],general.mask[2]+2**8+2**12]}
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),naval)
    for(const row of [frigateTime,frigateRange,population])await row.click()
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),general)
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-load')
    for(const row of [frigateTime,frigateRange])assert.equal(await row.getAttribute('aria-pressed'),'true')
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await frigateRange.evaluate(row=>row.scrollIntoView({block:'center'}))
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/frigate-'+lang+'-'+width+'.jpg',quality:92})
    }
    const ferrySpeed=bonus(80),ferryHealth=bonus(81)
    const ferryLabels=await Promise.all([ferrySpeed,ferryHealth].map(row=>row.evaluate(b=>b.firstChild.textContent)))
    for(const [index,price] of [2,7,3,3].entries()){
      const row=bonus(78+index)
      assert.equal(await row.locator('xpath=../h3').textContent(),lang==='de'?'Transportboote':'Transports')
      assert.equal(await row.locator('span').textContent(),['−30 %','−20 %','+20 %','+25 %'][index])
      assert.equal(await row.locator('small').textContent(),'+'+price)
      assert.ok(await row.isDisabled())
    }
    await swordArmor.click()
    await spearArmor.click()
    await ferrySpeed.click()
    assert.equal(await ferryHealth.locator('small').textContent(),'+6')
    await ferryHealth.click()
    for(const row of [ferrySpeed,ferryHealth])assert.equal(await row.locator('small').textContent(),'−6')
    assert.equal(await bonus(78).locator('small').textContent(),'+8')
    assert.equal(await bonus(79).locator('small').textContent(),'+13')
    assert.equal(await frigateRange.locator('small').textContent(),'−7')
    assert.match(await page.textContent('#civ-summary'),/^99 \/ 100/)
    const transports={...naval,version:15,mask:[naval.mask[0],naval.mask[1]-2**6-2**12,naval.mask[2]+2**16+2**17]}
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),transports)
    for(const row of [ferrySpeed,ferryHealth,swordArmor,spearArmor])await row.click()
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),naval)
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-load')
    for(const row of [ferrySpeed,ferryHealth,frigateTime,frigateRange])assert.equal(await row.getAttribute('aria-pressed'),'true')
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await ferryHealth.evaluate(row=>row.scrollIntoView({block:'center'}))
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/ferry-'+lang+'-'+width+'.jpg',quality:92})
    }
    const towerAttack=bonus(82),towerRange=bonus(83)
    const towerLabels=await Promise.all([towerAttack,towerRange].map(row=>row.evaluate(b=>b.firstChild.textContent)))
    for(const [row,price] of [[towerAttack,3],[towerRange,4]]){
      assert.equal(await row.locator('xpath=../h3').textContent(),lang==='de'?'Gebäude, Mauern und Türme':'Buildings, walls and towers')
      assert.equal(await row.locator('span').textContent(),'+20 %')
      assert.equal(await row.locator('small').textContent(),'+'+price)
      assert.ok(await row.isDisabled())
    }
    const buildingHealth=bonus(84)
    const buildingLabel=await buildingHealth.evaluate(b=>b.firstChild.textContent)
    assert.equal(await buildingHealth.locator('xpath=../h3').textContent(),lang==='de'?'Gebäude, Mauern und Türme':'Buildings, walls and towers')
    assert.equal(await buildingHealth.locator('span').textContent(),'+50 %')
    assert.equal(await buildingHealth.locator('small').textContent(),'+11')
    assert.ok(await buildingHealth.isDisabled())
    const buildingTime=bonus(85),buildingCost=bonus(86)
    for(const [row,effect,price] of [[buildingTime,'−30 %','+4'],[buildingCost,'−15 %','+11']]){
      assert.equal(await row.locator('xpath=../h3').textContent(),lang==='de'?'Gebäude, Mauern und Türme':'Buildings, walls and towers')
      assert.equal(await row.locator('span').textContent(),effect)
      assert.equal(await row.locator('small').textContent(),price)
      assert.ok(await row.isDisabled())
    }
    await fishing.click()
    await towerAttack.click()
    assert.equal(await buildingHealth.locator('small').textContent(),'+14')
    assert.equal(await towerRange.locator('small').textContent(),'+7')
    await towerRange.click()
    assert.equal(await towerAttack.locator('small').textContent(),'−6')
    assert.equal(await towerRange.locator('small').textContent(),'−7')
    assert.match(await page.textContent('#civ-summary'),/^100 \/ 100/)
    const towers={...transports,version:16,mask:[transports.mask[0],transports.mask[1],transports.mask[2]-2**5+2**18+2**19]}
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),towers)
    for(const row of [towerAttack,towerRange,fishing])await row.click()
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),transports)
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-load')
    for(const row of [towerAttack,towerRange,ferrySpeed,ferryHealth])assert.equal(await row.getAttribute('aria-pressed'),'true')
    assert.equal(await fishing.getAttribute('aria-pressed'),'false')
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await towerRange.evaluate(row=>row.scrollIntoView({block:'center'}))
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/tower-'+lang+'-'+width+'.jpg',quality:92})
    }
    assert.equal(await buildingHealth.locator('small').textContent(),'+17')
    await resistance.click()
    assert.ok(await buildingHealth.isDisabled())
    await frigateRange.click()
    await buildingHealth.click()
    assert.equal(await buildingHealth.locator('small').textContent(),'−17')
    assert.equal(await towerAttack.locator('small').textContent(),'−9')
    assert.equal(await towerRange.locator('small').textContent(),'−10')
    assert.match(await page.textContent('#civ-summary'),/^100 \/ 100/)
    const buildings={...towers,version:17,mask:[towers.mask[0],towers.mask[1],towers.mask[2]-2**6-2**12+2**20]}
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),buildings)
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-load')
    assert.equal(await buildingHealth.getAttribute('aria-pressed'),'false')
    assert.deepEqual(await slot(2),towers)
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-load')
    for(const row of [buildingHealth,towerAttack,towerRange])assert.equal(await row.getAttribute('aria-pressed'),'true')
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await buildingHealth.evaluate(row=>row.scrollIntoView({block:'center'}))
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/building-'+lang+'-'+width+'.jpg',quality:92})
    }
    await page.click('#civ-apply')
    await page.click('#solo')
    await page.waitForURL(/solo=1/)
    for(const reload of [false,true]){
      if(reload){
        choice=town=undefined
        await page.reload()
      }
      await page.click('#heritage-open')
      assert.deepEqual(submitted,[buildings,mixed])
      assert.deepEqual(choice,buildings)
      assert.deepEqual([town.hp,town.maxHp],[6000,6000])
      assert.match(await page.textContent('#heritage-summary'),/^100 \/ 100/)
      const heritage=page.locator('#heritage-bonuses')
      assert.equal(await heritage.locator('dt').count(),21)
      for(const name of [label,healthLabel,armorLabel,swordLabel,spearLabel,buildingLabel,...towerLabels,generalLabels[1],frigateLabels[0],...ferryLabels,...siegeLabels,...faithLabels]){
        assert.ok(await heritage.getByText(name,{exact:true}).isVisible())
      }
      assert.equal(await heritage.getByText(lang==='de'?'Jagen und Sammeln':'Hunting and gathering',{exact:true}).count(),0)
      assert.equal(await heritage.getByText(buildingLabel,{exact:true}).locator('xpath=following-sibling::dd[1]').textContent(),'+50 %')
      for(const name of [generalLabels[0],frigateLabels[1]])assert.equal(await heritage.getByText(name,{exact:true}).count(),0)
      await page.click('#heritage-close')
      await page.locator('#info').filter({hasText:'6000 / 6000'}).waitFor()
    }
    // Start another match from the saved v17 draft, keeping it unchanged on the AI seat.
    await page.click('#room')
    await page.selectOption('#lobby [name=profile]',profile)
    await page.selectOption('#solo-civ-mode','custom')
    const loadDraft=async slot=>{
      await page.selectOption('#civ-slots',String(slot))
      await page.click('#civ-load')
    }
    await edit(1)
    await loadDraft(1)
    await page.click('#civ-apply')
    await edit(0)
    await loadDraft(1)
    assert.equal(await buildingTime.locator('small').textContent(),'+13')
    assert.equal(await buildingCost.locator('small').textContent(),'+20')
    for(const row of [siegeTime,siegeAttack,fieldCost,fieldArmor,...faithRows,mountain,frigateTime])await row.click()
    assert.match(await page.textContent('#civ-summary'),/^64 \/ 100/)
    await buildingTime.click()
    assert.equal(await buildingCost.locator('small').textContent(),'+23')
    await buildingCost.click()
    assert.match(await page.textContent('#civ-summary'),/^100 \/ 100/)
    const constructionRows=[towerAttack,towerRange,buildingHealth,buildingTime,buildingCost]
    for(const [i,row] of constructionRows.entries())
      assert.equal(await row.locator('small').textContent(),'−'+[15,16,23,16,23][i])
    const construction={...buildings,version:18,mask:[buildings.mask[0],1+2**4+2**10,2**23-2**16]}
    await page.selectOption('#civ-slots','3')
    await page.click('#civ-save')
    assert.deepEqual(await slot(3),construction)
    await loadDraft(1)
    assert.deepEqual(await slot(1),buildings)
    for(const row of [buildingTime,buildingCost])assert.equal(await row.getAttribute('aria-pressed'),'false')
    await loadDraft(3)
    for(const row of constructionRows)assert.equal(await row.getAttribute('aria-pressed'),'true')
    const constructionLabels=await Promise.all([buildingTime,buildingCost].map(row=>row.evaluate(b=>b.firstChild.textContent)))
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await buildingCost.evaluate(row=>row.scrollIntoView({block:'center'}))
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/construction-'+lang+'-'+width+'.jpg',quality:92})
    }
    await page.click('#civ-apply')
    const firstUrl=page.url()
    await page.click('#solo')
    await page.waitForURL(url=>url.href!==firstUrl&&url.searchParams.get('solo')==='1')
    for(const reload of [false,true]){
      if(reload){
        choice=undefined
        await page.reload()
      }
      await page.click('#heritage-open')
      assert.deepEqual(submitted,[construction,buildings])
      assert.deepEqual(choice,construction)
      const heritage=page.locator('#heritage-bonuses')
      assert.equal(await heritage.locator('dt').count(),13)
      for(const [i,name] of constructionLabels.entries())
        assert.equal(await heritage.getByText(name,{exact:true}).locator('xpath=following-sibling::dd[1]').textContent(),['−30 %','−15 %'][i])
      await page.click('#heritage-close')
      await page.click('#idle')
      assert.match(await page.textContent('[data-command=house]'),lang==='de'?/43 Holz \+ 34 Stein · 750 TP · 4,9 s/:/43 Wood \+ 34 Stone · 750 HP · 4\.9 s/)
      assert.match(await page.textContent('[data-command=barracks]'),lang==='de'?/191 Holz · 2250 TP · 6,3 s/:/191 Wood · 2250 HP · 6\.3 s/)
    }
    // Replace the transport speed bonus with citizen range at the budget limit.
    await page.click('#room')
    await page.selectOption('#lobby [name=profile]',profile)
    await page.selectOption('#solo-civ-mode','custom')
    await edit(1)
    await loadDraft(3)
    await page.click('#civ-apply')
    await edit(0)
    await loadDraft(3)
    assert.equal(await citizenRange.locator('small').textContent(),'+6')
    assert.ok(await citizenRange.isDisabled())
    await ferrySpeed.click()
    await citizenRange.click()
    assert.equal(await citizenRange.locator('small').textContent(),'−6')
    assert.equal(await speed.locator('small').textContent(),'−8')
    assert.match(await page.textContent('#civ-summary'),/^100 \/ 100/)
    const hunters={...construction,version:19,mask:[construction.mask[0],construction.mask[1],construction.mask[2]-2**16+2**23]}
    await page.selectOption('#civ-slots','2')
    await page.click('#civ-save')
    assert.deepEqual(await slot(2),hunters)
    await loadDraft(3)
    assert.equal(await citizenRange.getAttribute('aria-pressed'),'false')
    await loadDraft(2)
    assert.equal(await citizenRange.getAttribute('aria-pressed'),'true')
    assert.equal(await ferrySpeed.getAttribute('aria-pressed'),'false')
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await citizenRange.evaluate(row=>row.scrollIntoView({block:'center'}))
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/citizen-range-'+lang+'-'+width+'.jpg',quality:92})
    }
    await page.click('#civ-apply')
    const secondUrl=page.url()
    await page.click('#solo')
    await page.waitForURL(url=>url.href!==secondUrl&&url.searchParams.get('solo')==='1')
    for(const reload of [false,true]){
      if(reload){
        choice=undefined
        await page.reload()
      }
      await page.click('#heritage-open')
      assert.deepEqual(submitted,[hunters,construction])
      assert.deepEqual(choice,hunters)
      const heritage=page.locator('#heritage-bonuses')
      assert.equal(await heritage.locator('dt').count(),13)
      assert.equal(await heritage.getByText(citizenRangeLabel,{exact:true}).locator('xpath=following-sibling::dd[1]').textContent(),'+35 %')
      await page.click('#heritage-close')
      await page.click('#idle')
      await page.locator('#info').filter({hasText:lang==='de'?'Reichweite 2,7 m':'Range 2.7 m'}).waitFor()
    }
    // Add both stable groups to the v19 draft. Spear training costs set the
    // sign bit of word three, and spear armor alone requires a fourth word.
    await page.click('#room')
    await page.selectOption('#lobby [name=profile]',profile)
    await page.selectOption('#solo-civ-mode','custom')
    await edit(1)
    await loadDraft(2)
    await page.click('#civ-apply')
    await edit(0)
    await loadDraft(2)
    for(const [start,de,en] of [
      [88,'Schwertreiter und Kriegselefanten','Sword cavalry and war elephants'],
      [94,'Speerreiter','Spear cavalry']
    ]){
      for(const [index,price] of [2,7,3,3,3,2].entries()){
        const row=bonus(start+index)
        assert.equal(await row.locator('xpath=../h3').textContent(),lang==='de'?de:en)
        assert.equal(await row.locator('span').textContent(),['−30 %','−20 %','+20 %','+25 %','+20 %','+20 %'][index])
        assert.equal(await row.locator('small').textContent(),'+'+price)
        assert.ok(await row.isDisabled())
      }
    }
    await buildingCost.click()
    const riders=[bonus(88),bonus(91),bonus(95),bonus(99)]
    const riderLabels=await Promise.all(riders.map(row=>row.evaluate(b=>b.firstChild.textContent)))
    await riders[0].click()
    assert.equal(await riders[1].locator('small').textContent(),'+6')
    assert.equal(await riders[2].locator('small').textContent(),'+7')
    await riders[1].click()
    await riders[2].click()
    assert.equal(await riders[3].locator('small').textContent(),'+5')
    const third=hunters.mask[2]-2**22+2**24+2**27+2**31
    const cavalry={...hunters,version:20,mask:[hunters.mask[0],hunters.mask[1],third]}
    await page.selectOption('#civ-slots','1')
    await page.click('#civ-save')
    assert.deepEqual(await slot(1),cavalry)
    await riders[3].click()
    const armored={...cavalry,mask:[...cavalry.mask,8]}
    assert.match(await page.textContent('#civ-summary'),/^97 \/ 100/)
    await page.selectOption('#civ-slots','3')
    await page.click('#civ-save')
    assert.deepEqual(await slot(3),armored)
    await loadDraft(1)
    assert.equal(await riders[3].getAttribute('aria-pressed'),'false')
    await loadDraft(3)
    for(const row of riders)assert.equal(await row.getAttribute('aria-pressed'),'true')
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:width===390?844:800})
      await riders[2].evaluate(row=>row.scrollIntoView({block:'center'}))
      assert.ok(await page.locator('#civilization').evaluate(d=>d.scrollWidth<=d.clientWidth&&
        [...d.querySelectorAll('#civ-list button')].every(b=>b.scrollWidth<=b.clientWidth)))
      await page.screenshot({path:dir+'/stable-'+lang+'-'+width+'.jpg',quality:92})
    }
    await page.click('#civ-apply')
    const thirdUrl=page.url()
    await page.click('#solo')
    await page.waitForURL(url=>url.href!==thirdUrl&&url.searchParams.get('solo')==='1')
    for(const reload of [false,true]){
      if(reload){
        choice=undefined
        await page.reload()
      }
      await page.click('#heritage-open')
      assert.deepEqual(submitted,[armored,hunters])
      assert.deepEqual(choice,armored)
      assert.match(await page.textContent('#heritage-summary'),/^97 \/ 100/)
      const heritage=page.locator('#heritage-bonuses')
      assert.equal(await heritage.locator('dt').count(),16)
      for(const [i,name] of riderLabels.entries())
        assert.equal(await heritage.getByText(name,{exact:true}).locator('xpath=following-sibling::dd[1]').textContent(),['−30 %','+25 %','−20 %','+20 %'][i])
      await page.click('#heritage-close')
    }
    assert.deepEqual(errors,[])
    console.log(profile,lang,'speed, foot archers, ranged cavalry and infantry, siege, field guns, priests, prophets, fishing, general, frigate, transport, tower, construction, citizen range and stable bonuses, v1–v20 slots, solo start and reload passed')
    await page.close()
  }
}finally{await browser.close()}
