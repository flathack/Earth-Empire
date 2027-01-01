import {localized,say} from './locale.js'

export function home(sound){
  const $=id=>document.getElementById(id)
  const title=$('home'),lobby=$('lobby'),form=lobby.querySelector('form')
  document.title='Earth Empire · 2027'
  for(const node of title.querySelectorAll('[data-en]'))node.textContent=say(node.textContent,node.dataset.en)
  for(const link of title.querySelectorAll('a'))link.href=localized(link.href)
  title.oncancel=event=>event.preventDefault()
  title.showModal()
  sound.activate(true)
  $('home-options').onclick=()=>$('controls-open').click()
  $('home-lang').textContent=$('language').textContent
  $('home-lang').onclick=()=>$('language').click()
  form.elements.room.value='EE-'+crypto.getRandomValues(new Uint32Array(1))[0].toString(36)
  const join=form.querySelector('button[type=submit]')
  join.textContent=say('Raum öffnen oder beitreten','Host or join room')
  form.addEventListener('submit',event=>{
    if(lobby.dataset.mode==='solo'){event.preventDefault();$('solo').click()}
  })
  for(const button of title.querySelectorAll('[data-mode]'))button.onclick=()=>{
    const mode=button.dataset.mode
    lobby.dataset.mode=mode
    $('lobby-title').textContent=button.textContent
    lobby.showModal()
    lobby.scrollTop=0
    sound.confirm('scroll')
  }
  lobby.addEventListener('close',()=>sound.confirm('seal'))
  lobby.addEventListener('change',()=>sound.confirm('seal'))
}
