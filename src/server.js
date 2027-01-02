import {soloMode} from '../web/civilizations.js'
import {applyChoices} from './civilizations.js'
import {openDirectory,Connections} from './room-store.js'
import {workerServer,serveNative} from './native.js'
import {rules,maxCommandAge} from '../web/protocol.js'
import {createDeltaEncoder} from './state-delta.js'
import {playbackService} from './playback.js'
import {activeMask} from './sim.js'
import {configure,chat,flare,rolesFor,joinSeat,controlsSeat} from './lobby.js'
import {checkSave,IncompatibleSave,encodeCommit,saveMatch,interval} from './saves.js'
import {checkpoint,recordFrom,recordOrder} from './replay.js'
import { runComputers } from './computers.js'
import { settingsFor } from '../web/epochs.js'
import { kernel, kernelIntegrity } from '../web/kernel.js'
import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { createReadStream, mkdirSync, readFileSync } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { extname, join, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { WebSocket, WebSocketServer } from 'ws'
import { canTarget, playerView, broadcastViews, updateVision } from './visibility.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const formats = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.ktx2': 'image/ktx2',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg',
}
const digest = value => createHash('sha256').update(value).digest('hex')

async function serve(req, res, webRoot) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'no-cache')
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
  try {
    let path = decodeURIComponent(req.url.split('?')[0])
    if (path === '/health') return res.writeHead(200, {
      'Content-Type':'application/json', 'X-Kernel-Integrity':kernelIntegrity,
    }).end('{"ok":true}')
    if (path === '/') path = '/index.html'
    const vendor = path.startsWith('/vendor/three/')
    const base = await realpath(vendor ? join(root, 'node_modules/three') : webRoot)
    const name = vendor ? path.slice('/vendor/three/'.length) : path.slice(1)
    if (!path.startsWith('/') || name.split('/').some(part => part.startsWith('.'))) throw Error()
    const file = await realpath(join(base, name))
    const mime = formats[extname(file)]
    if (!mime || !file.startsWith(base + sep)) throw Error()
    const info = await stat(file)
    if (!info.isFile()) throw Error()
    res.writeHead(200, { 'Content-Type': mime, 'Content-Length': info.size })
    if (req.method === 'HEAD') return res.end()
    createReadStream(file).on('error', () => res.destroy()).pipe(res)
  } catch {
    res.writeHead(404).end()
  }
}

export async function createMatchServer({
  saveDir = process.env.SAVE_DIR || join(root, 'local/saves'),
  webRoot = join(root, 'web'), simulation, native=false,
} = {}) {
  const { createGame, step, command } = simulation ?? await import('./sim.js')
  if(!native)mkdirSync(saveDir, { recursive: true, mode: 0o700 })
  const directory=native?openDirectory():null
  const clockMode=process.env.EARTH_PACE==='reference'?2:process.env.EARTH_PACE==='relaxed'?1:0
  const pulseMs=clockMode?50:100
  const rooms = new Map()
  function unload(name){
    // A failed final save keeps the simulation alive for the next retry.
    if(rooms.get(name)?.pendingSave)return
    if(!directory||directory.remove(name))rooms.delete(name)
  }
  const playback=playbackService()
  const wss = new WebSocketServer({
    noServer: true, maxPayload: 8192,
    perMessageDeflate: {
      serverNoContextTakeover: true, clientNoContextTakeover: true,
      threshold: 1024, zlibDeflateOptions: {level: 1}, concurrencyLimit: 4,
    },
  })

  const server = native ? workerServer(wss) : createServer((req,res)=>serve(req,res,webRoot))

  function load(name, count, solo, requestedSettings, lobby, scenario, soloChoices) {
    if (rooms.has(name)) return rooms.get(name)
    if (rooms.size >= 32) throw Error()
    const file = join(saveDir, name + '.json')
    let data
    try {
      const raw=directory?directory.read(name):readFileSync(file,'utf8')
      if(raw===null)throw Object.assign(Error(),{code:'ENOENT'})
      data=JSON.parse(raw)
      checkSave(data)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      // A room's creator chooses its rules. Neither another seat nor a
      // returning client may override the live or saved match configuration.
      const settings = scenario===undefined?settingsFor(requestedSettings,solo?'solo':lobby?'lobby':'open',count):undefined
      if(soloChoices!==undefined){
        const mode=soloMode(settings.profile,soloChoices)
        if(!mode)throw new RangeError('civilizations')
        settings.civilizations=mode
      }
      data = { version: 1, seats: Array(count).fill(null), game: createGame(count, settings, scenario), solo }
      // Bind the walking rule once, before recording the initial snapshot.
      // Loading an existing room never inherits a different server's pace.
      if(clockMode===2)data.game.footPace=3
      if (lobby) data.lobby=Array.from({length:count},(_,i)=>i)
      if(lobby&&settings?.civilizations)data.choices=Array(count).fill(null)
      if (solo) {
        data.seats[1]='computer'
        // Record control in the replay's initial state. Damage must depend
        // only on simulation data, never on a socket or the submitting client.
        if(data.game.settings?.difficulty||soloChoices!==undefined)data.game.roles=['human','computer']
        if(soloChoices!==undefined)applyChoices(data.game,soloChoices)
      }
    }
    data.fog = updateVision(data.game, data.fog)
    data.replay ??= recordFrom(data.game, data.fog)
    if(directory)directory.register(name,JSON.stringify({version:data.version,seats:data.seats,
      lobby:data.lobby,game:{tick:data.game.tick,teams:data.game.teams}}))
    const clients=directory?new Connections(directory,name):new Map()
    const room = { name, file, data, ready:data.seats.map(()=>false), clients, directory }
    rooms.set(name, room)
    return room
  }

  function save(room,rotate=false,data=room.data,phases) {
    try {
      if(directory){
        const start=phases?performance.now():0
        const {bytes,format}=encodeCommit(data)
        const ready=phases?performance.now():0
        const storeMs=directory.commit(room.name,bytes,format,rotate)
        if(phases){
          phases.encodeMs+=ready-start
          phases.commitMs+=performance.now()-ready
          phases.storeMs+=storeMs
        }
      }else saveMatch(room.file,data,rotate)
      room.pendingSave=false
      return true
    } catch (error) {
      if(data===room.data)room.pendingSave=true
      console.error('Save failed', room.name, error.code??error.name)
      return false
    }
  }

  // Unclaimed seats in a drop-in room have starting units but no player.
  // This transport-level check does not belong in the replay simulation.
  function activeSeats({game,seats,lobby}){
    if(lobby||game.winner!==null||!game.entities)return []
    const alive=activeMask(game)
    return game.players.flatMap((_,i)=>(alive&(1<<i))&&(seats[i]||game.roles?.[i]==='computer')?[i]:[])
  }

  function broadcast(room,metrics) {
    const active=activeSeats(room.data)
    const lobby=room.data.lobby?{teams:room.data.lobby,ready:room.ready,roles:rolesFor(room.data)}:undefined
    const connections=[...room.clients]
    const online=connections.map(([seat])=>seat)
    const prepare=metrics?performance.now():0
    const views=connections.length>1?broadcastViews(room.data.game):null
    if(metrics)metrics.viewMs+=performance.now()-prepare
    for (const [player, socket] of connections) {
      if(playback.active(socket))continue
      if (socket.readyState !== WebSocket.OPEN || socket.bufferedAmount >= 512 * 1024) continue
      // Bound unprocessed live snapshots per browser. Skip before building
      // the private view so future delta encoders never advance on a drop.
      const window=socket.stateWindow
      if(!lobby&&window&&window.sent-window.applied>=4)continue
      const start=metrics?performance.now():0
      const game = views?views(player,room.data.fog[player]):playerView(room.data.game, player, room.data.fog[player])
      const choices=room.data.choices
      const waiting=choices?{...lobby,chosen:choices.map(Boolean),choices:choices.map((choice,seat)=>
        seat===player||player===0&&lobby.roles[seat]==='computer'?choice:null)}:lobby
      game.eligibleRecipients=active.includes(player)?active.filter(i=>i!==player):[]
      const filtered=metrics?performance.now():0
      const out=socket.stateDelta?socket.stateDelta.encode(game):game
      const receipt=!lobby&&window?++window.sent:undefined
      const packet=JSON.stringify({ type: 'state', game: out, online, lobby:waiting, receipt, ...(room.pace?{hold:Math.round(room.pace.hold)}:{}) })
      const encoded=metrics?performance.now():0
      socket.send(packet)
      if(metrics){
        metrics.viewMs+=filtered-start
        metrics.jsonMs+=encoded-filtered
        metrics.handoffMs+=performance.now()-encoded
      }
    }
  }

  if(!native)server.on('upgrade', (req, socket, head) => {
    try {
      if (req.url !== '/ws' || (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host))
        return socket.destroy()
      wss.handleUpgrade(req, socket, head, client => wss.emit('connection', client))
    } catch {
      socket.destroy()
    }
  })

  wss.on('connection', socket => {
    let room, player, lastSeq, budget = 60
    const timeout = setTimeout(() => socket.terminate(), 15000)
    const reject = message => socket.send(JSON.stringify({ type: 'error', message }))
    socket.on('error', () => socket.terminate())
    socket.on('pong', () => { socket.alive = true })
    socket.alive = true
    socket.refill = () => { budget = Math.min(60, budget + 3) }
    socket.on('message', (raw, binary) => {
      if (--budget < 0) return socket.close(1008, 'Rate limit')
      let msg
      try { msg = JSON.parse(raw.toString()) } catch { return reject('Ungültiges JSON') }
      if (binary || !msg || typeof msg !== 'object') return reject('Ungültige Nachricht')
      if (!room) {
        const { room: name, token, count = 2, solo = false, lobby = false, observe = false } = msg
        if (typeof observe !== 'boolean' || typeof lobby !== 'boolean' || (solo && lobby) || typeof solo !== 'boolean' || (solo && count !== 2) || msg.type !== 'join' || typeof name !== 'string' || !/^[a-zA-Z0-9_-]{1,48}$/.test(name) ||
            !Number.isInteger(count) || count < 2 || count > 8 || (token != null && typeof token !== 'string'))
          return reject('Ungültige Raumdaten')
        let match
        try {
          if(msg.scenario!==undefined&&!solo)return reject('Ungültiges Szenario')
          if(msg.soloChoices!==undefined&&(!solo||msg.scenario!==undefined))return reject('Ungültige Partieoptionen')
          match = load(name, count, solo, msg.settings, lobby, msg.scenario, msg.soloChoices)
        } catch (error) {
          if(error instanceof IncompatibleSave)return reject(error.message)
          return reject(error instanceof RangeError ? 'Ungültige Partieoptionen' : 'Raum nicht verfügbar')
        }
        if (Boolean(match.data.solo) !== solo) {
          if (!match.clients.size) unload(name)
          return reject('Dieser Raum verwendet einen anderen Spielmodus')
        }
        const { seats } = match.data
        const roles=match.data.lobby?rolesFor(match.data):match.data.game.roles
        if(observe&&!token&&(!match.data.lobby||match.data.game.settings?.lockObservers)){
          if(!match.clients.size)unload(name)
          return reject('observe')
        }
        player=token?(directory?directory.authenticate(name,token):seats.indexOf(digest(token))):
          match.data.lobby?joinSeat(match.data,observe):
          roles&&!solo?roles.indexOf('open'):seats.indexOf(null)
        if (player === -1) {
          if (!match.clients.size) unload(name)
          return reject(token ? 'Ungültiger Zugang' : 'Raum voll')
        }
        const key = token || randomBytes(32).toString('hex')
        if (!token) {
          const next={...match.data,seats:seats.with(player,digest(key))}
          if(match.data.lobby)next.roles=roles.with(player,observe?'observer':'human')
          if(!save(match,false,next)){
            if(!match.clients.size)unload(name)
            return reject('Speichern fehlgeschlagen')
          }
          match.data=next
          if(observe)match.ready.fill(false)
        }
        let previous
        if(directory){
          try{previous=match.clients.bind(player,key,socket)}
          catch{return reject('Ungültiger Zugang')}
        }else{
          previous=match.clients.get(player)
          match.clients.set(player,socket)
        }
        clearTimeout(timeout)
        room=match
        if(msg.stateWindow===1)socket.stateWindow={sent:0,applied:0}
        room.ready[player]=false
        previous?.close(4001, 'Reconnected')
        // Older recordings restarted numbering on reconnect. Resume beyond
        // every accepted order for this seat, including after a server restart.
        lastSeq = 0
        for (const order of room.data.replay.orders) {
          if (order.player === player && Number.isSafeInteger(order.seq))
            lastSeq = Math.max(lastSeq, order.seq)
        }
        socket.stateDelta=msg.stateDelta===1?createDeltaEncoder():null
        socket.send(JSON.stringify({ type: 'welcome', ...(clockMode?{tickMs:kernel.clock_interval_ms(clockMode,1)}:{}), player, token: key, lastSeq, rules, tick:room.data.game.tick }))
        return broadcast(room)
      }
      if (room.clients.get(player) !== socket) return
      if(msg.type==='applied'){
        const window=socket.stateWindow
        if(!window||!Number.isSafeInteger(msg.receipt)||msg.receipt<=window.applied||msg.receipt>window.sent)
          return reject('Ungültige Zustandsbestätigung')
        window.applied=msg.receipt
        return
      }
      if(msg.type==='playback'){
        playback.request(socket,player,room.data,msg)
        if(msg.action==='stop'){
          socket.stateDelta?.reset()
          broadcast(room)
        }
        return
      }
      if(playback.active(socket))return reject('playback')
      if(['team','ready','start','slot','observe','civilization'].includes(msg.type)){
        const error=configure(room,player,msg,data=>save(room,false,data))
        if(error)return reject(error)
        if(msg.type==='start')for(const peer of room.clients.values())peer.stateDelta?.reset()
        return broadcast(room)
      }
      if(msg.type==='flare'){
        const error=flare(room,player,msg,activeSeats(room.data))
        if(error)reject(error)
        return
      }
      if(msg.type==='chat'||msg.type==='lobby-chat'){
        const error=chat(room,player,msg)
        if(error)reject(error)
        return
      }
      if(room.data.lobby)return reject('lobby')
      if (msg.type !== 'command' || msg.player !== player || !Number.isSafeInteger(msg.seq) ||
          msg.seq <= lastSeq || msg.seq - lastSeq > 1024 ||
          !msg.cmd || typeof msg.cmd.type !== 'string') return reject('Ungültiger Befehl oder Sequenz')
      if (msg.rules !== rules) return reject('Abweichende Regelversion. Bitte Seite neu laden.')
      const tick = room.data.game.tick
      if (!Number.isSafeInteger(msg.tick) || msg.tick < Math.max(0, tick - maxCommandAge) || msg.tick > tick)
        return reject('Ungültiger oder veralteter Spielstand. Befehl wiederholen.')
      if(!controlsSeat(room.data.game,player))return reject('finished')
      lastSeq = msg.seq
      try {
        if(msg.cmd.type==='cheat'&&(!room.data.solo||player!==0||room.data.game.mission))return reject('invalid')
        if (!canTarget(room.data.game, room.data.fog[player], msg.cmd,player)) return reject('target')
        const changing=msg.cmd.type==='diplomacy'
        const previous=room.data.game.stances?.[player]
        if(changing||msg.cmd.type==='tribute'){
          const active=activeSeats(room.data)
          if(!Array.isArray(msg.cmd.gifts)||msg.cmd.gifts.some(g=>!active.includes(g?.to)))return reject('tribute')
        }
        const error = command(room.data.game, player, msg.cmd)
        if (error) return reject(error)
        recordOrder(room.data, player, msg.seq, msg.cmd)
        if(changing){
          const packet=JSON.stringify({type:'diplomacy',from:player,previous,mask:msg.cmd.mask})
          for(const peer of room.clients.values())if(peer.readyState===WebSocket.OPEN)peer.send(packet)
        }
        if(msg.cmd.type==='tribute'||changing&&msg.cmd.gifts.length){
          const packet=JSON.stringify({type:'tribute',from:player,recipients:msg.cmd.gifts.map(g=>g.to)})
          for(const peer of room.clients.values())if(peer.readyState===WebSocket.OPEN)peer.send(packet)
        }
      } catch {
        return reject('Ungültiger Befehl')
      }
      hurry(room)
    })
    socket.on('close', () => {
      playback.stop(socket)
      clearTimeout(timeout)
      if (!room || room.clients.get(player) !== socket) return
      room.clients.delete(player)
      room.ready[player]=false
      if(room.data.lobby)broadcast(room)
      if (!room.clients.size && save(room)) unload(room.name)
    })
  })

  const measure=process.env.EARTH_TICK_METRICS==='1'
  let elapsed = 0
  // Run the whole fixed steps of one interval, then send the result.
  function advance(room){
    const {game}=room.data
    const start=measure?performance.now():0
    const phases=measure?{viewMs:0,jsonMs:0,handoffMs:0,checkpointMs:0,encodeMs:0,commitMs:0,storeMs:0}:undefined
    const before=game.tick
    // Speed changes the number of whole fixed steps, never the step size.
    for(let i=0;i<Math.max(1,game.settings?.speed??1)&&game.winner==null;i++){
      runComputers(room.data,command)
      step(room.data.game)
      room.data.fog = updateVision(room.data.game, room.data.fog)
      const checking=measure?performance.now():0
      checkpoint(room.data)
      if(phases)phases.checkpointMs+=performance.now()-checking
      if(game.tick%interval===0||game.winner!=null)save(room,game.tick%interval===0,room.data,phases)
    }
    const computed=measure?performance.now():0
    broadcast(room,phases)
    if(measure&&game.tick>before){
      // Private diagnostics, one sample per scheduled batch. No room,
      // player or order data. Includes autosaves on their actual step.
      const done=performance.now()
      console.error('EARTH_TICK',JSON.stringify({tick:game.tick,steps:game.tick-before,
        simulationMs:computed-start,broadcastMs:done-computed,totalMs:done-start,...phases}))
    }
  }
  const intervalOf=room=>kernel.clock_interval_ms(clockMode,room.data.game.settings?.speed??1)
  // The same credit as in planet_match.rs (#643): an accepted order runs the
  // next step at once, later steps wait longer until the time is paid back.
  function schedule(room,from,now){
    const {pace}=room,ms=intervalOf(room),extra=kernel.step_repayment(ms,pace.debt)
    pace.debt-=extra
    pace.last=now
    pace.next=from+ms+extra
    pace.hold=pace.next-now
  }
  function hurry(room){
    const {pace}=room,now=performance.now()
    if(!pace||room.data.lobby||room.data.game.winner!=null)return
    const at=Math.max(now,pace.last+kernel.step_distance()),until=pace.next-at
    if(!kernel.early_step(until,intervalOf(room),pace.debt))return
    pace.debt+=until
    // Just after a step: bring the next one forward instead.
    if(at>now){pace.next=at;return}
    schedule(room,now,now)
    advance(room)
  }
  const loop = setInterval(() => {
    elapsed+=pulseMs
    // Keep heartbeat, command budgets and lobby updates at their original rates.
    if(elapsed%100===0)for (const socket of wss.clients) {
      socket.refill()
      if (elapsed % 15000 === 0) {
        if (!socket.alive) socket.terminate()
        else { socket.alive = false; socket.ping() }
      }
    }
    for (const room of rooms.values()) {
      if (room.clients.size) {
        if(room.data.lobby){
          if(elapsed%1000===0)broadcast(room)
          continue
        }
        if(clockMode!==2){
          if(!(elapsed%intervalOf(room)))advance(room)
          continue
        }
        const now=performance.now()
        room.pace??={last:now,next:now,debt:0,hold:0}
        // Half a pulse of tolerance keeps the mean interval exact.
        if(now<room.pace.next-pulseMs/2)continue
        schedule(room,now-room.pace.next<intervalOf(room)?room.pace.next:now,now)
        advance(room)
      }
      if (!room.clients.size && elapsed % (100*interval) === 0 && save(room)) unload(room.name)
    }
  }, pulseMs)
  server.shutdown = () => {
    clearInterval(loop)
    for (const room of rooms.values()) {
      if(!save(room)&&native)process.exitCode=1
    }
    for (const socket of wss.clients) socket.terminate()
    wss.close()
    return new Promise(resolve => server.close(resolve))
  }
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const worker=process.env.EARTH_WORKER
  const server = await createMatchServer({native:!!worker})
  if(worker)await serveNative(server,worker)
  else {
    server.listen(Number(process.env.PORT ?? 8080), '0.0.0.0', () => {
      console.log('Dawn to Orbit listening on', server.address().port)
    })
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.shutdown())
  }
}
