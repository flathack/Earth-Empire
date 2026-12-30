import {kernel} from './kernel.js'

export function initialStances(teams){
  const packed=teams.reduce((word,team,i)=>word|(team<<(4*i)),0)
  return teams.map((_,owner)=>kernel.diplomacy_initial(teams.length,packed,owner))
}

export function friendly(game,from,to){
  if(from===to)return true
  return game.diplomacy===1?!!(game.stances[from]&(1<<to)):
    !!game.teams&&game.teams[from]===game.teams[to]
}

export function mutual(game,a,b){
  return friendly(game,a,b)&&friendly(game,b,a)
}

export function stanceWords(stances){
  const word=start=>stances.slice(start,start+4).reduce((bits,row,i)=>bits|(row<<(8*i)),0)
  return [word(0),word(4)]
}

export function coalitionWinner(stances,alive){
  return kernel.diplomacy_conquest(stances.length,alive,...stanceWords(stances))
}
