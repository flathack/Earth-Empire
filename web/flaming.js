import {kernel} from './kernel.js'
import {catalogue} from './army.js'

export const flamingPreset=(profile,preset)=>kernel.flaming_preset(profile==='AoC',preset??0)
export const flamingBow=(p,e)=>p?.flaming===1&&e.type==='soldier'?
  kernel.flaming_object(1,p.epoch,catalogue('AoC').byId.get(e.unit)?.object??0):0

export const flamingHint=lang=>lang==='de'?
  'Brandpfeile · Einfache, Komposit- und Langbogenschützen können in III–VI brennbare Gebäude entzünden. Tempel schützen vor Feuer.':
  'Flaming arrows · Simple, composite and long bowmen can ignite susceptible buildings in ages III–VI. Temples protect against fire.'
