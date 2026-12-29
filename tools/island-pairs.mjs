// Compare runs from island-duels.mjs without counting a remapped seat as a new camp.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const pairs=new Map()
let reverse=false
for(const path of process.argv.slice(2)){
  if(path==='--reverse'){reverse=true;continue}
  for(const line of readFileSync(path,'utf8').trim().split('\n')){
    const game=JSON.parse(line)
    if(game.terrainKind!==5)continue
    const {seed,profile,difficulty,mapType,mapSize,startEpoch,stock}=game
    const key=JSON.stringify([seed,profile,difficulty,mapType,mapSize,startEpoch,stock])
    const pair=pairs.get(key)??{seed,profile,difficulty}
    if(reverse)assert.equal(game.camps,'normal')
    const mode=reverse?'reverse':game.camps??'normal'
    assert.ok(['normal','swapped','reverse'].includes(mode)&&!pair[mode],'Duplicate or invalid run '+key)
    const {winner,tick,hash,rejected}=game
    assert.ok([0,1,null].includes(winner))
    const camp=winner===null?null:mode==='swapped'?1-winner:winner
    if(game.camps)assert.equal(game.winningCamp,camp)
    const players=game.players.map(p=>({
      food:p.stock.food,wood:p.stock.wood,delivered:p.cargo,minerals:p.mineralAtSettlement,
      age5:p.ages[5]??null,landings:p.landings.length
    }))
    pair[mode]={winner,camp,tick,hash,rejected,players}
    pairs.set(key,pair)
  }
}
assert.ok(pairs.size,'Missing small-island duels')
const rows=[...pairs.values()].sort((a,b)=>a.seed-b.seed||a.profile.localeCompare(b.profile)||
  ['easy','medium','hard'].indexOf(a.difficulty)-['easy','medium','hard'].indexOf(b.difficulty))
for(const row of rows)assert.ok(row.normal&&row.swapped&&(!reverse||row.reverse),'Missing paired duel '+JSON.stringify(row))
for(const row of rows)console.log(JSON.stringify(row))
