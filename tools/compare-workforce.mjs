import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const [before,after]=process.argv.slice(2).map(file=>JSON.parse(readFileSync(file,'utf8')))
for(const key of ['scenario','tickRate','limit','earlyTick','interval'])
  assert.equal(before[key],after[key])
assert.equal(before.runs.length,12)
assert.equal(after.runs.length,12)
const pairs=before.runs.map((a,i)=>{
  const b=after.runs[i]
  for(const key of ['profile','difficulty','swapped','initialHash'])assert.equal(a[key],b[key])
  assert.ok(!b.timedOut)
  for(const p of b.players)for(const w of Object.values(p.end.workers))
    assert.equal(w.loadedGatherOrders,0)
  return [a,b]
})

function summary(report,period){
  const sides=report.runs.flatMap(r=>r.players.map(p=>p[period]))
  const sum=f=>sides.reduce((n,s)=>n+f(s),0)
  const ticks=sum(s=>s.tick)
  const percent=(n,d)=>(100*n/d).toFixed(2)+' %'
  const queue=k=>percent(sum(s=>s.queues[k]?.busyTicks??0),sum(s=>s.queues[k]?.availableTicks??0))
  const total=sum(s=>Object.values(s.workerTicks).reduce((a,b)=>a+b,0))
  const work=k=>percent(sum(s=>s.workerTicks[k]??0),total)
  const costs={}
  if(before.runs[0].players[0].end.spending&&after.runs[0].players[0].end.spending){
    costs['Gefallene Soldaten']=sum(s=>s.losses)
    if([before,after].every(r=>r.runs[0].players[0].end.spending.research)){
      costs['Forschung (Aufträge / Nahrung / Holz / Stein / Gold / Eisen)']=
        ['orders','food','wood','stone','gold','iron'].map(k=>sum(s=>s.spending.research[k])).join(' / ')
    }
    for(const [kind,name] of Object.entries({initial:'Ausbau',replacement:'Ersatz',upgrade:'Aufwertung',advance:'Aufstieg'})){
      costs[name+' (Aufträge / Nahrung / Eisen / Gold)']=['orders','food','iron','gold']
        .map(k=>sum(s=>s.spending[kind][k])).join(' / ')
    }
  }
  return {
    ...costs,
    Spielerschritte:ticks,
    ...(sides.every(s=>Number.isInteger(s.deliveries))?{Ablieferungen:sum(s=>s.deliveries)}:{}),
    'Nahrung leer':percent(sum(s=>s.zeroFoodTicks),ticks),
    'Nahrung unter 50':percent(sum(s=>s.lowFoodTicks),ticks),
    Baustellenschritte:sum(s=>s.siteTicks),
    'Auslastung Zentrum':queue('town'),'Auslastung Kasernen':queue('barracks'),
    'Arbeit Nahrung':work('food'),'Arbeit Holz':work('wood'),'Arbeit Eisen':work('iron'),
    'Arbeit Gold':work('gold'),'Arbeit Bau':work('build'),'Leerlauf':work('idle'),
    Sammelbefehle:sum(s=>Object.values(s.workers).reduce((n,w)=>n+w.gatherOrders,0)),
    'Vorräte Nahrung / Holz / Eisen / Gold':['food','wood','iron','gold'].map(k=>sum(s=>s.stock[k])).join(' / ')
  }
}
const cols=['early','end'].flatMap(period=>[before,after].map(r=>summary(r,period)))
console.log('| Messwert | 120 s alt | 120 s neu | Ende alt | Ende neu |')
console.log('|---|---:|---:|---:|---:|')
for(const k of Object.keys(cols[0]))console.log('|',k,'|',cols.map(c=>c[k]).join(' | '),'|')
console.log('\n| Profil | Stufe | Tausch | Ende alt | Ende neu | Epochen alt | Epochen neu |')
console.log('|---|---|---|---|---|---|---|')
const result=r=>r.tick+' ('+(r.winner+1)+')'
const epochs=r=>r.players.map(p=>p.end.epochs.slice(1).map(e=>e.tick).join(', ')||'–').join(' / ')
for(const [a,b] of pairs)console.log('|',a.profile,'|',a.difficulty,'|',a.swapped?'ja':'nein','|',result(a),'|',result(b),'|',epochs(a),'|',epochs(b),'|')
