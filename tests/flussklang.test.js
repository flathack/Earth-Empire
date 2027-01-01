import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {soundPack,responseKey} from '../web/sound-pack.js'

test('Flussklang covers every period and ships only declared game audio',async()=>{
  const dir=new URL('../web/effects/',import.meta.url)
  const raw=JSON.parse(await readFile(new URL('index.json',dir),'utf8'))
  const {effects,tracks,voices}=soundPack(raw)
  assert.deepEqual(tracks,['horizon','flussbogen','huegelland','siege'])
  for(const role of ['villager','boat','soldier','priest','prophet']){
    for(const epoch of [1,8,15])for(const action of ['select','move','attack']){
      const key=responseKey(role,epoch,action,voices)
      assert.ok(voices.get(key)?.length,key)
    }
  }
  const clips=new Set([...voices.values()].flat())
  assert.equal(clips.size,33)
  assert.equal(effects.length,36)
  const expected=['index.json',...tracks.map(k=>k+'.mp3')]
  for(const name of [...effects,...clips]){
    const file=name+'.wav'
    expected.push(file)
    const data=await readFile(new URL(file,dir))
    assert.equal(data.toString('ascii',0,4),'RIFF',file)
    assert.equal(data.toString('ascii',8,12),'WAVE',file)
    assert.equal(data.readUInt32LE(4)+8,data.length,file)
    assert.ok(data.length>4800,file)
  }
  assert.deepEqual((await readdir(dir)).sort(),expected.sort())
})
