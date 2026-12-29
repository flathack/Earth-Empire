import {language} from './locale.js'
import {example} from './scenarios.js'

// Display strings only. Keep the German scenario that was saved or sent to
// the server intact, including area keys used to resolve triggers.
const baseSchoolEn=[
  ['A place at the hearth','Click Citizen in the town centre. Training costs 50 food.'],
  ['The yellow circle','Drag a box around the soldiers with the left mouse button. Right-click inside the circle to send them there.'],
  ['Firewood','Select citizens and right-click a tree. The wood counts once they return to the town centre.'],
  ['Travel provisions','Select all four citizens and right-click the berry bush near the town.'],
  ['Under one roof','Select citizens, click House and place it on open ground. The preview shows obstacles.'],
  ['Tools','Choose Hand axe in the town centre. Hover over the offer to see what it does.'],
  ['A second rank','Train two more soldiers at the barracks. Send two units to the meeting point together.'],
  ['Market day','Order both soldiers to attack by right-clicking the red intruder. Build a granary and train a citizen.'],
]

const books={
  schule:['River School','Basics','From your first order to defending a market town.','Ford apprentices','Far bank',baseSchoolEn],
  inseln:['Scribes of the Aegean','Antiquity','Eight islands have lost their shipping records. Only the clay tablets of a young scribe remain legible.','Island council','Corsairs',[
    ['The blank tablet','One mark for every basket. The ferryman expects his first copy by sunset.'],
    ['Cedar Bay','The carpenter has ordered wood. His apprentice is still waiting for the council to give him work.'],
    ['Shelter for guests','Two families have lost their boats. The children watch the beach for their parents.'],
    ['The harbour seal','Keep grain dry and test new tools to earn the seal of the harbour.'],
    ['Smoke off the coast','Smoke rises from the beacon. A corsair has slipped past the first post.'],
    ['The quiet sanctuary','The temple held the old measures. Bring in the first harvest and rebuild the hall.'],
    ['The missing watch','The last ferry arrives after dark. Set up a second watch and occupy the landing.'],
    ['The eighth copy','One last tablet lies in the dust. Secure the workshop and take its knowledge to the new sanctuary.'],
  ]],
  weber:['Cloth of the Market Towns','Medieval England','A weaver carries an unfinished bolt of cloth from market to market. Each town has a part to play.','Weavers’ guild','Highwaymen',[
    ['The first spool','The spinning wheels need two more hands. Serve a hot meal before the first shift.'],
    ['Timber for the loom','The heavy frame fits through no gate. Carry the beams to the meeting point outside.'],
    ['The full granary','The guild needs storage and a place to sleep between the workshop and the market.'],
    ['On the causeway','A wagon is stuck. Clear the road and signal from the end of the causeway.'],
    ['The blue ribbon','The dye washes out. The master weaver asks for time to experiment and two assistants.'],
    ['The infirmary','Three carters have fallen ill. Build an infirmary and set aside fresh food.'],
    ['A letter of safe conduct','The guild will pay for an escort. Three travellers must gather at the milestone.'],
    ['Closing time','The last bolt arrives. Stop the thieves and make room for the traders.'],
  ]],
  salz:['Salt for the Baltic','Hanseatic era','A skipper searches for an open port in winter. His salt will preserve the supplies of coastal villages.','Coastal league','Raiders',[
    ['The shallow anchorage','The ship lies beyond the sandbank. Send two people with supplies to the landing.'],
    ['The barrel store','A hoop has broken. The new storehouse has room for a workbench.'],
    ['Night at the tollhouse','Raiders have opened the barrier. Guard both sides of the crossing.'],
    ['By the oven','The bakery will work until dawn. The crew will sleep in two new houses.'],
    ['A warm place','The ship’s surgeon wants to stay ashore. Set up a ward and hire an assistant.'],
    ['The ice-free channel','A fisherman has found open water. Check his gear and send an escort to meet him.'],
    ['The last sack','Nearly all the salt is gone. Now tend to the stores and the sick.'],
  ]],
  pass:['Messengers of the Andes','Precolonial era','Runners carry news over a mountain pass between distant valleys. A storm cuts their route.','Relay runners','Looters',[
    ['Before the climb','The first runner needs relief. The next relay waits around the bend.'],
    ['Dry ground','Rain reaches the terraces. Save enough food for the farms above.'],
    ['The broken rope','The porters need help at the bridge. Try a new joint for the supports.'],
    ['Along the cliff','Someone has intercepted the runners. Reopen the trail and send two people to the narrow pass.'],
    ['The empty station','Only the hearth remains. Provide shelter and care for the weary runners.'],
    ['A call across the valley','The valley awaits the signal. Gather four people at the pass and open the festival grounds.'],
  ]],
  'schule-aoc':['River School · Expansion','AoC Basics','Eight tutorials in the expansion profile: five shared basics and three expanded trials.','Ford apprentices','Far bank',[
    baseSchoolEn[0],
    baseSchoolEn[1],
    baseSchoolEn[2],
    baseSchoolEn[3],
    ['Building up on the frontier','Build a house and a university to test growth and protection in the expansion profile.'],
    baseSchoolEn[5],
    ['Combat and defence','Stop the marked intruder and incoming raid, expand the guard to four soldiers and hold the rally circle.'],
    ['Priests and prophets','Raise a temple in Epoch XV, train both a priest and a prophet and research an AoC temple stage.'],
  ]],
  tiber:['Bridges of the South','Antiquity · AoC','A road warden links six garrisons along ancient Mediterranean trade routes.','Bridge Watch','Border Raiders',[
    ['Milestone one','The first post needs granary stores and one extra hand for the worksite.'],
    ['The reed ford','Two shelters guard the ferry. Then advance two sentries to the bank.'],
    ['The hillside archive','Keep the road rolls safe. Build a university and test a new technique.'],
    ['Torches at the bridge','Raiders test the crossing. Drive back the scout and reinforce the garrison.'],
    ['Oath at the sanctuary','A temple rallies the watch. Train a priest and send two units to the rally point.'],
    ['The final bridge','Before winter, camp, academy and infirmary face pressure. Keep all three standing.'],
  ]],
  atoll:['Beacons of the Lagoon','Island War · AoC','Six atolls form an open-sea supply chain. Docks, boats and field hospitals keep the route open.','Lagoon Fleet','Privateers',[
    ['The first quay','Build a dock along the shore and launch the first boat into the lagoon.'],
    ['Signals in the mist','Secure the landing with a dock, four soldiers and two guards at the circle.'],
    ['Reef infirmary','Storm surges have worn down the crew. Build a hospital and gather fresh food.'],
    ['Watch at the channel','Privateers probe the gap. Repel the vanguard and ready both dock and boat.'],
    ['Storm over the islands','Coordinate the island outposts with a university, new research and four soldiers.'],
    ['The sixth beacon','The last atoll needs a dock, a hospital and a clear harbour approach.'],
  ]],
  stern:['Yards of Dawn','Future & Space · AoC','From Digital Age coastal labs to the temples and orbital relay posts of Epoch XV.','Dawn Watch','Disruptor Fleet',[
    ['Data on the ridge','The Digital Age relay post calls for a university and six citizens.'],
    ['Cooling in the valley','Secure medicine, grain storage and timber for the next phase.'],
    ['Sector alert','A disruptor squad has landed in the Nano Age. Clear the threat and occupy the beacon.'],
    ['The quiet grid','Between stations, a university and priest guard the crew against conversion.'],
    ['Threshold of orbit','Epoch XV begins: raise a temple, call a prophet and complete one AoC temple stage.'],
    ['Dawn launch window','The final Epoch XV trial: defeat the intruder, train a priest and finish both AoC temple stages.'],
  ]],
}

export function bookText(book,lang=language){
  if(lang!=='en')return book
  const [title,era,summary]=books[book.id]
  return {...book,title,era,summary}
}
const goals={
  citizens:n=>'Have '+n+' citizens',soldiers:n=>'Field '+n+' soldiers',
  houses:n=>n===1?'Build a house':'Build '+n+' houses',barracks:()=>'Build a second barracks',
  hospitals:()=>'Build a hospital',temples:()=>'Build a temple',granaries:()=>'Build a granary',
  universities:()=>'Build a university',docks:()=>'Build a dock',
  boats:n=>n===1?'Launch a boat':'Launch '+n+' boats',
  priests:n=>n===1?'Train a priest':'Train '+n+' priests',
  prophets:n=>n===1?'Train a prophet':'Train '+n+' prophets',
  expansionTech:n=>n===1?'Research one AoC Epoch XV temple stage':'Research both AoC Epoch XV temple stages',
  wood:n=>'Stockpile '+n+' wood',food:n=>'Stockpile '+n+' food',
  enter:n=>n===1?'Move one unit into the circle':'Gather '+n+' units in the circle',
  research:()=>'Research one new technology',defeated:()=>'Defeat the marked intruder',
}
const original=example().chapters
const samples=[
  ['On the south bank','Move a unit into the golden circle at the ford.'],
  ['Helping hands','Train a fifth citizen in the town centre.'],
]
export function chapterText(state,index,id,lang=language){
  const scene=state.pack.chapters[index]
  const sample=state.samples?.[index]
  if(lang!=='en'||!id&&!original[sample])return scene
  const copy=structuredClone(scene)
  if(id){
    const [,,,a,b,rows]=books[id]
    const [title,objective]=rows[index]
    Object.assign(copy,{title,objective})
    copy.players[0].name=a
    copy.players[1].name=b
    for(const r of copy.rules){
      if(r.then==='goal')r.text=goals[r.when](r.need)
      if(r.then==='message')r.text='30 seconds left.'
    }
  }else{
    const base=original[sample]
    for(const [i,key] of ['title','objective'].entries())if(scene[key]===base[key])copy[key]=samples[sample][i]
    for(const [i,p] of copy.players.entries())if(p.name===base.players[i].name)p.name=i?'Northern League':'River Watch'
    if(sample===0&&copy.rules[0]?.text===base.rules[0].text)copy.rules[0].text='The ford lies east of the vanguard.'
  }
  for(const area of copy.areas){
    const name=id?{Angriff:'Attack',Ziel:'Target',Wache:'Watch',Überfall:'Raid'}[area.id]:area.id==='Furt'?'Ford':null
    if(!name)continue
    for(const r of copy.rules)for(const key of ['target','area'])if(r[key]===area.id)r[key]=name
    area.id=name
  }
  return copy
}
