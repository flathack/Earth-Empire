import {epochs} from './epochs.js'

// The server authorizes the profile. This only filters the start-age menu.
export function globeProfile(profile,age,t){
  profile.add(new Option(t('Erweiterung · I–XV','Expansion · I–XV'),'AoC'))
  profile.add(new Option(t('Grundspiel · I–XIV','Base game · I–XIV'),'EE'))
  profile.onchange=()=>{
    const last=profile.value==='EE'?14:15
    const selected=Math.min(last,Number(age.value)||1)
    age.replaceChildren()
    for(let i=1;i<=last;i++)age.add(new Option(i+' · '+t(epochs[i].de,epochs[i].en),i))
    age.value=String(selected)
    age.onchange?.()
  }
  profile.onchange()
}
