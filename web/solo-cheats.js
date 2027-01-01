// Display only state confirmed by the server, including after a reconnect.
export function soloCheats(send){
  const box=document.getElementById('solo-cheats')
  const t=(de,en)=>document.documentElement.lang==='en'?en:de
  const summary=document.createElement('summary')
  const hint=document.createElement('p')
  hint.textContent=t('Schnellbau stellt Gebäude bei Ankunft eines Arbeiters fertig. Baukosten bleiben gleich.',
    'Fast build finishes construction when a worker arrives. Costs stay the same.')
  function button(kind){
    const b=document.createElement('button')
    b.type='button'
    b.onclick=()=>send(kind)
    return b
  }
  const fast=button('FastBuild'),stock=button('Resources')
  stock.textContent=t('+5.000 je Rohstoff','+5,000 of each resource')
  box.replaceChildren(summary,fast,stock,hint)
  box.hidden=true
  let last
  return (allowed,value)=>{
    box.hidden=!allowed
    if(!allowed||last===String(value))return
    last=String(value)
    summary.textContent='Cheats'+(value?t(' · Schnellbau aktiv',' · Fast build active'):
      value===false?t(' · verwendet',' · used'):'')
    fast.textContent=t('Schnellbau ','Fast build ')+(value?t('an','on'):t('aus','off'))
    fast.setAttribute('aria-pressed',String(!!value))
  }
}
