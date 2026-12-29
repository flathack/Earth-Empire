import {readFileSync} from 'node:fs'
import {checksum,replay} from '../src/replay.js'
import {checkSave} from '../src/saves.js'
import {timeline} from './timeline.mjs'

const files=process.argv.slice(2)
const report=files[0]==='--timeline'
if(report)files.shift()
if(!files.length)throw Error('Usage: node tools/verify-save.mjs [--timeline] SAVE [SAVE ...]')
for(const file of files){
  try{
    const data=JSON.parse(readFileSync(file==='-'?0:file,'utf8'))
    checkSave(data)
    if(!data.replay)throw Error('No recorded inputs in save')
    // A replay can intentionally stop at a historical tick. A save check
    // must consume the entire input stream, including its last checkpoint.
    for(const entries of [data.replay.orders,data.replay.checks]){
      let earliest=data.replay.initial.game.tick
      for(const {tick} of entries){
        if(!Number.isSafeInteger(tick)||tick<earliest||tick>data.game.tick)
          throw Error('Replay entries out of order or beyond save')
        earliest=tick+(entries===data.replay.checks?1:0)
      }
    }
    const events=report?timeline(data.replay):null
    const game=replay(data.replay,data.game.tick,events?.observe)
    const hash=checksum(game)
    if(hash!==checksum(data.game))throw Error('Final state mismatch')
    if(report){
      console.log(JSON.stringify({start:data.replay.initial.game.tick,end:game.tick,
        winner:game.winner==null?null:game.winner+1,orders:data.replay.orders.length,
        checks:data.replay.checks.length,hash,seats:events.seats}))
    }else console.log(file,'Replay OK',game.tick,'ticks,',data.replay.orders.length,'orders, SHA-256',hash)
  }catch(error){
    console.error(file,error instanceof SyntaxError?'Invalid JSON':error.message)
    process.exitCode=1
  }
}
