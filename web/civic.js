import {kernel} from './kernel.js'

// Stable order of the four earth-sim stages. The Rust catalogue owns
// thresholds, base health, marginal rates and promotion links.
const types=['settlement','town','capital','granary']
export const civic=Object.fromEntries(types.map((type,index)=>{
  const [object,min,max,hp,rate]=[0,1,2,3,4].map(field=>kernel.civic_field(index,field))
  return [type,{object,min,max,hp,rate}]
}))
for(const [index,type] of types.entries()){
  const next=kernel.civic_field(index,5)
  if(next)civic[type].next=types.find(name=>civic[name].object===next)
}

export const isTown=type=>type==='town'||type==='capital'
export const isDepot=type=>type==='settlement'||isTown(type)
export const staffCount=site=>site.staff??civic[site.type].min
export function marginalBonus(site){
  return kernel.civic_bonus(civic[site.type].object,staffCount(site))
}

export const expansionist=(profile,preset,revision)=>kernel.civic_foundation(revision??0,
  profile==='AoC',preset??0)===civic.town.object

export function foundation(game,owner){
  return expansionist(game.settings?.profile,game.players[owner]?.civilization?.preset,game.construction)
    ?'town':'settlement'
}

export const expansionHint=lang=>lang==='de'
  ?'Expansionismus · Bürger bauen ab Epoche I direkt ein Stadtzentrum statt einer Siedlung.'
  :'Expansionism · Citizens build a town center instead of a settlement from epoch I.'

export const surveyRadius=(profile,preset,epoch,stage,revision=1)=>
  kernel.civic_survey(revision,profile==='AoC',preset??0,epoch,civic[stage]?.object??0)
export const explorationPreset=(profile,preset)=>surveyRadius(profile,preset,6,'town')>0
export const explorationHint=lang=>lang==='de'
  ?'Erkundung · In Epoche VI–X deckt jeder Aufstieg zum Stadtzentrum oder zur Hauptstadt einmalig Gelände im Umkreis von 50 m auf. Gegner bleiben verborgen.'
  :'Exploration · In epochs VI–X, each promotion to town center or capital charts terrain within 50 m once. Enemies stay hidden.'
