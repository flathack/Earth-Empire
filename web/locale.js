// An explicit URL overrides the saved preference without changing it.
const requested=globalThis.location&&new URLSearchParams(location.search).get('lang')
export let language=requested==='en'||requested==='de'?requested:
  globalThis.document&&localStorage.getItem('language')==='en'?'en':'de'
export const say=(de,en)=>language==='en'?en:de
export function localized(path){
  const u=new URL(path,location.href)
  u.searchParams.set('lang',language)
  return u.pathname+u.search+u.hash
}
export function toggleLanguage(){
  language=say('en','de')
  localStorage.setItem('language',language)
  history.replaceState(null,'',localized(location.href))
}
