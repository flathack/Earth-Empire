import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {matchReport} from '../tools/match-report.mjs'

test('all ten Chromium references must pass, including each fort profile',()=>{
  const results={generated:'success',drafts:'success',tribute:'success',space:'success',
    foraging:'success',yard:'success',sound:'success',pack:'success',fortEE:'success',fortAoC:'success'}
  const {markdown,open}=matchReport(results)
  assert.equal(open,0)
  assert.match(markdown,/Offen 0 von 10 · Bestanden 10/)
  assert.match(markdown,/EE \| III .*Mittelmeer 42/)
  assert.match(markdown,/AoC \| XV .*Weltraumhafen/)
  const workflow=readFileSync('.github/workflows/verify.yml','utf8').split('  matches:')[1].split(/\n  [a-z-]+:/)[0]
  for(const id of Object.keys(results)){
    assert.equal(matchReport({...results,[id]:''}).open,1)
    assert.ok(workflow.includes('- id: '+id+'\n'),id)
    assert.ok(workflow.includes(id+': ${{ steps.'+id+'.outcome }}'),id)
  }
})

test('incomplete CI runs distinguish failures, skipped, cancelled and absent cases',()=>{
  const {markdown,open}=matchReport({generated:'success',drafts:'success',tribute:'failure',space:'skipped',fortEE:'cancelled'})
  assert.equal(open,8)
  assert.match(markdown,/Fehlgeschlagen 1 · Abgebrochen 1 · Übersprungen 1 · Fehlt 5/)
  assert.match(markdown,/EE \| XIV .* Abgebrochen \|/)
  assert.match(markdown,/AoC \| XIV .* Fehlt \|/)
  assert.equal(matchReport({generated:'unknown',unrelated:'success'}).open,10)
})
