import {setupMenuSize} from './controls.js'
import {language,localized,say,toggleLanguage} from './locale.js'

const labels={
  'Oberfläche':'Interface','Neues Szenario':'New scenario',
  'Karteneditor':'Map editor','Karteneditor →':'Map editor →','Kampagnen':'Campaigns',
  'Kampagnen →':'Campaigns →','Lernmissionen und Kampagnen':'Tutorials and campaigns',
  'Neun Reihen für Grundspiel (EE) und Erweiterung (AoC) mit getrennten Spielständen. Jeder Sieg öffnet das nächste Kapitel dieser Reihe.':
    'Nine series for base game (EE) and expansion (AoC) with separate saves. Each victory unlocks the next chapter in that series.',
  'Kapitel starten':'Start chapter','Fortsetzen':'Resume','Gesperrt':'Locked','Erledigt':'Completed','Offen':'Open',
  'Karte mit Startplätzen und Zielgebieten':'Map with starting positions and objectives',
  'Importieren':'Import','Exportieren':'Export','Speichern':'Save','Spielen':'Play',
  'Kartenform':'Map shape','Rechteckige Karte':'Rectangular map','Kugelplanet':'Spherical planet',
  'Auf Karte setzen':'Place on map','Spieler':'Player','Eigener Platz':'Your seat','Rohstoff':'Resource',
  'Kampagnenfolge':'Chapter order','+ Kapitel':'+ Chapter','Entfernen':'Remove',
  'Gelände mit Startplätzen, Gebieten und Objekten':'Terrain with starting positions, areas and objects',
  'Gebiet':'Area','Objekt':'Object','Regel':'Rule','Soldat':'Soldier','Bürger':'Citizen','Baum':'Tree',
  'Beeren':'Berries','Stein':'Stone','Eisen':'Iron','Nahrung':'Food','Holz':'Wood',
  'Zeit erreicht':'Time reached','Eigene Einheiten im Gebiet':'Your units in area','Gebiet ohne Gegner':'Area clear of enemies',
  'Fertige Wohnhäuser':'Completed houses','Nachricht':'Message','Kamerafahrt':'Camera pan',
  'Verstärkung':'Reinforcement','Gegnerischer Soldat':'Enemy soldier','Holz gutschreiben':'Grant wood',
  'Nahrung gutschreiben':'Grant food','Sieg':'Victory','Niederlage':'Defeat',
  'Ungespeichert · Geänderte Kampagnen beginnen in Kapitel 1.':'Unsaved · Edited campaigns start at chapter 1.',
  'Start':'Setup','Gebiete':'Areas','Objekte':'Objects','Regeln':'Rules','Kapitelname':'Chapter title',
  'Ziel im Spiel':'In-game objective','Profil':'Profile','Startepoche':'Starting epoch','Landschaft':'Terrain',
  'Flusswacht':'River Watch','Größe':'Size','Startwert':'Seed','Spieler und Vorräte':'Players and supplies',
  'Für weitere Gebiete und Objekte oben ein Werkzeug wählen und auf die Karte klicken. Die Startlager folgen der Landschaft.':
    'Choose a tool above the map and click to add areas or objects. Starting camps follow the terrain.',
  '10 Takte entsprechen einer Sekunde. Bedingungen gelten ab dem angegebenen Takt. Bei Wiederholung mindestens 10 Takte Abstand wählen.':
    'One second is 10 ticks. Conditions apply from the specified tick. Leave at least 10 ticks between repeats.',
  'Zum Hinzufügen das Werkzeug über der Karte wählen und auf die gewünschte Position klicken.':
    'Select a tool above the map and click the desired position.',
  '+ Regel':'+ Rule','Kennung':'Identifier','Radius in m':'Radius in metres','Typ':'Type',
  'Ab Takt':'Start tick','Anzahl':'Count','Abstand in Takten':'Interval in ticks','Gebiet wählen':'Select area',
  'Erreichte Teilziele':'Completed objectives','Neue Forschungen':'New technologies','Kasernen':'Barracks',
  'Tempel':'Temples','Soldaten':'Soldiers','Hospitäler':'Hospitals','Kornspeicher':'Granaries',
  'Ausgeschaltete Gegner aus der Startliste':'Defeated starting opponents','Bedingung':'Condition',
  'Mindestens':'Minimum','Effekt':'Effect','Teilziel':'Objective','Ziel':'Target','Menge':'Amount',
  'Kapitel aus diesem Entwurf entfernen?':'Remove this chapter from the draft?',
  'Ungespeicherte Änderungen ersetzen?':'Replace unsaved changes?',
  'Im Browser gespeichert.':'Saved in this browser.','Datei zu groß':'File too large',
  'Import geprüft · Zum Übernehmen speichern.':'Import checked · Save to keep the draft.',
  'Lokaler Entwurf ungültig. Beispiel geöffnet.':'Local draft invalid. Opened an example.',
}
export const ui=text=>language==='en'?labels[text]??text:text
export const translated=choices=>Object.fromEntries(Object.entries(choices).map(([k,v])=>[k,ui(v)]))

// Capture static page labels once, before any scenario text enters the DOM.
export function setupPage(onChange){
  setupMenuSize()
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
  const nodes=[],aria=[]
  while(walker.nextNode()){
    const n=walker.currentNode,text=n.data.trim()
    if(Object.hasOwn(labels,text))nodes.push([n,text])
  }
  for(const n of document.querySelectorAll('[aria-label]'))aria.push([n,n.getAttribute('aria-label')])
  const button=document.getElementById('language')
  const title=document.title.split(' · ').at(-1)
  function apply(){
    document.documentElement.lang=language
    document.title='Dawn to Orbit · '+ui(title)
    for(const [n,text] of nodes)n.data=ui(text)
    for(const [n,text] of aria)n.setAttribute('aria-label',ui(text))
    for(const a of document.querySelectorAll('header a'))a.href=localized(a.href)
    button.textContent=say('EN','DE')
    button.setAttribute('aria-label',say('Auf Englisch wechseln','Switch to German'))
  }
  button.onclick=()=>{toggleLanguage();apply();onChange()}
  apply()
}
