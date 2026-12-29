// Only rendered, locally delivered messages belong here. No chat in game saves.
export function messageHistory(lang,tick){
  const $=id=>document.getElementById(id)
  const open=$('history-open'),dialog=$('message-history'),list=$('history-list')
  const de=lang==='de'
  const title=de?'Bisherige Nachrichten':'Previous messages'
  open.setAttribute('aria-label',title)
  open.title=title+(de?' · Bild auf':' · Page Up')
  $('history-title').textContent=title
  $('history-close').textContent=de?'Schließen':'Close'
  open.onclick=()=>{
    if(open.hidden||dialog.open)return
    dialog.showModal()
    list.focus()
    list.scrollTop=list.scrollHeight
  }
  function append(content,at=tick()){
    const follow=list.scrollHeight-list.scrollTop-list.clientHeight<=2
    const row=document.createElement('li'),time=document.createElement('time')
    const seconds=Math.floor(at/10)
    time.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
    const text=typeof content==='string'?document.createElement('p'):content.cloneNode(true)
    if(typeof content==='string')text.textContent=content
    row.append(time,text)
    list.append(row)
    open.hidden=false
    if(dialog.open&&follow)list.scrollTop=list.scrollHeight
  }
  function clear(){
    dialog.close()
    list.replaceChildren()
    open.hidden=true
  }
  return {append,clear,show:open.onclick}
}
