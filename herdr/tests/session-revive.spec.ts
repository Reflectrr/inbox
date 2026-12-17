import { expect, test } from 'bun:test'

import { HOME_LABEL, SESSION_LABEL } from '../../core/remote/herdr-labels'
import { HerdrProvider } from '../src/herdr-provider'

const now = 10_000

const placeOn = () => ({
  machine: null,
  io: {
    now: () => now,
    random: () => 0.5,
    write: async () => null,
    isGone: async () => false,
    claim: async () => true,
    wake: async () => undefined,
  },
  appHome: () => '/app',
  read: async () => ({ is: 'missing' as const }),
})

const terminal = (shell: boolean) => ({
  address: 'm2/t7',
  labels: { [SESSION_LABEL]: 's-resumed', [HOME_LABEL]: '/app' },
  program: shell ? { name: 'fish', shell: true } : { name: 'Claude Code', shell: false },
})

const stateOf = (provider: HerdrProvider) => provider.list(now).summaries.map(s => s.state)

test('a session first seen at its shell counts as live once its agent starts again', () => {
  const provider = new HerdrProvider(placeOn)

  provider.syncTerminals([terminal(true)], now)
  expect(stateOf(provider)).toEqual(['ended'])

  const dirty = provider.syncTerminals([terminal(false)], now + 1)
  expect(stateOf(provider)).toEqual(['idle'])
  expect(dirty).toHaveLength(1)
})

test('a session that drops out and comes back at its shell, then resumes, counts as live', () => {
  const provider = new HerdrProvider(placeOn)

  provider.syncTerminals([terminal(false)], now)
  provider.syncTerminals([], now + 1)
  provider.syncTerminals([terminal(true)], now + 2)
  provider.syncTerminals([terminal(false)], now + 3)

  expect(stateOf(provider)).toEqual(['idle'])
})
