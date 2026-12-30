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

function builderChoice(variant){
  const before=read('211-'+variant)
  const after=read('211-'+variant+'-builder')
  assert.equal(after.length,6)
  const result={accepted:0,failed:0,unavailable:0,changed:0,winners:0,limits:0}
  for(const [i,row] of after.entries()){
    const old=before[i]
    assert.deepEqual([row.profile,row.difficulty,row.geometry],[old.profile,old.difficulty,old.geometry])
    for(const mode of modes){
      const a=old[mode],b=row[mode]
      assert.equal(b.replayOk,true)
      assert.equal(b.camp,campOf(b.winner,mode))
      let accepted=0
      for(const retry of b.retries){
        assert.ok(retry.tick>=0&&retry.tick<b.tick&&retry.tick%10===0)
        assert.ok(['farm','barracks'].includes(retry.kind))
        assert.equal(retry.first,'route')
        assert.notEqual(retry.worker,retry.original)
        if(retry.worker===null)result.unavailable++
        else if(retry.error)result.failed++
        else accepted++
      }
      result.accepted+=accepted
      if(!accepted){
        assert.equal(b.hash,a.hash)
        assert.deepEqual(b.players,a.players)
        assert.deepEqual(b.rejected,a.rejected)
      }
      if(b.hash!==a.hash)result.changed++
      if(a.winner!==null&&b.winner!==null&&b.winner!==a.winner)result.winners++
      if(b.winner===null)result.limits++
    }
  }
  return result
}

test('island 211 compares one alternative builder against the same sites',()=>{
  assert.deepEqual(builderChoice('baseline'),{accepted:0,failed:0,unavailable:0,changed:0,winners:0,limits:0})
  assert.deepEqual(builderChoice('barracks-order'),{accepted:5,failed:77,unavailable:2,changed:5,winners:3,limits:1})
  assert.deepEqual(builderChoice('site-order'),{accepted:5,failed:77,unavailable:0,changed:5,winners:2,limits:2})
})
