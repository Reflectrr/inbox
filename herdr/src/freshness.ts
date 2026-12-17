import type { BannerView } from '../../core/view/banners'

/**
 * How long a read of every session may stay asked for, with no pass ending, before the panel says its sessions are not
 * read. A read of a file on another machine may wait 30 seconds (`READ_TIMEOUT_MS` in `place.ts`), so this allows one
 * slow read per pass. A machine that does not answer has its own banner.
 */
export const UNREAD_AFTER_MS = 60_000

/**
 * What the panel knows about its own freshness: how many live agent terminals carry a session label in Herdr's latest
 * terminal list, how many sessions the panel counts as live, and since when a read of every session has been asked for
 * without a pass that ended, or null when the last ask has been answered.
 */
export type Freshness = { labelled: number; shown: number; askedSince: number | null }

const RELOAD_HINT = 'Reload the panel: touch the file mods/inbox/main.js under the Herdr app home.'

const ageText = (ms: number): string => {
  const seconds = Math.round(ms / 1000)

  return seconds < 120 ? `${seconds} seconds` : `${Math.round(seconds / 60)} minutes`
}

/**
 * The banners that say the panel's sessions do not match Herdr's: fewer or more live sessions than live terminals
 * with a session label, or no read of the sessions for `UNREAD_AFTER_MS`. Nothing while both match.
 */
export function freshnessBanners(f: Freshness, now: number): BannerView[] {
  const banners: BannerView[] = []
  if (f.shown !== f.labelled) {
    banners.push({
      kind: 'update-failed',
      tone: 'warning',
      lead: `Showing ${f.shown} of ${f.labelled} sessions.`,
      body: `Herdr lists ${f.labelled} agents with an inbox. ${RELOAD_HINT}`,
    })
  }
  if (f.askedSince !== null && now - f.askedSince >= UNREAD_AFTER_MS) {
    banners.push({
      kind: 'update-failed',
      tone: 'warning',
      lead: `Sessions not read for ${ageText(now - f.askedSince)}.`,
      body: `What the panel shows may be out of date. ${RELOAD_HINT}`,
    })
  }

  return banners
}
