import test from 'node:test'
import assert from 'node:assert/strict'
import {stories,storyPack} from '../web/stories.js'
import {checkCampaign,example} from '../web/scenarios.js'
import {bookText,chapterText} from '../web/story-text.js'

test('all supplied chapters have a separate English presentation and stable save data',()=>{
  let total=0
  for(const book of stories){
    const pack=storyPack(book.id),before=JSON.stringify(pack)
    const en=bookText(book,'en')
    for(const field of ['title','summary','era'])assert.notEqual(en[field],book[field])
    for(const [i,s] of pack.chapters.entries()){
      const copy=chapterText({pack},i,book.id,'en')
      assert.equal(chapterText({pack},i,book.id,'de'),s)
      for(const field of ['title','objective'])assert.ok(copy[field]&&s[field]!==copy[field])
      for(const [j,r] of s.rules.entries()){
        if(!r.text)continue
        assert.ok(copy.rules[j].text&&copy.rules[j].text!==r.text)
      }
      checkCampaign({version:1,chapters:[copy]})
      total++
    }
    assert.equal(JSON.stringify(pack),before)
  }
  assert.equal(total,63)
})

test('imported text stays literal even if it matches a shipped example or a UI label',()=>{
  const pack=example(),before=JSON.stringify(pack)
  for(const i of [0,1]){
    assert.equal(chapterText({pack},i,null,'en'),pack.chapters[i])
    const copy=chapterText({pack,samples:[0,1]},i,null,'en')
    assert.notEqual(copy.title,pack.chapters[i].title)
    assert.notEqual(copy.objective,pack.chapters[i].objective)
    checkCampaign({version:1,chapters:[copy]})
  }
  assert.equal(JSON.stringify(pack),before)
  pack.chapters[0].title='Bürger'
  assert.equal(chapterText({pack,samples:[0,1]},0,null,'en').title,'Bürger')
})
