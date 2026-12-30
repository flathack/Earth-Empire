// Instrument only the disposable checkout used by island-factors.sh.
// Keep rejection codes, recorded orders and the simulation state unchanged.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {basename,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

assert.equal(dirname(process.cwd()),fileURLToPath(new URL('../build',import.meta.url)))
assert.match(basename(process.cwd()),/^factors218-(baseline|barracks-order|site-order)\.[a-zA-Z0-9]+$/)

function patch(file,changes){
  let code=readFileSync(file,'utf8')
  for(const [from,to] of changes){
    assert.equal(code.split(from).length,2,'Unexpected study revision: '+from)
    code=code.replace(from,to)
  }
  writeFileSync(file,code)
}

patch('src/sim.js',[
  ['if(error)return error\n      if(isShoreBuilding(structure)',"if(error){globalThis.buildReason='site';return error}\n      if(isShoreBuilding(structure)"],
  ["if(!clear(nav,bank,bank)||!units.every(u=>clear(nav,u,bank)||route(nav,u,bank)))return 'occupied'",
    `if(!clear(nav,bank,bank)){globalThis.buildReason='destination';return 'occupied'}
        if(!units.every(u=>clear(nav,u,bank)||route(nav,u,bank))){globalThis.buildReason='route';return 'occupied'}`],
  ...[
    ['if (e.owner!==owner) ','enemy'],
    ['if (!spot) ','relocation']
  ].map(([guard,reason])=>[guard+"return 'occupied'",guard+"{globalThis.buildReason='"+reason+"';return 'occupied'}"])
])
patch('tools/island-bias.mjs',[
  ['const rejected={}','const rejected={},blocks=[]'],
  ['const error=command(game,seat,cmd)',`globalThis.buildReason=null
      const error=command(game,seat,cmd)
      if(error==='occupied'&&cmd.type==='build'){
        const {kind,x,z}=cmd,reason=globalThis.buildReason
        assert.ok(reason)
        const last=blocks.at(-1)
        if(last&&last.seat===seat&&last.kind===kind&&last.x===x&&last.z===z&&last.reason===reason&&last.end+10===game.tick){
          last.end=game.tick
          last.count++
        }else blocks.push({seat,kind,x,z,reason,start:game.tick,end:game.tick,count:1})
      }`],
  ['    rejected,\n    players,','    rejected,blocks,\n    players,']
])
