import {liveModels} from './model-list.mjs'

// Hand gear and mounts are submeshes in the game. Keep them addressable for
// artists working on a shared prop rather than on the whole character.
export function parts(){
  const rows=[],units=liveModels()
  const ref=id=>units.find(r=>r.base===id)
  for(const [id,de] of Object.entries({
    'rock-thrower':'Wurfstein',clubman:'Holzkeule',sampson:'Baumstamm',spearman:'Speer',maceman:'Streitkolben',
    shortsword:'Kurzschwert',longsword:'Langschwert',horseman:'Reiterschwert','royal-cuirassier':'Kürassiersäbel',
    'war-elephant':'Elefantenlanze',knight:'Ritterlanze','spear-cavalry':'Reiterlanze','persian-cavalry':'Reiterwurfspeer',
    viking:'Streitaxt',pikeman:'Pike',halberdier:'Hellebarde',slinger:'Schleuder',bowman:'Einfacher Bogen',
    'composite-bow':'Kompositbogen',longbow:'Langbogen',javelin:'Wurfspeer',crossbow:'Armbrust',
    arquebus:'Arkebuse',musketeer:'Muskete','hand-cannon':'Handkanone',carabineer:'Karabiner',dragoon:'Dragonergewehr',
    'trench-mortar':'Grabenmörser','grenade-launcher':'Granatwerfer','machine-gun':'Maschinengewehr',doughboy:'Gewehr',
    sniper:'Scharfschützengewehr',flamethrower:'Flammenwerfer',bazooka:'Panzerabwehrrohr','heavy-mortar':'Schwerer Mörser',
    stinger:'Flugabwehrrakete',sentinel:'Laserwaffe'
  })){
    const unit=ref(id)
    rows.push({id:'gear-'+id,base:id,de,age:unit.age,epoch:'ab '+unit.epoch.split('–')[0],gear:unit.gear,group:'Handwaffen',source:'web/equipment.js'})
  }
  for(const [id,de] of [['spearman','Rundschild · Messing'],['longsword','Rundschild · Eisen'],['pikeman','Kleiner Schild']]){
    const unit=ref(id)
    rows.push({id:'shield-'+id,base:id,de,shield:true,age:unit.age,epoch:'ab '+unit.epoch.split('–')[0],gear:unit.gear,group:'Schilde',source:'web/equipment.js'})
  }
  for(const [id,de] of [['horseman','Reitpferd'],['war-elephant','Kriegselefant mit Ausrüstung'],['chariot-archer','Gespann mit Streitwagen']]){
    const unit=ref(id)
    rows.push({id:'mount-'+id,base:id,de,age:unit.age,epoch:'ab '+unit.epoch.split('–')[0],mount:true,group:'Reittiere',source:'web/mounts.js'})
  }
  for(const [id,de,source] of [['lodge','Langhaus · Grundgeometrie','web/lodge.glb'],['soldier','Soldat · Leistungstest','tools/bench/soldier.glb'],['village','Flusssiedlung · Godot-Szene','settlement/village.glb']])
    rows.push({id:'glb-'+id,de,group:'GLB-Quellen',epoch:'–',source,glb:true,brief:id==='lodge'?'Grundform für mehrere Gebäude.':'Archiv und Leistungstest. Kein Produktionsauftrag.'})
  return rows
}
