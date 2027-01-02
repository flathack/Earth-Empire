import {atlasSetup} from './atlas-routing.js'
import {globeLobby} from './globe-lobby.js'
import {availableMatches} from './planet-sessions.js'
import {localized,say} from './locale.js'

export function home(sound){
  const $=id=>document.getElementById(id)
  const title=$('home'),lobby=$('lobby'),form=lobby.querySelector('form')
  document.title='Dawn to Orbit · 2027'
  for(const node of title.querySelectorAll('[data-en]'))node.textContent=say(node.textContent,node.dataset.en)
  for(const link of title.querySelectorAll('a'))link.href=localized(link.href)
  const resume=document.createElement('div')
  resume.id='resume-matches'
  title.querySelector('nav').before(resume)
  function refresh(){
    const matches=availableMatches()
    resume.replaceChildren(...matches.map(({room,seed,seat,radius,profile})=>{
      const link=document.createElement('a'),detail=document.createElement('span')
      link.href=localized('/planet.html?seed='+seed+'&radius='+radius+'&profile='+profile+'#match='+room)
      link.textContent=say('Kugelpartie fortsetzen','Resume globe match')
      detail.textContent=say('Spieler ','Player ')+(seat+1)+say(' · Startwert ',' · Seed ')+seed+
        ' · '+radius+' m · '+profile+(matches.length>1?' · '+room.slice(-6):'')
      link.append(detail)
      return link
    }))
  }
  refresh()
  window.addEventListener('pageshow',event=>{if(event.persisted)refresh()})
  title.oncancel=event=>event.preventDefault()
  title.showModal()
  sound.activate(true)
  $('home-options').onclick=()=>$('controls-open').click()
  $('home-lang').textContent=$('language').textContent
  $('home-lang').onclick=()=>$('language').click()
  form.elements.room.value='EE-'+crypto.getRandomValues(new Uint32Array(1))[0].toString(36)
  const join=form.querySelector('button[type=submit]')
  join.textContent=say('Raum öffnen oder beitreten','Host or join room')
  const configureShape=globeLobby(lobby,join)
  form.addEventListener('submit',event=>{
    if(!event.defaultPrevented&&lobby.dataset.mode==='solo'){event.preventDefault();$('solo').click()}
  })
  function configure(button,setup){
    const mode=button.dataset.mode
    lobby.dataset.mode=mode
    configureShape(mode,setup)
    $('lobby-title').textContent=button.textContent
    lobby.showModal()
    lobby.scrollTop=0
    sound.confirm('scroll')
  }
  for(const button of title.querySelectorAll('[data-mode]'))button.onclick=()=>configure(button)
  const setup=atlasSetup()
  if(setup){
    history.replaceState(history.state,'',location.pathname+location.search)
    configure(title.querySelector('[data-mode=solo]'),setup)
  }
  lobby.addEventListener('close',()=>sound.confirm('seal'))
  lobby.addEventListener('change',()=>sound.confirm('seal'))
}
