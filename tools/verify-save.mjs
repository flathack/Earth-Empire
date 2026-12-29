import {readFileSync} from 'node:fs'
import {checksum,replay} from '../src/replay.js'
const data=JSON.parse(readFileSync(process.argv[2],'utf8'))
if(!data.replay)throw Error('No recorded inputs in save')
const game=replay(data.replay,data.game.tick)
if(checksum(game)!==checksum(data.game))throw Error('Final state mismatch')
console.log('Replay OK',game.tick,'ticks,',data.replay.orders.length,'orders, SHA-256',checksum(game))
