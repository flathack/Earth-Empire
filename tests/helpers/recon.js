import {presetMatch,send,tick} from '../preset-match.mjs'
import {updateVision} from '../../src/visibility.js'
import {recordFrom} from '../../src/replay.js'

export function riders(epoch=7,kind='carabineer',preset=22){
  const data=presetMatch('AoC',preset,epoch),g=data.game
  send(data,{type:'build',ids:[3],kind:'stable',x:-16.125,z:9.25})
  const site=g.entities.at(-1)
  tick(g,200)
  send(data,{type:'train',kind,ids:[site.id]})
  tick(g,100)
  const rider=g.entities.find(e=>e.owner===0&&e.unit===kind)
  const enemy=g.entities.find(e=>e.owner===1&&e.type==='soldier')
  Object.assign(rider,{x:-38,z:-33,order:null})
  Object.assign(enemy,{x:-12,z:-33,order:null})
  data.fog=updateVision(g)
  data.replay=recordFrom(g,data.fog)
  return {data,rider,enemy}
}
