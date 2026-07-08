/**
 * Challenge draw: deterministic per day (re-opening the sheet can't change
 * the card), avoids recent repeats, and the re-roll (salt 1) always lands on
 * a different challenge than the first draw.
 */
import { dayHash, daysBetween, type DayKey } from '../lib/day-engine'
import { db } from '../db/db'
import type { Challenge } from '../db/types'

export async function drawChallenge(
  day: DayKey,
  salt: number,
  excludeId?: string,
): Promise<Challenge | null> {
  const all = (await db.challenges.toArray()).filter((c) => c.active && !c.deletedAt)
  if (all.length === 0) return null

  let pool = all.filter((c) => c.id !== excludeId)
  if (pool.length === 0) pool = all

  // Avoid anything drawn in the last week (scaled down for small banks).
  const cooloff = Math.min(pool.length - 1, 7)
  const fresh = pool.filter(
    (c) => !c.lastDrawnDay || daysBetween(c.lastDrawnDay, day) > cooloff,
  )
  const candidates = fresh.length > 0 ? fresh : pool

  candidates.sort((a, b) => a.id.localeCompare(b.id))
  return candidates[dayHash(day, salt) % candidates.length]
}
