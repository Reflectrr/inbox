import { expect, test } from 'bun:test'

import type { Item } from '../../types'
import type { LinkMode } from '../../core/domain/link-mode'
import { localEffects } from '../../core/domain/help-steps'
import { herdrEnvelope } from '../../core/remote/herdr-envelope'
import { readSession } from '../../core/remote/herdr-read'
import { demoSession } from '../../core/view/demo'
import { allRows } from '../../core/view/rows'
import { NO_HOLDS } from '../../core/view/timing'
import { readView } from '../src/screen'
import { AGENT, NOW } from './fixtures'

const helps: Item['helps'] = [
  { kind: 'open', path: 'docs/plan.md' },
  { kind: 'link', url: 'https://example.com/spec', name: 'Spec' },
]

const LINKS: LinkMode = { template: 'https://files.example.com{path}', home: '/home/me', folder: '/work/app' }

function rowOn(machine: string | null, links: LinkMode | undefined) {
  const base = demoSession(NOW, AGENT)
  const items = base.ledger.items.map(i => (i.id === 'd11' ? { ...i, helps, previewPage: '/srv/previews.html' } : i))
  const s = { ...base, ledger: { ...base.ledger, items } }
  const source = { host: 'claude-code' as const, agent: AGENT, sessionId: 's1', terminal: 't1', writtenAt: NOW }
  const envelope = herdrEnvelope({ ...source, projectFolder: '/work/app', ...(links && { links }) }, s)
  const read = readSession(JSON.stringify(envelope))
  if (read.is !== 'read') throw new Error('the envelope did not read')
  const row = allRows(readView(read, NOW, NO_HOLDS, {}, machine)).find(r => r.id === 'd11')
  if (!row) throw new Error('no row d11')

  return row
}

const localLabels = (row: ReturnType<typeof rowOn>) =>
  row.actions.filter(a => a.kind === 'local').map(a => [a.label, a.press.action === 'step' ? a.press.label : null])

test('a session whose host is in copy mode copies the links of its files, links and previews, on any machine', () => {
  for (const machine of [null, 'box']) {
    const row = rowOn(machine, LINKS)
    expect(localLabels(row)).toEqual([
      ['Copy link to previews', null],
      ['Copy link to plan.md', 'Open plan.md'],
      ['Copy link to Spec', 'Open Spec'],
    ])
    expect(localEffects(row, { action: 'step', step: 0 })).toEqual([
      {
        kind: 'copy',
        text: 'https://files.example.com/work/app/docs/plan.md',
        name: 'link to plan.md',
        isCommand: false,
      },
    ])
    expect(localEffects(row, { action: 'previews' })).toEqual([
      { kind: 'copy', text: 'https://files.example.com/srv/previews.html', name: 'link to previews', isCommand: false },
    ])
  }
})

test('a session whose host publishes no copy mode keeps its Open steps', () => {
  expect(localLabels(rowOn(null, undefined))).toEqual([
    ['Open previews', null],
    ['Open plan.md', 'Open plan.md'],
    ['Open Spec', 'Open Spec'],
  ])
})
