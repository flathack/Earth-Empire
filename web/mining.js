import {kernel} from './kernel.js'

export const siteLimit=(game,owner,berries)=>kernel.harvest_limit(game.harvest??0,
  game.settings?.profile==='AoC',game.players[owner]?.civilization?.preset??0,berries)>>>0

export const advancedMining=(profile,preset)=>kernel.harvest_limit(2,profile==='AoC',preset,false)===7

export const miningHint=lang=>lang==='de'
  ?'Fortgeschrittener Bergbau · Bis zu sieben Bürger je Mine oder Beerenstelle ab Epoche I.'
  :'Advanced Mining · Up to seven citizens per mine or forage patch from epoch I.'
