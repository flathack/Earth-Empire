import {mutual} from './diplomacy.js'
import {minimapPoint} from './controls.js'
import {worldSize} from './terrain-rules.js'
import {kernel} from './kernel.js'

// Aiming is local. Show a mark only once the server accepts and echoes it.
export function teamSignals({lang,send,prepare,notice,scene,sound}){
  const button=document.getElementById('flare'),map=document.getElementById('map')
  const label=document.getElementById('flare-note')
  const de=lang==='de'
  button.title=de?'Signal für Verbündete':'Signal allies'
  button.setAttribute('aria-label',button.title)
  let aiming=false,width=0,timer,seat
  function cancel(){
    if(!aiming)return
    aiming=false
    button.setAttribute('aria-pressed','false')
    notice('')
  }
  function hide(){
    cancel()
    button.hidden=label.hidden=true
    clearTimeout(timer)
    scene.clearFlares()
  }
  button.onclick=()=>{
    if(aiming)return cancel()
    prepare()
    aiming=true
    button.setAttribute('aria-pressed','true')
    notice(de?'Welt oder Minikarte anklicken · Esc zum Abbrechen':'Click the world or minimap · Esc to cancel',0)
  }
  function aim(point){
    cancel()
    if(!point||!kernel.flare_allowed(point.x,point.z,width,20))
      return notice(de?'Ziel außerhalb der Karte':'Outside the map')
    send({type:'flare',version:1,x:point.x,z:point.z})
  }
  map.addEventListener('click',event=>{
    if(!aiming)return
    event.stopImmediatePropagation()
    aim(minimapPoint(event,width))
  },true)
  map.addEventListener('contextmenu',event=>{
    if(!aiming)return
    event.preventDefault()
    event.stopImmediatePropagation()
    cancel()
  },true)
  return {cancel,hide,aim,active:()=>aiming,
    sync({game,online,lobby},player){
      seat=player
      if(lobby||game.winner!=null||!game.teams||!game.eligibleRecipients?.some(i=>
        online.includes(i)&&mutual(game,player,i)&&(!game.roles||game.roles[i]==='human'))){
        if(!button.hidden)hide()
        return
      }
      width=worldSize(game.settings)
      button.hidden=false
    },
    receive(m){
      if(button.hidden||m.version!==1)return
      scene.flare(m)
      sound.confirm()
      label.textContent=m.player===seat?(de?'Signal gesendet':'Signal sent'):
        (de?'Signal von Spieler ':'Signal from player ')+(m.player+1)
      label.hidden=false
      clearTimeout(timer)
      timer=setTimeout(()=>{label.hidden=true},4000)
    },
  }
}
