import {readFileSync} from 'node:fs'
import {checksum,replay} from '../src/replay.js'
import {checkSave} from '../src/saves.js'

const files=process.argv.slice(2)
if(!files.length)throw Error('Usage: node tools/verify-save.mjs SAVE [SAVE ...]')
for(const file of files){
  try{
    const data=JSON.parse(readFileSync(file,'utf8'))
    checkSave(data)
    if(!data.replay)throw Error('No recorded inputs in save')
    const game=replay(data.replay,data.game.tick)
    const hash=checksum(game)
    if(hash!==checksum(data.game))throw Error('Final state mismatch')
    console.log(file,'Replay OK',game.tick,'ticks,',data.replay.orders.length,'orders, SHA-256',hash)
  }catch(error){
    console.error(file,error instanceof SyntaxError?'Invalid JSON':error.message)
    process.exitCode=1
  }
}
