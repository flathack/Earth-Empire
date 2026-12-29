// Summarize paired small-island duels for #222 from the detailed pair file.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const paths=process.argv.slice(2)
assert.ok(paths.length,'Usage: node tools/island-long.mjs FILE...')
const rows=paths.flatMap(path=>readFileSync(path,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)))
const pairs=new Map()
for(const row of rows){
  const key=JSON.stringify([row.seed,row.profile,row.difficulty])
  assert.ok(!pairs.has(key),'Duplicate pair '+key)
  pairs.set(key,row)
}
assert.equal(pairs.size,54,'Expected 54 small-island pairs')
const games=[]
for(const row of pairs.values())for(const mode of ['normal','swapped']){
  const run=row[mode]
  assert.ok(run&&run.hash&&Number.isInteger(run.tick),'Missing run '+row.seed+' '+mode)
  assert.deepEqual(run.rejected,{},'Rejected command in '+row.seed+' '+mode)
  for(const p of run.players){
    for(const key of ['workers','maxWorkers','villagerDeaths','woodAtAge5','woodAfter5',
      'maxIdle','maxIdleAfter5','farms','granaries','landingsUnreachable',
      'workerSamples','idleSamples','woodWorkerSamples','foodWorkerSamples'])assert.ok(key in p,'Missing '+key+' in '+row.seed+' '+mode)
  }
  games.push({row,mode,run})
}
assert.equal(games.length,108,'Expected 108 games')
const median=values=>{
  const sorted=values.slice().sort((a,b)=>a-b)
  const middle=Math.floor(sorted.length/2)
  return sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2
}
const side=(getter)=>g=>g.run.players.map((p,i)=>getter(p,g,i))
const both=(getter)=>g=>[0,1].map(getter)
const sumGames=(getter)=>g=>g.run.players.reduce((sum,p)=>sum+getter(p),0)
const metrics=[
  ['Spieldauer (Ticks)',g=>g.run.tick],
  ['Landungen (Spiel)',sumGames(p=>p.landings)],
  ['Landungen ohne Landweg (Spiel)',sumGames(p=>p.landingsUnreachable)],
  ['Gelandete Einheiten (Spiel)',g=>g.run.players.reduce((n,p)=>n+p.wave.units,0)],
  ['Frühe Verluste unter 20 s (Spiel)',g=>g.run.players.reduce((n,p)=>n+p.wave.earlyLosses,0)],
  ['Umkämpfte Landungen (Spiel)',g=>g.run.players.reduce((n,p)=>n+p.wave.contested,0)],
  ['Felder am Ende (je Seite)',side(p=>p.farms)],
  ['Arbeiter am Ende (je Seite)',side(p=>p.workers)],
  ['Größte Arbeiterzahl (je Seite)',side(p=>p.maxWorkers)],
  ['Arbeiterverluste (je Seite)',side(p=>p.villagerDeaths)],
  ['Längste Entscheidungspause in Ticks (je Seite)',side(p=>p.maxIdle)],
  ['Längste Pause nach Epoche V in Ticks (je Seite)',side(p=>p.age5===null?null:p.maxIdleAfter5)],
  ['Holz bei Epoche V (je Seite)',side(p=>p.woodAtAge5)],
  ['Holzlieferung nach Epoche V (je Seite)',side(p=>p.age5===null?null:p.woodAfter5)],
  ['Holz am Ende (je Seite)',side(p=>p.wood)],
  ['Holzarbeiteranteil nach Epoche V in % (je Seite)',side(p=>p.workerSamplesAfter5?100*p.woodWorkerSamplesAfter5/p.workerSamplesAfter5:null)],
  ['Nahrungsarbeiteranteil nach Epoche V in % (je Seite)',side(p=>p.workerSamplesAfter5?100*p.foodWorkerSamplesAfter5/p.workerSamplesAfter5:null)],
  ['Leerlaufanteil nach Epoche V in % (je Seite)',side(p=>p.workerSamplesAfter5?100*p.idleSamplesAfter5/p.workerSamplesAfter5:null)],
]
const groups=[
  ['Alle',games],
  ['Über 18.000 Ticks',games.filter(g=>g.run.tick>18000)],
  ['Bis 18.000 Ticks',games.filter(g=>g.run.tick<=18000)],
]
const fmt=value=>Number.isInteger(value)?String(value):(Math.round(value*100)/100).toString()
console.log(`Paare: ${pairs.size}, Spiele: ${games.length}`)
for(const [name,set] of groups){
  const reached=set.flatMap(g=>g.run.players).filter(p=>p.age5!==null)
  console.log(`\n## ${name}: ${set.length} Spiele, Epoche V in ${reached.length}/${set.length*2} Spielerläufen`)
  if(reached.length)console.log(`Median Epoche-V-Tick: ${median(reached.map(p=>p.age5))}`)
  console.log('| Messwert | Median | Mittel | Min | Max |')
  console.log('|---|---:|---:|---:|---:|')
  for(const [label,getter] of metrics){
    const raw=set.flatMap(getter).filter(v=>v!==null&&Number.isFinite(v))
    if(!raw.length)continue
    console.log(`| ${label} | ${fmt(median(raw))} | ${fmt(raw.reduce((a,b)=>a+b,0)/raw.length)} | ${fmt(Math.min(...raw))} | ${fmt(Math.max(...raw))} |`)
  }
}
const longPairs=[...pairs.values()].filter(row=>row.normal.tick>18000||row.swapped.tick>18000)
console.log(`\n## Paare mit mindestens einem Lauf über 18.000 Ticks: ${longPairs.length}`)
for(const row of longPairs)
  console.log(`- Startwert ${row.seed}, ${row.profile}, ${row.difficulty}: ${row.normal.tick} / ${row.swapped.tick} Ticks`)
