import test from 'node:test'
import assert from 'node:assert/strict'
import {matchReport} from '../tools/match-report.mjs'

test('all six Chromium references must pass, including each fort profile',()=>{
  const results={generated:'success',drafts:'success',tribute:'success',space:'success',fortEE:'success',fortAoC:'success'}
  const {markdown,open}=matchReport(results)
  assert.equal(open,0)
  assert.match(markdown,/Offen 0 von 6 · Bestanden 6/)
  assert.match(markdown,/EE \| III .*Mittelmeer 42/)
  assert.match(markdown,/AoC \| XV .*Weltraumhafen/)
  for(const id of Object.keys(results))assert.equal(matchReport({...results,[id]:''}).open,1)
})

test('incomplete CI runs distinguish failures, skipped, cancelled and absent cases',()=>{
  const {markdown,open}=matchReport({generated:'success',drafts:'success',tribute:'failure',space:'skipped',fortEE:'cancelled'})
  assert.equal(open,4)
  assert.match(markdown,/Fehlgeschlagen 1 · Abgebrochen 1 · Übersprungen 1 · Fehlt 1/)
  assert.match(markdown,/EE \| XIV .* Abgebrochen \|/)
  assert.match(markdown,/AoC \| XIV .* Fehlt \|/)
  assert.equal(matchReport({generated:'unknown',unrelated:'success'}).open,6)
})
