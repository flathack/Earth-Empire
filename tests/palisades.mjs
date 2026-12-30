import assert from 'node:assert/strict'
import {presetBrowser} from './preset-browser.mjs'

await presetBrowser({power:'palisades',number:12,epoch:4,hints:{de:/Palisaden/,en:/Palisades/}},
  async({page,profile,lang,active,current,reload,snap})=>{
    const de=lang==='de'
    const label=de?/Palisaden \+4 Rüstung/:/Palisades \+4 armor/
    assert.equal(current().players[0].palisades,active?1:undefined)
    await page.locator('#name').getByText(de?'Stadtzentrum':'Town centre',{exact:true}).waitFor()
    const button=page.locator('[data-command=palisades]')
    assert.equal(await button.count(),active?1:0)
    if(active){
      await button.hover()
      const help=page.locator('#action-help')
      await help.filter({hasText:de?/Rüstung/:/armor/}).waitFor()
      const text=await help.textContent()
      assert.equal(text.match(/Palisaden|Palisades/g)?.length,1)
      assert.equal(text.match(/12 s/g)?.length,1)
      assert.match(text,/10 s/)
      await button.click()
      await page.locator('#info').filter({hasText:label}).waitFor()
      assert.ok(await button.isDisabled())
    }
    const info=await page.locator('#info').textContent()
    assert.equal(label.test(info),active,info)
    if(active)await snap('town')
    await reload()
    assert.equal(current().players[0].palisades,active?1:undefined)
    await page.locator('#name').getByText(de?'Stadtzentrum':'Town centre',{exact:true}).waitFor()
    assert.equal(label.test(await page.locator('#info').textContent()),active)
    console.log(profile,lang,'palisades',current().players[0].palisades??0,'verified across reload')
  })
