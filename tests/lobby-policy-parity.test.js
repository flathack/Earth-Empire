import test from 'node:test'
import assert from 'node:assert/strict'
import {kernel} from '../web/kernel.js'
import {pack,roster} from '../src/roster.js'

test('WASM lobby_opposing and lobby_ready match lobby policy across edge cases', () => {
  assert.equal(Boolean(kernel.lobby_opposing(2, roster(['human', 'human']), pack([0, 1]))), true)
  assert.equal(Boolean(kernel.lobby_opposing(2, roster(['human', 'human']), pack([0, 0]))), false)
  assert.equal(Boolean(kernel.lobby_opposing(3, roster(['human', 'computer', 'observer']), pack([0, 1, 0]))), true)
  assert.equal(Boolean(kernel.lobby_opposing(3, roster(['human', 'observer', 'observer']), pack([0, 1, 2]))), false)
  assert.equal(Boolean(kernel.lobby_opposing(2, roster(['human', 'bogus']), pack([0, 1]))), false)

  assert.equal(kernel.lobby_ready(2, roster(['human', 'human']), pack([0, 1]), 0, true, true, 0b01), 1)
  assert.equal(kernel.lobby_ready(2, roster(['human', 'computer']), pack([0, 1]), 0, true, true, 0b10), 1)
  assert.equal(kernel.lobby_ready(3, roster(['human', 'human', 'computer']), pack([0, 1, 2]), 1, true, true, 0b100), 0)
  assert.equal(kernel.lobby_ready(2, roster(['human', 'human']), pack([0, 0]), 0, true, false, 0), 2)
  assert.equal(kernel.lobby_ready(3, roster(['human', 'human', 'open']), pack([0, 0, 0]), 0, true, false, 0), 0)
  assert.equal(kernel.lobby_ready(2, roster(['human', 'human']), pack([0, 0]), 0, false, true, 0b11), 0)
})

test('WASM lobby_chat_channel matches all 1152 phase, channel and recipient combinations', () => {
  for (let flags = 0; flags < 64; flags++) {
    const waiting = Boolean(flags & 1)
    const isLobby = Boolean(flags & 2)
    const finished = Boolean(flags & 4)
    const solo = Boolean(flags & 8)
    const observing = Boolean(flags & 16)
    const hasTeams = Boolean(flags & 32)
    for (let channel = 0; channel <= 5; channel++) {
      for (let recipients = 0; recipients <= 2; recipients++) {
        let expected
        if (waiting !== isLobby || finished || solo) expected = -1
        else if (waiting || observing) expected = channel === 0 && recipients === 0 ? 0 : -1
        else {
          const resolved = channel === 0 ? (hasTeams ? 1 : 3) : channel
          if (resolved >= 1 && resolved <= 3 && recipients === 0) expected = resolved
          else if (resolved === 4 && recipients === 1) expected = 4
          else expected = -1
        }
        assert.equal(kernel.lobby_chat_channel(flags, channel, recipients), expected)
      }
    }
  }
})

test('WASM lobby_roster_valid enforces solo, waiting and active save invariants', () => {
  assert.equal(Boolean(kernel.lobby_roster_valid(0b1010, 2, roster(['human', 'computer']), 0, 0b01, 0)), true)
  assert.equal(Boolean(kernel.lobby_roster_valid(0b0010, 2, roster(['human', 'computer']), 0, 0b01, 0)), false)
  assert.equal(Boolean(kernel.lobby_roster_valid(0b0001, 3, roster(['human', 'computer', 'open']), 0, 0b001, 0b110)), true)
  assert.equal(Boolean(kernel.lobby_roster_valid(0b0100, 3, roster(['human', 'human', 'open']), pack([0, 1, 2]), 0b011, 0b100)), false)
  assert.equal(Boolean(kernel.lobby_roster_valid(0b0100, 3, roster(['human', 'human', 'closed']), pack([0, 1, 2]), 0b011, 0b100)), true)
  assert.equal(Boolean(kernel.lobby_roster_valid(0b0100, 3, roster(['human', 'human', 'closed']), pack([0, 0, 1]), 0b011, 0b100)), false)
})
