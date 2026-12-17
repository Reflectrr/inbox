import type { BannerView } from '../../core/view/banners'

/**
 * How long a read of every session may stay asked for, with no read or pass ending, before the panel says its sessions
 * are not read. A read of a file on another machine may wait 30 seconds (`READ_TIMEOUT_MS` in `place.ts`), so a pass
 * over many sessions on a machine that does not answer can take minutes, and each read that ends starts the wait
 * again. A machine that does not answer has its own banner.
 */
export const UNREAD_AFTER_MS = 60_000

/**
 * What the panel knows about its own freshness: how many sessions run in a live agent terminal in Herdr's latest
 * terminal list, how many sessions the panel counts as live, and since when a read of every session has been asked for,
 * or the last read of a pass ended, or null when a pass has ended since the last ask.
 */
export type Freshness = { labelled: number; shown: number; askedSince: number | null }

const RELOAD_HINT = 'Reload the panel: touch the file mods/inbox/main.js under the Herdr app home.'

const ageText = (ms: number): string => {
  const seconds = Math.round(ms / 1000)

  return seconds < 120 ? `${seconds} seconds` : `${Math.round(seconds / 60)} minutes`
}

/**
 * The banners that say the panel's sessions do not match Herdr's: fewer or more live sessions than sessions that run
 * in a live agent terminal, or no read of the sessions for `UNREAD_AFTER_MS`. Nothing while both match.
 */
export function freshnessBanners(f: Freshness, now: number): BannerView[] {
  const banners: BannerView[] = []
  if (f.shown !== f.labelled) {
    banners.push({
      kind: 'update-failed',
      tone: 'warning',
      lead: `Showing ${f.shown} of the ${f.labelled} sessions Herdr lists.`,
      body: `The count covers every machine, whatever the scope. ${RELOAD_HINT}`,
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

/**
 * When the panel redraws for the read wait's banner: when the banner first shows, then each time its age reads
 * differently. Null while no read is asked for.
 */
export function freshnessWakeAt(f: Freshness, now: number): number | null {
  if (f.askedSince === null) return null
  const shownAt = f.askedSince + UNREAD_AFTER_MS
  if (now < shownAt) return shownAt

  return now + (now - f.askedSince < 120_000 ? 1_000 : 60_000)
}
