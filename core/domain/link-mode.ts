// Copy mode: a host whose links config asks for it copies a link wherever the inbox would open a link or a file.

import type { Help } from '../../types'
import type { Effect } from '../view/press-reducer'
import { baseName } from './open-targets'

/**
 * A host's copy mode. `template` makes a file's link, with `{path}` standing for its absolute path. `home` and `folder`
 * make a path absolute: `~/` starts from `home`, and a relative path from `folder`, the session's project folder.
 */
export type LinkMode = { template: string; home: string | null; folder: string | null }

/** The links config: `$XDG_CONFIG_HOME/inbox/links.json`, else `~/.config/inbox/links.json`, on the session's host. */
export const LINKS_CONFIG = 'inbox/links.json'

const FILE_LINK = 'file://{path}'

/**
 * The copy mode a links config asks for, or null for none. The config is JSON: `open` set to `"copy"` asks for it, and
 * `fileLink`, a template that holds `{path}`, makes a file's link in place of `file://{path}`.
 */
export function parseLinkMode(
  text: string | null | undefined,
  home: string | null,
  folder: string | null,
): LinkMode | null {
  const config = parsed(text)
  if (config?.open !== 'copy') return null
  const template =
    typeof config.fileLink === 'string' && config.fileLink.includes('{path}') ? config.fileLink : FILE_LINK

  return { template, home, folder }
}

function parsed(text: string | null | undefined): Record<string, unknown> | null {
  if (!text) return null
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

/** A copy mode as a Herdr look reads it from a published session, or null when the field is absent or malformed. */
export function linkModeField(value: unknown): LinkMode | null {
  if (typeof value !== 'object' || value === null) return null
  const { template, home, folder } = value as Record<string, unknown>
  const isPathOrNull = (v: unknown) => v === null || (typeof v === 'string' && v.startsWith('/'))
  if (typeof template !== 'string' || !template.includes('{path}') || !isPathOrNull(home) || !isPathOrNull(folder))
    return null

  return { template, home: home as string | null, folder: folder as string | null }
}

const isUrl = (target: string) => /^https?:\/\//i.test(target)

function absolute(path: string, mode: LinkMode): string {
  if (path.startsWith('/')) return path
  if (path.startsWith('~/')) return mode.home ? mode.home.replace(/\/$/, '') + path.slice(1) : path
  if (!mode.folder) return path

  return `${mode.folder.replace(/\/$/, '')}/${path.replace(/^\.\//, '')}`
}

/**
 * The link a copy puts on the clipboard for `target`: a link as it is, or a path's link from the mode's template. A
 * path with no home or folder to make it absolute copies as it is, since the template needs an absolute path.
 */
function linkOf(target: string, mode: LinkMode): string {
  if (isUrl(target)) return target
  const full = absolute(target, mode)
  if (!full.startsWith('/')) return target
  const path = full.split('/').map(encodeURIComponent).join('/')

  return mode.template.split('{path}').join(path)
}

/** What a copy of the links names: the one link's target, or how many there are. */
const linksName = (names: readonly string[]) => (names.length === 1 ? `link to ${names[0]}` : `${names.length} links`)

const helpTarget = (h: Help) => (h.kind === 'open' ? h.path : h.kind === 'link' ? h.url : null)

const helpName = (h: Help) =>
  h.kind === 'open' ? baseName(h.path) : h.kind === 'link' ? (h.name ?? new URL(h.url).host) : ''

/**
 * A step's helps in copy mode: its opens and links become one copy of their links, since one press puts one thing on
 * the clipboard. A step that copies a snippet and opens a file copies the snippet alone.
 */
export function copiedHelps(helps: readonly Help[], mode: LinkMode): Help[] {
  const opens = helps.filter(h => helpTarget(h) !== null)
  if (opens.length === 0) return [...helps]
  if (helps.some(h => h.kind === 'copy')) return helps.filter(h => helpTarget(h) === null)
  const copy: Help = {
    kind: 'copy',
    text: opens.map(h => linkOf(helpTarget(h)!, mode)).join('\n'),
    name: linksName(opens.map(helpName)),
  }

  return helps.flatMap(h => (h === opens[0] ? [copy] : opens.includes(h) ? [] : [h]))
}

/**
 * A press's effects in copy mode, as `copiedHelps` draws its step: its opens become one copy of their links, and a
 * press that also copies a snippet copies the snippet alone.
 */
export function copiedEffects(effects: readonly Effect[], mode: LinkMode): Effect[] {
  const opens = effects.filter(e => e.kind === 'open')
  if (opens.length === 0) return [...effects]
  const rest = effects.filter(e => e.kind !== 'open')
  if (rest.some(e => e.kind === 'copy')) return rest
  const copy: Effect = {
    kind: 'copy',
    text: opens.map(e => linkOf(e.target, mode)).join('\n'),
    name: linksName(opens.map(e => e.name)),
    isCommand: false,
  }

  return effects.flatMap(e => (e === opens[0] ? [copy] : e.kind === 'open' ? [] : [e]))
}
