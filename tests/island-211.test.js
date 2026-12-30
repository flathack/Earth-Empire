import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {campOf} from '../tools/island-bias-lib.mjs'

const read=name=>readFileSync(new URL('../docs/bench/island-'+name+'.jsonl',import.meta.url),'utf8')
  .trim().split('\n').map(line=>JSON.parse(line)).filter(r=>r.seed===211)
const modes=['normal','swapped','reverse']

function checkRun(variant,previous,expectedOld){
  const before=read(previous+'-218')
  const rows=read('211-'+variant)
  assert.equal(rows.length,6)
  assert.equal(new Set(rows.map(r=>r.profile+'/'+r.difficulty)).size,6)
  let old=0,rejected=0,limited=0
  const reasons={}
  for(const row of rows){
    const base=before.find(r=>r.profile===row.profile&&r.difficulty===row.difficulty)
    assert.deepEqual(row.geometry,base.geometry)
    for(const mode of modes){
      const game=row[mode]
      for(const field of ['players','winner','tick','rejected'])assert.deepEqual(game[field],base[mode][field])
      old+=base[mode].rejected['build occupied']??0
      assert.equal(game.replayOk,true)
      assert.match(game.hash,/^[a-f0-9]{64}$/)
      assert.equal(game.camp,campOf(game.winner,mode))
      if(game.winner===null){
        limited++
        assert.equal(game.tick,36000)
      }
      let count=0
      for(const block of game.blocks){
        assert.ok(block.start>=0&&block.start<=block.end&&block.end<game.tick)
        assert.equal(block.end-block.start,10*(block.count-1))
        assert.ok(Number.isFinite(block.x)&&Number.isFinite(block.z))
        const key=block.kind+' '+block.reason
        reasons[key]=(reasons[key]??0)+block.count
        count+=block.count
      }
      assert.equal(count,game.rejected['build occupied']??0)
      rejected+=count
    }
  }
  assert.equal(old,expectedOld)
  return {rejected,limited,reasons}
}

test('island 211 preserves the old outcomes and identifies failed builder routes',()=>{
  assert.deepEqual(checkRun('baseline','bias',0),{rejected:0,limited:0,reasons:{}})
  assert.deepEqual(checkRun('barracks-order','barracks-order',238),{
    rejected:238,limited:1,reasons:{'farm route':149,'barracks route':89}
  })
  assert.deepEqual(checkRun('site-order','site-order',354),{
    rejected:354,limited:1,reasons:{'farm route':320,'barracks route':34}
  })
})
