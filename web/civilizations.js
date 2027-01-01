import {kernel} from './kernel.js'

// Stable bit positions in earth_sim::civilization v1 through v20. Display text is local.
export const bonuses=[
  ['forage','Jagen und Sammeln','Hunting and gathering'],
  ['wood','Holzfällen','Wood cutting'],
  ['stone','Steinabbau','Stone mining'],
  ['gold','Goldabbau','Gold mining'],
  ['iron','Eisenabbau','Iron mining'],
  ['farm','Feldarbeit','Farming'],
  ['attack','Bürgerangriff','Citizen attack'],
  ['time','Ausbildungszeit','Training time'],
  ['price','Ausbildungskosten','Training costs'],
  ['health','Lebenspunkte','Hit points'],
  ['population','Bevölkerung','Population limit'],
  ['speed','Bewegungstempo','Movement speed'],
  ['archerTime','Schützen-Ausbildungszeit','Archer training time'],
  ['archerCost','Schützen-Ausbildungskosten','Archer training costs'],
  ['archerSpeed','Schützentempo','Archer movement speed'],
  ['archerAttack','Schützenangriff','Archer attack'],
  ['archerRange','Schützenreichweite','Archer range'],
  ['archerHealth','Schützen-Lebenspunkte','Archer hit points'],
  ['archerArmor','Schützenrüstung','Archer armor'],
  ['mountedTime','Reiter-Ausbildungszeit','Mounted training time'],
  ['mountedCost','Reiter-Ausbildungskosten','Mounted training costs'],
  ['mountedSpeed','Reitertempo','Mounted movement speed'],
  ['mountedAttack','Reiterangriff','Mounted attack'],
  ['mountedRange','Reiterreichweite','Mounted range'],
  ['mountedHealth','Reiter-Lebenspunkte','Mounted hit points'],
  ['mountedArmor','Reiterrüstung','Mounted armor'],
  ['infantryTime','Infanterie-Ausbildungszeit','Infantry training time'],
  ['infantryCost','Infanterie-Ausbildungskosten','Infantry training costs'],
  ['infantrySpeed','Infanterietempo','Infantry movement speed'],
  ['infantryAttack','Infanterieangriff','Infantry attack'],
  ['infantryRange','Infanteriereichweite','Infantry range'],
  ['infantryHealth','Infanterie-Lebenspunkte','Infantry hit points'],
  ['infantryArmor','Infanterierüstung','Infantry armor'],
  ['swordTime','Schwert-Ausbildungszeit','Sword training time'],
  ['swordCost','Schwert-Ausbildungskosten','Sword training costs'],
  ['swordSpeed','Schwerttempo','Sword movement speed'],
  ['swordAttack','Schwertangriff','Sword attack'],
  ['swordHealth','Schwert-Lebenspunkte','Sword hit points'],
  ['swordArmor','Schwertrüstung','Sword armor'],
  ['spearTime','Speer-Ausbildungszeit','Spear training time'],
  ['spearCost','Speer-Ausbildungskosten','Spear training costs'],
  ['spearSpeed','Speertempo','Spear movement speed'],
  ['spearAttack','Speerangriff','Spear attack'],
  ['spearHealth','Speer-Lebenspunkte','Spear hit points'],
  ['spearArmor','Speerrüstung','Spear armor'],
  ['siegeTime','Belagerung · Ausbildungszeit','Siege · training time'],
  ['siegeCost','Belagerung · Ausbildungskosten','Siege · training costs'],
  ['siegeSpeed','Belagerung · Tempo','Siege · movement speed'],
  ['siegeAttack','Belagerung · Angriff','Siege · attack'],
  ['siegeRange','Belagerung · Reichweite','Siege · range'],
  ['siegeHealth','Belagerung · Lebenspunkte','Siege · hit points'],
  ['siegeArmor','Belagerung · Rüstung','Siege · armor'],
  ['fieldTime','Feldgeschütze · Ausbildungszeit','Field guns · training time'],
  ['fieldCost','Feldgeschütze · Ausbildungskosten','Field guns · training costs'],
  ['fieldSpeed','Feldgeschütze · Tempo','Field guns · movement speed'],
  ['fieldAttack','Feldgeschütze · Angriff','Field guns · attack'],
  ['fieldRange','Feldgeschütze · Reichweite','Field guns · range'],
  ['fieldHealth','Feldgeschütze · Lebenspunkte','Field guns · hit points'],
  ['fieldArmor','Feldgeschütze · Rüstung','Field guns · armor'],
  ['priestTime','Priester · Ausbildungszeit','Priest · training time'],
  ['priestCost','Priester · Ausbildungskosten','Priest · training costs'],
  ['priestSpeed','Priester · Tempo','Priest · movement speed'],
  ['priestRange','Priester · Reichweite','Priest · range'],
  ['priestHealth','Priester · Lebenspunkte','Priest · hit points'],
  ['prophetTime','Prophet · Ausbildungszeit','Prophet · training time'],
  ['prophetCost','Prophet · Ausbildungskosten','Prophet · training costs'],
  ['prophetSpeed','Prophet · Tempo','Prophet · movement speed'],
  ['prophetRange','Prophet · Reichweite','Prophet · range'],
  ['prophetHealth','Prophet · Lebenspunkte','Prophet · hit points'],
  ['fishing','Fischfang','Fishing'],
  ['resistance','Bekehrungswiderstand','Conversion resistance'],
  ['mountain','Bergkampf','Mountain combat'],
  ['frigateTime','Fregatten · Bauzeit','Frigate build time'],
  ['frigateCost','Fregatten · Baukosten','Frigate build costs'],
  ['frigateSpeed','Fregatten · Tempo','Frigate speed'],
  ['frigateAttack','Fregatten · Angriff','Frigate attack'],
  ['frigateRange','Fregatten · Reichweite','Frigate range'],
  ['frigateHealth','Fregatten · Lebenspunkte','Frigate hit points'],
  ['ferryTime','Transporter · Bauzeit','Transport build time'],
  ['ferryCost','Transporter · Baukosten','Transport build costs'],
  ['ferrySpeed','Transporter · Tempo','Transport speed'],
  ['ferryHealth','Transporter · Lebenspunkte','Transport hit points'],
  ['towerAttack','Turmangriff','Tower attack'],
  ['towerRange','Turmreichweite','Tower range'],
  ['buildingHealth','Gebäude · Lebenspunkte','Building hit points'],
  ['buildingTime','Gebäude · Bauzeit','Building time'],
  ['buildingCost','Gebäude · Baukosten','Building costs'],
  ['citizenRange','Bürgerreichweite','Citizen range'],
  ['swordRiderTime','Schwertreiter und Elefanten · Ausbildungszeit','Sword cavalry and elephants · training time'],
  ['swordRiderCost','Schwertreiter und Elefanten · Ausbildungskosten','Sword cavalry and elephants · training costs'],
  ['swordRiderSpeed','Schwertreiter und Elefanten · Tempo','Sword cavalry and elephants · speed'],
  ['swordRiderAttack','Schwertreiter und Elefanten · Angriff','Sword cavalry and elephants · attack'],
  ['swordRiderHealth','Schwertreiter und Elefanten · Lebenspunkte','Sword cavalry and elephants · hit points'],
  ['swordRiderArmor','Schwertreiter und Elefanten · Rüstung','Sword cavalry and elephants · armor'],
  ['spearRiderTime','Speerreiter · Ausbildungszeit','Spear cavalry · training time'],
  ['spearRiderCost','Speerreiter · Ausbildungskosten','Spear cavalry · training costs'],
  ['spearRiderSpeed','Speerreiter · Tempo','Spear cavalry · speed'],
  ['spearRiderAttack','Speerreiter · Angriff','Spear cavalry · attack'],
  ['spearRiderHealth','Speerreiter · Lebenspunkte','Spear cavalry · hit points'],
  ['spearRiderArmor','Speerreiter · Rüstung','Spear cavalry · armor'],
].map(([key,de,en],id)=>({key,de,en,id,percent:kernel.civ_percent(id),discount:[7,8,12,13,19,20,26,27,33,34,39,40,45,46,52,53,59,60,64,65,72,73,78,79,85,86,88,89,94,95].includes(id)}))

export const presets={
  EE:[
    ['Auenbund · Ägypter','Floodplain League · Egyptians'],
    ['Bergstädte · Inka','Mountain Cities · Inca'],
    ['Uferwache · Römer','River Guard · Romans'],
    ['Waldtäler · Kelten','Wooded Valleys · Celts'],
    ['Erzgebirge · Hethiter','Ore Mountains · Hittites'],
    ['Kalkhügel · Griechen','Limestone Hills · Greeks'],
    ['Seentäler · Maya','Lake Valleys · Maya'],
    ['Nadelwälder · Finnen','Pine Forests · Finns'],
    ['Goldene Ebene · Perser','Golden Plain · Persians'],
    ['Flussinseln · Khmer','River Islands · Khmer'],
    ['Bernsteinküste · Prußen','Amber Coast · Old Prussians'],
    ['Steintal · Nabatäer','Stone Valley · Nabataeans'],
    ['Felsenland · Armenier','Rock Country · Armenians'],
    ['Waldsiedlungen · Haudenosaunee','Forest Settlements · Haudenosaunee'],
    ['Weinberge · Etrusker','Vineyards · Etruscans'],
    ['Weideland · Mongolen','Pasturelands · Mongols'],
    ['Tannenhain · Japaner','Fir Grove · Japanese'],
    ['Nordwald · Nordleute','Northern Forest · Norse'],
    ['Goldküste · Akan','Gold Coast · Akan'],
    ['Eisenhügel · Kuschiten','Iron Hills · Kushites'],
    ['Kornkammer · Sumerer','Breadbasket · Sumerians'],
  ],
  AoC:[
    ['Hochland · Äthiopier','Highlands · Ethiopians'],
    ['Eisenhafen · Koreaner','Iron Harbour · Koreans'],
    ['Küstenbund · Phönizier','Coastal League · Phoenicians'],
    ['Nördliche Seen · Schweden','Northern Lakes · Swedes'],
    ['Südhang · Georgier','Southern Slopes · Georgians'],
    ['Buchenland · Franken','Beechlands · Franks'],
    ['Sonnental · Chinesen','Sun Valley · Chinese'],
    ['Hügelland · Zapoteken','Hill Country · Zapotecs'],
    ['Basaltplateau · Azteken','Basalt Plateau · Aztecs'],
    ['Kupferküste · Minoer','Copper Coast · Minoans'],
    ['Westufer · Karthager','Western Shore · Carthaginians'],
    ['Hochwald · Slawen','High Forest · Slavs'],
    ['Grüne Hügel · Britonen','Green Hills · Britons'],
    ['Eichental · Sachsen','Oak Valley · Saxons'],
    ['Mühlental · Babylonier','Mill Valley · Babylonians'],
    ['Grenzmark · Skythen','Frontier · Scythians'],
    ['Seenbund · Muisca','Lake League · Muisca'],
    ['Inselstädte · Polynesier','Island Cities · Polynesians'],
    ['Freihäfen · Suaheli','Free Ports · Swahili'],
    ['Handelsbund · Malier','Trading League · Malians'],
    ['Steilküste · Portugiesen','Cliff Coast · Portuguese'],
    ['Bergpässe · Tibeter','Mountain Passes · Tibetans'],
    ['Flussdelta · Bengalen','River Delta · Bengalis'],
    ['Kastilien · Spanier','Castile · Spanish'],
  ],
}
// v1–7 use one number. v8–10 store two and v11–19 use three words. v20 adds a fourth for bits 96–99.
// Normalize only editor changes, never untrusted network or saved choices.
export const lowWord=mask=>Array.isArray(mask)?mask[0]:mask
export const highWord=mask=>Array.isArray(mask)?mask[1]:0
export const thirdWord=mask=>Array.isArray(mask)?mask[2]??0:0
export const fourthWord=mask=>Array.isArray(mask)?mask[3]??0:0
export const hasBonus=(mask,id)=>!!((id<32?lowWord(mask):id<64?highWord(mask):id<96?thirdWord(mask):fourthWord(mask))&(1<<(id%32)))
export function toggleBonus(mask,id){
  const words=[lowWord(mask),highWord(mask),thirdWord(mask),fourthWord(mask)]
  const index=Math.floor(id/32)
  words[index]=(words[index]^(1<<(id%32)))>>>0
  if(words[3])return words
  if(words[2]||words[1]>=2**27)return words.slice(0,3)
  return words[1]||words[0]>=2**26?words.slice(0,2):words[0]
}
const unsigned=n=>Number.isInteger(n)&&n>=0&&n<2**32
function validMask(mask){
  if(!Array.isArray(mask))return unsigned(mask)&&mask<2**26
  if(!unsigned(mask[0])||!unsigned(mask[1]))return false
  if(mask.length===4)return unsigned(mask[2])&&unsigned(mask[3])&&mask[3]>0&&mask[3]<2**(bonuses.length-96)
  if(mask.length===3)return unsigned(mask[2])&&(mask[2]!==0||mask[1]>=2**27)
  return mask.length===2&&mask[1]<2**27&&(mask[1]!==0||mask[0]>=2**26)
}
export function choiceVersion(mask){
  if(!validMask(mask))return 0
  if(!Array.isArray(mask))return kernel.civ_choice_version(mask)
  if(mask.length===4||mask[2]>=2**24)return 20
  if(mask.length===3)return mask[2]>=8388608?19:mask[2]>=2097152?18:mask[2]>=1048576?17:mask[2]>=262144?16:mask[2]>=16384?15:mask[2]>=256?14:mask[2]>=64?13:mask[2]>=32?12:11
  return mask[1]>=8192?10:mask[1]>=2?9:8
}
export const points=mask=>validMask(mask)?kernel.civ_points_full(lowWord(mask),highWord(mask),thirdWord(mask),fourthWord(mask)):-1
export const troopStat=(mask,object,stat,base)=>kernel.civ_troop_stat_full(lowWord(mask),highWord(mask),thirdWord(mask),fourthWord(mask),object,stat,base)
export const budget=kernel.civ_budget()
export function presetChoice(profile,preset){
  const words=[0,1,2].map(i=>kernel.civ_preset_word(profile==='AoC',preset,i)>>>0)
  const mask=words[2]?words:words[0]
  return {version:choiceVersion(mask),profile,preset,mask}
}
function wellFormed(profile,choice){
  if(!choice||Array.isArray(choice)||typeof choice!=='object'||Object.keys(choice).length!==4||
    choice.profile!==profile||!Object.hasOwn(presets,choice.profile)||
    !Number.isInteger(choice.preset)||choice.preset<0||choice.preset>presets[choice.profile].length||
    !validMask(choice.mask)||choice.mask===0)return false
  return choice.version===choiceVersion(choice.mask)
}
export function soloMode(profile,picks){
  if(!Array.isArray(picks)||picks.length!==2)return null
  const [a,b]=picks
  if(!wellFormed(profile,a)||!wellFormed(profile,b))return null
  if(a.version>=11||b.version>=11){
    const settings={profile,civilizations:a.preset?'preset':'custom'}
    return validChoice(settings,a)&&validChoice(settings,b)?settings.civilizations:null
  }
  return [null,'preset','custom'][kernel.civ_duel_words(profile==='AoC',a.preset,lowWord(a.mask),highWord(a.mask),b.preset,lowWord(b.mask),highWord(b.mask))]
}
export function validChoice(settings,choice){
  const mode=['','preset','custom'].indexOf(settings?.civilizations)
  if(mode<=0||!wellFormed(settings.profile,choice))return false
  if(mode===1&&choice.version>=11)
    return choice.mask.length===3&&!!kernel.civ_extended_preset(settings.profile==='AoC',choice.preset,...choice.mask)
  if(choice.version===20)return !!kernel.civ_valid_full(mode,choice.preset,lowWord(choice.mask),highWord(choice.mask),thirdWord(choice.mask),fourthWord(choice.mask))
  if(choice.version>=11)return !!kernel.civ_valid_extended(mode,choice.preset,...choice.mask)
  return !!kernel.civ_valid_words(mode,choice.profile==='AoC',choice.preset,lowWord(choice.mask),highWord(choice.mask))
}
const ids=new Map(bonuses.map(b=>[b.key,b.id]))
export function modified(player,key,value){
  if(!player?.civilization||!ids.has(key))return value
  return kernel.civ_value(lowWord(player.civilization.mask),ids.get(key),value)
}
export function civilianTraining(p,kind){
  const boat=kind==='boat'
  const ticks=modified(p,'time',boat?kernel.boat_ticks():kernel.basic_training_ticks(true))
  const price=boat?{wood:modified(p,'price',kernel.boat_wood())}:{food:modified(p,'price',50)}
  return {price,ticks}
}

// Keep catalogue entries immutable. Both the HUD and the server request
// this quote only for recruitment, never for upgrading a line.
export function troopTraining(p,unit){
  if(!(p?.civilization?.version>=3))return unit
  const {mask}=p.civilization
  const quote=(n,time)=>kernel.civ_troop_training_full(lowWord(mask),highWord(mask),thirdWord(mask),fourthWord(mask),unit.object,time,n)
  return {ticks:quote(unit.ticks,true),
    price:Object.fromEntries(Object.entries(unit.price).map(([k,n])=>[k,quote(n,false)]))}
}

function templeValue(p,type,slot,base){
  const mask=p?.civilization?.mask
  return kernel.civ_faith(highWord(mask),thirdWord(mask),type==='prophet',slot,base)
}
export function faithStat(p,type,stat,base){
  return templeValue(p,type,stat===1?4:stat,base)
}
export function faithTraining(p,type,unit){
  if(!(p?.civilization?.version>=11))return unit
  const ticks=templeValue(p,type,0,unit.ticks)
  const price=Object.fromEntries(Object.entries(unit.price).map(([k,n])=>[k,templeValue(p,type,1,n)]))
  return {ticks,price}
}

export const conversionDelay=p=>kernel.civ_conversion_delay(thirdWord(p?.civilization?.mask))

export const citizenRange=p=>kernel.civ_citizen_range(thirdWord(p?.civilization?.mask))
