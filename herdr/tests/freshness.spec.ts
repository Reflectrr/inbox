import { expect, test } from 'bun:test'

import { HOME_LABEL, SESSION_LABEL } from '../../core/remote/herdr-labels'
import { UNREAD_AFTER_MS, freshnessBanners, freshnessWakeAt } from '../src/freshness'
import { HerdrProvider } from '../src/herdr-provider'

const now = 1_000_000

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

const clock = {
  sleep: async () => undefined,
  timer: { after: () => ({ cancel: () => undefined }) },
}

const terminal = (address: string, shell: boolean) => ({
  address,
  labels: { [SESSION_LABEL]: `s-${address}`, [HOME_LABEL]: '/app' },
  program: shell ? { name: 'fish', shell: true } : { name: 'Claude Code', shell: false },
})

const leads = (f: Parameters<typeof freshnessBanners>[0], at = now) => freshnessBanners(f, at).map(b => b.lead)

test('a panel that matches Herdr and has read lately draws no banner', () => {
  expect(leads({ labelled: 25, shown: 25, askedSince: null })).toEqual([])
  expect(leads({ labelled: 25, shown: 25, askedSince: now - UNREAD_AFTER_MS + 1 })).toEqual([])
})

test('a panel that counts fewer sessions than Herdr lists says how many it shows', () => {
  expect(leads({ labelled: 25, shown: 17, askedSince: null })).toEqual(['Showing 17 of the 25 sessions Herdr lists.'])
})

test('a panel whose reads have not ended for a minute says how long', () => {
  expect(leads({ labelled: 3, shown: 3, askedSince: now - 61_000 })).toEqual(['Sessions not read for 61 seconds.'])
  expect(leads({ labelled: 3, shown: 3, askedSince: now - 5 * 60_000 })).toEqual(['Sessions not read for 5 minutes.'])
})

test('a panel that waits on a read redraws when the banner shows, then as its age grows', () => {
  expect(freshnessWakeAt({ labelled: 1, shown: 1, askedSince: null }, now)).toBeNull()
  expect(freshnessWakeAt({ labelled: 1, shown: 1, askedSince: now - 10_000 }, now)).toBe(now + UNREAD_AFTER_MS - 10_000)
  expect(freshnessWakeAt({ labelled: 1, shown: 1, askedSince: now - 61_000 }, now)).toBe(now + 1_000)
  expect(freshnessWakeAt({ labelled: 1, shown: 1, askedSince: now - 5 * 60_000 }, now)).toBe(now + 60_000)
})

test('the provider counts live labelled terminals and clears the read wait when a pass ends', async () => {
  const provider = new HerdrProvider(placeOn)
  provider.syncTerminals([terminal('t1', false), terminal('t2', true), terminal('t3', false)], now)
  expect(provider.freshness()).toEqual({ labelled: 2, shown: 2, askedSince: null })

  provider.noteAsked(now)
  provider.noteAsked(now + 1)
  expect(provider.freshness().askedSince).toBe(now)

  await provider.refresh(clock, true, now + 2)
  expect(provider.freshness().askedSince).toBeNull()
})

test('each read that ends starts the read wait again, so a long pass that still reads draws no banner', async () => {
  let answer = () => {}
  const answered = new Promise<void>(resolve => (answer = resolve))
  const provider = new HerdrProvider(() => ({
    ...placeOn(),
    read: async (sessionId: string) => {
      if (sessionId === 's-t2') await answered
      return { is: 'missing' as const }
    },
  }))
  provider.syncTerminals([terminal('t1', false), terminal('t2', false)], now)

  const pass = provider.refresh(clock, true, now - 120_000)
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(provider.freshness().askedSince).not.toBe(now - 120_000)

  answer()
  await pass
  expect(provider.freshness().askedSince).toBeNull()
})
