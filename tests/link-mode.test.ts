import { expect } from 'claude-code/testing'
import { test } from './test-with-timeout'

import { copiedEffects, copiedHelps, linkModeField, parseLinkMode, type LinkMode } from '../core/domain/link-mode'
import { NO_SESSION_PRS, stepsOf } from '../core/domain/help-steps'
import { previewEffects, previewsLabel } from '../core/domain/option-previews'
import { press } from '../core/runtime/host-press'
import { NO_HOLDS } from '../core/view/timing'
import type { Item } from '../types'
import { fakeHost } from './session-fake-host'

const MODE: LinkMode = { template: 'file://{path}', home: '/home/me', folder: '/work/app' }
const SITE: LinkMode = { ...MODE, template: 'https://files.example.com{path}' }

const task = (helps: Item['helps']): Item => ({
  id: 'i1',
  kind: 'task',
  label: null,
  from: 'record',
  ask: 'Look at it',
  options: [],
  rec: null,
  helps,
  turn: 1,
  at: 1,
})

test('a links config asks for copy mode only with open set to copy, and keeps a fileLink only when it holds {path}', () => {
  expect(parseLinkMode('{"open":"copy"}', '/home/me', '/work/app')).toEqual(MODE)
  expect(
    parseLinkMode('{"open":"copy","fileLink":"https://files.example.com{path}"}', '/home/me', '/work/app'),
  ).toEqual(SITE)
  expect(parseLinkMode('{"open":"copy","fileLink":"https://files.example.com"}', null, null)?.template).toBe(
    'file://{path}',
  )
  for (const text of [null, '', 'not json', '[]', '{"open":"open"}', '{}'])
    expect(parseLinkMode(text, '/home/me', null)).toBeNull()
})

test('a published copy mode reads back only with a template that holds {path} and absolute folders', () => {
  expect(linkModeField(SITE)).toEqual(SITE)
  expect(linkModeField({ ...SITE, home: null, folder: null })).toEqual({ ...SITE, home: null, folder: null })
  for (const value of [undefined, null, 'x', { template: 'x' }, { ...SITE, home: 'rel' }, { ...SITE, folder: 3 }])
    expect(linkModeField(value)).toBeNull()
})

test('a file step copies its link from the template, with the path made absolute and each part encoded', () => {
  const copied = (path: string, mode = MODE) => copiedHelps([{ kind: 'open', path }], mode)
  expect(copied('/tmp/a b#1.html')).toEqual([
    { kind: 'copy', text: 'file:///tmp/a%20b%231.html', name: 'link to a b#1.html' },
  ])
  expect(copied('~/notes.md')[0]).toMatchObject({ text: 'file:///home/me/notes.md' })
  expect(copied('./docs/plan.md', SITE)[0]).toMatchObject({
    text: 'https://files.example.com/work/app/docs/plan.md',
    name: 'link to plan.md',
  })
})

test('a path with no home or folder to make it absolute copies as it is', () => {
  const bare: LinkMode = { template: 'file://{path}', home: null, folder: null }
  expect(copiedHelps([{ kind: 'open', path: 'src/a.ts' }], bare)[0]).toMatchObject({ text: 'src/a.ts' })
  expect(copiedHelps([{ kind: 'open', path: '~/x.md' }], { ...bare, folder: '/proj' })[0]).toMatchObject({
    text: '~/x.md',
  })
})

test('a link step copies the link as it is, several links copy as one, and a snippet step keeps its snippet alone', () => {
  expect(copiedHelps([{ kind: 'link', url: 'https://example.com/a?b=1', name: 'token page' }], MODE)).toEqual([
    { kind: 'copy', text: 'https://example.com/a?b=1', name: 'link to token page' },
  ])
  expect(
    copiedHelps(
      [
        { kind: 'link', url: 'https://example.com/a', name: null },
        { kind: 'open', path: '/x/y.txt' },
      ],
      MODE,
    ),
  ).toEqual([{ kind: 'copy', text: 'https://example.com/a\nfile:///x/y.txt', name: '2 links' }])
  const snippet = { kind: 'copy' as const, text: 'KEY=1', name: 'settings' }
  expect(copiedHelps([snippet, { kind: 'open', path: '/x/.env' }], MODE)).toEqual([snippet])
  const command = { kind: 'terminal' as const, command: 'make', name: null }
  expect(copiedHelps([command], MODE)).toEqual([command])
})

test('in copy mode a row step reads Copy link to …, and is pressed by the label it has without copy mode', () => {
  const item = task([{ kind: 'open', path: '/x/plan.md' }])
  const [plain] = stepsOf(item, NO_SESSION_PRS)
  const [copied] = stepsOf(item, NO_SESSION_PRS, null, MODE)
  expect(plain?.label).toBe('Open plan.md')
  expect(copied?.label).toBe('Copy link to plan.md')
  expect(copied?.hostLabel).toBe('Open plan.md')
  expect(stepsOf(item, NO_SESSION_PRS, null, null)).toEqual(stepsOf(item, NO_SESSION_PRS))
})

test('in copy mode Open previews copies the page’s link', () => {
  const item = { previewPage: '/tmp/previews.html' }
  expect(previewsLabel(null, MODE)).toBe('Copy link to previews')
  expect(previewsLabel(null)).toBe('Open previews')
  expect(previewEffects(item, null, MODE)).toEqual([
    { kind: 'copy', text: 'file:///tmp/previews.html', name: 'link to previews', isCommand: false },
  ])
})

test('copy mode leaves effects with no open as they are', () => {
  const effects = [{ kind: 'send' as const, text: 'hi', by: null }]
  expect(copiedEffects(effects, MODE)).toEqual(effects)
})

async function pressedStep(mode: LinkMode | null) {
  const { host, performed } = fakeHost(async () => null)
  if (mode) host.linkMode = async () => mode
  await host.update(s => ({ ...s, ledger: { ...s.ledger, items: [task([{ kind: 'open', path: 'docs/plan.md' }])] } }))
  const outcome = await press(host, { action: 'step', id: 'i1', step: 0, label: 'Open plan.md' }, false, NO_HOLDS)

  return { outcome, performed, last: (await host.read()).lastActions.i1 }
}

test('a host in copy mode copies a file step’s link where it would open the file, and its row says it copied', async () => {
  const { outcome, performed, last } = await pressedStep(SITE)
  expect(outcome.error).toBeNull()
  expect(performed).toEqual([
    {
      kind: 'copy',
      text: 'https://files.example.com/work/app/docs/plan.md',
      name: 'link to plan.md',
      isCommand: false,
    },
  ])
  expect(last?.result?.parts).toEqual([{ kind: 'copy', name: 'link to plan.md', isCommand: false, error: null }])
})

test('a host with no copy mode still opens the file', async () => {
  const { performed } = await pressedStep(null)
  expect(performed).toEqual([{ kind: 'open', target: 'docs/plan.md', name: 'plan.md' }])
})
