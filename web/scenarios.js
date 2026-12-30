import {say} from './locale.js'
import {kernel} from './kernel.js'
import {settingsFor} from './epochs.js'

const encoder=new TextEncoder()
export const rule=fields=>({at:1,period:0,count:1,when:'time',area:'',need:1,
  then:'victory',target:'',value:1,text:'',...fields})
export function template(){
  return {version:1,title:'Am Südufer',objective:'Führe eine Einheit in den goldenen Kreis an der Furt.',
    profile:'EE',age:3,terrain:-1,size:0,seed:0,
    players:[{name:'Uferwache',food:1200,wood:550},{name:'Nordbund',food:900,wood:400}],
    areas:[{id:'Furt',x:0,z:7,r:2.5}],
    objects:[{kind:'soldier',side:0,x:-6.125,z:7.25}],
    rules:[
      rule({then:'message',text:'Die Furt liegt östlich der Vorhut.',count:2,period:150}),
      rule({then:'camera',target:'Furt',at:10}),
      rule({when:'enter',area:'Furt'}),
      rule({at:1800,then:'defeat'}),
    ]}
}
export function example(){
  const second=template()
  Object.assign(second,{title:'Neue Hände',objective:'Bilde im Stadtzentrum einen fünften Bürger aus.',
    objects:[],rules:[rule({when:'citizens',need:5}),rule({then:'defeat',at:1800})]})
  return {version:1,chapters:[template(),second]}
}
export function scenarioSettings(s,terrainVersion=kernel.terrain_version()){
  const map=s.terrain===-1?{}:{mapType:'generated',mapPlayers:2,terrainVersion,terrainKind:s.terrain,mapSize:s.size,seed:s.seed}
  return settingsFor({...map,profile:s.profile,startEpoch:s.age,difficulty:'medium'},'solo',2)
}
function input(data,max=524288){
  const bytes=encoder.encode(JSON.stringify(data))
  const ptr=bytes.length<=max&&kernel.scenario_input(bytes.length)
  if(!ptr)throw new RangeError(say('Szenario zu groß','Scenario too large'))
  new Uint8Array(kernel.memory.buffer,ptr,bytes.length).set(bytes)
}
export function checkScenario(s){
  input(s,6144)
  const code=kernel.scenario_check()
  if(!code)return
  const n=1+code%100
  throw new RangeError(code>=300?say('Regel '+n+' · Bedingung, Effekt oder Gebietsverweis ungültig',
      'Rule '+n+' · Invalid condition, effect or area reference'):
    code>=200?say('Objekt '+n+' · Typ, Spieler oder Position ungültig oder belegt',
      'Object '+n+' · Invalid type, player or position, or position occupied'):
    code>=100?say('Gebiet '+n+' · Kennung, Mittelpunkt oder Radius ungültig',
      'Area '+n+' · Invalid identifier, centre or radius'):
    code===3?say('Eine Siegbedingung fehlt','A victory condition is required'):
    code===2?say('Gelände ungültig','Invalid terrain'):
    say('Szenarioformat, Spieler oder Epoche ungültig','Invalid scenario format, player or epoch'))
}
export function checkCampaign(pack){
  if(pack?.version!==1||!Array.isArray(pack.chapters)||!pack.chapters.length||pack.chapters.length>12||
     Object.keys(pack).length!==2)throw new RangeError(say('Kampagne mit 1 bis 12 Kapiteln erwartet','Expected a campaign with 1 to 12 chapters'))
  for(const [i,s] of pack.chapters.entries()){
    try{checkScenario(s)}catch(e){throw new RangeError(say('Kapitel ','Chapter ')+(i+1)+' · '+e.message)}
  }
  return pack
}
export function scenarioEvents(script,frame){
  input([script,frame])
  const bits=kernel.scenario_events()
  if(bits<0)throw new RangeError('Ungültiger Szenariostand')
  return bits
}
