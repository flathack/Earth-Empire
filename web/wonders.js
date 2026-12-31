export const arenaAspect=.81
export const wonderRevision=n=>n===1||n===2
export const arenaVersion=(type,revision)=>type==='colosseum'&&revision===2?2:undefined
// Combat catalogue object IDs, shared by both profiles. Construction IDs differ.
export const wonders={
  babel:[275,'gold','Turm zu Babel','Tower of Babylon','Gruppenbekehrung','Group conversion'],
  ishtar:[266,'iron','Ischtar-Tor','Ishtar Gate','Stärkere Befestigungen','Stronger fortifications'],
  zeus:[245,'iron','Zeustempel','Temple of Zeus','Regeneration','Regeneration'],
  alexandria:[658,'gold','Bibliothek von Alexandria','Library of Alexandria','Feindliche Gebäude aufdecken','Reveal enemy buildings'],
  pharos:[59,'iron','Leuchtturm von Pharos','Pharos Lighthouse','Sicht auf nahe Gewässer','Reveal nearby waters'],
  colosseum:[58,'gold','Kolosseum','Colosseum','Bevölkerung umverteilen','Shift population limits'],
}
export const isWonder=type=>Object.hasOwn(wonders,type)
export const wonderTypes=Object.keys(wonders)
