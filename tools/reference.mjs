import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {isDeepStrictEqual} from 'node:util'
import {pathToFileURL} from 'node:url'
import {interval} from '../src/saves.js'
import {kernel} from '../web/kernel.js'
import {createGame} from '../src/sim.js'
import {recordFrom,replayCursor,rules} from '../src/replay.js'
import {updateVision} from '../src/visibility.js'
import suite from '../tests/fixtures/river-v1.json' with {type:'json'}

export function firstDifference(expected,actual,until){
  if(expected===null)return 'offen'
  // Rows store changes. Compare the effective values at every transition,
  // including early, late and entirely missing events.
  let a=0,b=0
  for(let tick=0;tick<=until;tick++){
    if(expected[a+1]?.[0]===tick)a++
    if(actual[b+1]?.[0]===tick)b++
    const want=expected[a].slice(1),got=actual[b].slice(1)
    if(!isDeepStrictEqual(want,got))return {tick,want,got}
  }
  return null
}

function sample(game,fields){
  return fields.map(field=>{
    if(/^hp\d+$/.test(field))return game.entities.find(e=>e.id===Number(field.slice(2)))?.hp??0
    const value=game.players[0][field]
    if(!Number.isFinite(value))throw Error('Unknown field '+field)
    return value
  })
}

function run(profile,test,volley){
  const game=createGame(suite.players,{...suite.settings,profile})
  if(!volley)delete game.volley
  const log=recordFrom(game,updateVision(game))
  log.orders=test.orders
  const seek=replayCursor(log)
  const rows=[]
  let last
  for(let tick=0;tick<=test.until;tick++){
    const current=sample(seek(tick).game,test.fields)
    if(!isDeepStrictEqual(current,last))rows.push([tick,...current])
    last=current
  }
  return rows
}

export function measure(volley=true){
  if(suite.format!==1||suite.rules!==rules||suite.tickMs!==interval||suite.mode!=='multiplayer')
    throw Error('Unsupported measurement version or mode')
  const {generate,rows_ptr,memory}=kernel
  const n=generate(suite.players,0,0)
  const map=new Float64Array(memory.buffer,rows_ptr(),n)
  if(suite.settings.mapType!=='river'||map[0]!==suite.mapAbi||map[3]!==suite.players)
    throw Error('Unsupported map or ABI')
  return suite.profiles.flatMap(profile=>suite.cases.map(test=>{
    const seq=Array(suite.players).fill(0)
    let previous=0
    for(const {tick,player,seq:n} of test.orders){
      if(!Number.isInteger(player)||player<0||player>=seq.length||!Number.isInteger(tick)||tick<previous||tick>test.until||n!==++seq[player])
        throw Error('Invalid input sequence in '+test.id)
      previous=tick
    }
    const expected=volley&&test.volley?test.volley:test.scenario
    for(const rows of [expected,test.reference[profile]]){
      if(rows===null&&test.scenario!==null)continue
      if(rows[0]?.[0]!==0||rows.some(([tick,...values],i)=>!Number.isInteger(tick)||tick>test.until||
        (i>0&&tick<=rows[i-1][0])||values.length!==test.fields.length||!values.every(Number.isFinite)))
        throw Error('Invalid measurements in '+test.id)
    }
    const runs=Array.from({length:3},()=>run(profile,test,volley))
    const reference=test.reference[profile]
    const compare=expected=>expected===null?'offen':runs.flatMap((rows,index)=>{
      const diff=firstDifference(expected,rows,test.until)
      return diff?[{run:index+1,...diff}]:[]
    }).sort((a,b)=>a.tick-b.tick)[0]??null
    const events=runs.map(rows=>rows.at(-1)[0])
    return {profile,case:test.id,fields:test.fields,volley,expected,actual:runs,first:compare(expected),
      reference,referenceDifference:compare(reference),
      lastChangeTicks:events,spreadMs:(Math.max(...events)-Math.min(...events))*suite.tickMs}
  }))
}

// Keep recorded observations separate from the project baselines. Pin the
// complete plan so a changed command or column order cannot reuse stale data.
export function observationTemplate(){
  const {rules,mapAbi,players,mode,settings,tickMs}=suite
  const cases=suite.cases.map(({id,until,orders,fields})=>({id,until,orders,fields}))
  return {format:1,plan:structuredClone({rules,mapAbi,players,mode,settings,tickMs,cases}),
    observations:suite.profiles.flatMap(profile=>cases.map(({id})=>({
      profile,case:id,version:null,speed:null,resolutionMs:null,source:null,runs:[]
    })))}
}

export function compareObservations(input,results){
  const template=observationTemplate()
  if(input?.format!==template.format||!isDeepStrictEqual(input.plan,template.plan)||
    !Array.isArray(input.observations))throw Error('Unsupported observation format or plan')
  const pending=new Set(input.observations)
  const comparisons=results.map(result=>{
    const matches=input.observations.filter(o=>o?.profile===result.profile&&o.case===result.case)
    const label=result.profile+' '+result.case
    if(matches.length!==1)throw Error('Expected one observation entry for '+label)
    const [entry]=matches
    pending.delete(entry)
    const {profile,version,speed,resolutionMs,source,runs}=entry
    if(!Array.isArray(runs))throw Error('Invalid runs for '+label)
    if(!runs.length)return {profile,case:result.case,first:'offen',spreadMs:null}
    if(![version,speed,source].every(v=>typeof v==='string'&&v.trim())||
      !Number.isFinite(resolutionMs)||resolutionMs<=0||resolutionMs>suite.tickMs)
      throw Error('Missing provenance or insufficient resolution for '+label)
    const {until,fields}=suite.cases.find(test=>test.id===result.case)
    let first=null
    const lastChangeTicks=runs.map((run,i)=>{
      const rows=run?.rows
      if(run?.until!==until||!Array.isArray(rows)||rows[0]?.[0]!==0||
        rows.some((row,j)=>!Array.isArray(row)||row.length!==fields.length+1||
          !row.every(Number.isFinite)||!Number.isInteger(row[0])||row[0]>until||
          j>0&&(row[0]<=rows[j-1][0]||isDeepStrictEqual(row.slice(1),rows[j-1].slice(1)))))
        throw Error('Invalid observation for '+label+' run '+(i+1))
      result.actual.forEach((actual,j)=>{
        const diff=firstDifference(rows,actual,until)
        if(diff&&(!first||diff.tick<first.tick))first={observation:i+1,run:j+1,...diff}
      })
      return rows.at(-1)[0]
    })
    const spreadMs=runs.length<2?null:(Math.max(...lastChangeTicks)-Math.min(...lastChangeTicks))*suite.tickMs
    return {...entry,first,lastChangeTicks,spreadMs}
  })
  if(pending.size)throw Error('Unknown observation entry')
  return comparisons
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2)
  if(args.length===1&&args[0]==='--template'){
    console.log(JSON.stringify(observationTemplate(),null,2))
  }else{
    const legacy=args[0]==='--legacy'
    if(legacy)args.shift()
    if(args.length&&(args.length!==2||args[0]!=='--observations'||args[1].startsWith('--')))
      throw Error('Usage: reference.mjs --template | [--legacy] [--observations file]')
    const results=measure(!legacy)
    const observations=args.length?compareObservations(JSON.parse(readFileSync(args[1],'utf8')),results):undefined
    const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
    console.log(JSON.stringify({revision,suite,results,observations},null,2))
    if(results.some(r=>r.first||r.referenceDifference?.tick!==undefined)||
      observations?.some(o=>o.first?.tick!==undefined))process.exitCode=1
  }
}
