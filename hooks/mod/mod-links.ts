import { LINKS_CONFIG, parseLinkMode, type LinkMode } from '../../core/domain/link-mode'
import { sessionFolder } from './mod-commands'
import type { EngineCalls } from './mod-engine-calls'

let loading: Promise<LinkMode | null> | null = null
let loaded: LinkMode | null = null

/**
 * The host's copy mode from its links config, read once per load of the mod, so `/reload-plugins` reads an edited
 * config. Null when the engine gives no file read, or the config is absent or does not ask for copy mode.
 */
export function loadLinkMode(calls: EngineCalls): Promise<LinkMode | null> {
  loading ??= readLinkMode(calls)
    .catch(() => null)
    .then(mode => (loaded = mode))

  return loading
}

/** The copy mode `loadLinkMode` read, or null while it reads. A draw takes this, since it cannot wait on a read. */
export const currentLinkMode = (): LinkMode | null => loaded

async function readLinkMode(calls: EngineCalls): Promise<LinkMode | null> {
  if (!calls.read) return null
  const home = (await calls.home()) || null
  const base = (await calls.xdgConfigHome?.()) || (home ? `${home}/.config` : null)
  if (!base) return null
  const path = `${base.replace(/\/$/, '')}/${LINKS_CONFIG}`
  if (!(await calls.exists(path).catch(() => false))) return null

  return parseLinkMode(await calls.read(path), home, await sessionFolder(calls))
}

/** The copy mode as the session file the Herdr look reads carries it: absent while the host's opens open. */
export const linksField = (): { links?: LinkMode } => (loaded ? { links: loaded } : {})
