import { expect, mock } from 'claude-code/testing'
import { test } from './test-with-timeout'
import { w, world } from './hooks-world'
import { BAND, PANE } from './hooks-helpers'

const ANSWER = 'The plan is in docs/plan.md and the guide is at https://example.com/guide.'
const LEDGER = [
  'NEW: do | - | Read the plan | - | -',
  'HELP: new 1 | open | docs/plan.md | -',
  'HELP: new 1 | link | https://example.com/guide | guide',
].join('\n')

async function started(
  $: Parameters<Parameters<typeof test>[1]>[0],
  on: Parameters<Parameters<typeof test>[1]>[1],
  links?: string,
) {
  const clock = mock.clock(on, { now: 1_000_000 })
  world($, on, [], { HOME: '/home/me' })
  if (links) w.written['/home/me/.config/inbox/links.json'] = links
  w.ledgerReply = LEDGER
  w.folders.push('/tmp/project')
  await $.session.start({ cwd: '/tmp/project', surface: 'terminal', isInteractive: true })
  await $.prompt.submit({ text: 'make a plan', wait: false, origin: { kind: 'composer' } })
  await $.turn.start({ text: 'make a plan', turnId: 't1' })
  await $.turn.complete({ answer: ANSWER, durationMs: 5, isAborted: false, turnId: 't1', reason: 'answer' })
  await clock.settle()
  await $.ui.mount({ plugin: 'inbox', surface: 'terminal', ...BAND })

  return { clock, pane: await $.ui.mount(PANE) }
}

test('with a links config that asks for copy mode, a task’s file and link steps copy their links and say so', async ($, on) => {
  const { clock, pane } = await started($, on, '{"open":"copy","fileLink":"https://files.example.com{path}"}')
  expect(await pane.find({ text: /Copy link to plan\.md/ })).toBeDefined()
  expect(await pane.find({ text: /Copy link to guide/ })).toBeDefined()
  expect(await pane.find({ text: /Open plan\.md/ })).toBeUndefined()

  await pane.press({ key: 'help-i1-0' })
  await clock.settle()
  expect(w.copied).toEqual(['https://files.example.com/tmp/project/docs/plan.md'])
  expect(await pane.find({ text: /✓\sCopied\slink\sto\splan\.md/ })).toBeDefined()
})

test('with no links config, a task’s file step still reads Open', async ($, on) => {
  const { pane } = await started($, on)
  expect(await pane.find({ text: /Open plan\.md/ })).toBeDefined()
  expect(await pane.find({ text: /Copy link to/ })).toBeUndefined()
})
