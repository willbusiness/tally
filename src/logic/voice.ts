/**
 * The voice. One dry line on the home screen, rotated by context.
 * Register: direct Australian mate — slightly disappointed but warm, never
 * corporate, never a cheerleader, no exclamation marks, under 10 words.
 */
import { dayHash, type DayKey } from '../lib/day-engine'

export interface VoiceContext {
  day: DayKey
  hour: number // wall-clock hour (0–23)
  weekday: number // 0 = Monday … 6 = Sunday
  /** Loadout state */
  conditionCount: number
  remaining: number // undone conditions + challenge
  won: boolean
  /** First open after 4+ absent days (never mentions the length). */
  returning: boolean
  /** A deadline lands within ~48h. */
  deadlineSoon: boolean
  /** 4+ deadlines/events across the coming week. */
  bigWeek: boolean
  /** Calendar events today */
  eventCount: number
  challengeRevealed: boolean
}

type Rule = { when: (c: VoiceContext) => boolean; lines: string[] }

// Ordered: first matching rule wins; the line within it rotates by day.
const rules: Rule[] = [
  {
    when: (c) => c.won && c.hour >= 5 && c.hour < 12,
    lines: ['Won by lunch. Showing off.', 'Day’s won. Everything else is bonus.'],
  },
  {
    when: (c) => c.won,
    lines: ['Day’s won. Everything else is bonus.', 'Done by dark. That’s the shape of it.'],
  },
  {
    when: (c) => c.returning,
    lines: ['Back again. Good.'],
  },
  {
    when: (c) => c.conditionCount > 0 && c.remaining === 1,
    lines: ['One left. Finish it.'],
  },
  {
    when: (c) => c.conditionCount > 0 && c.remaining === 2,
    lines: ['Two left. The day’s still open.'],
  },
  {
    when: (c) => c.conditionCount === 0 && c.deadlineSoon,
    lines: ['That assignment’s getting close. It’s getting real.'],
  },
  {
    when: (c) => c.conditionCount === 0 && c.bigWeek,
    lines: ['Big week. Doesn’t matter — one day at a time.'],
  },
  {
    when: (c) => c.conditionCount === 0 && c.hour >= 12 && c.hour < 21,
    lines: [
      'Come on mate. You know this takes five minutes.',
      'No loadout yet. Day’s already moving.',
    ],
  },
  {
    when: (c) => c.conditionCount === 0 && (c.hour >= 21 || c.hour < 3),
    lines: ['Still today until 3am. Use it.'],
  },
  {
    when: (c) => c.conditionCount === 0 && c.hour < 7,
    lines: ['Early start. Good sign.', 'Set the loadout.'],
  },
  {
    when: (c) => c.conditionCount === 0 && c.weekday === 0,
    lines: ['New week. Same deal.', 'Set the loadout.'],
  },
  {
    when: (c) => c.conditionCount === 0,
    lines: [
      'Set the loadout.',
      'Weapon day. You know what this is.',
      'The counter only goes up. Add one.',
    ],
  },
  // Loadout set, more than two remaining:
  {
    when: (c) => !c.challengeRevealed && c.hour >= 12,
    lines: ['Challenge’s still face down. Your move.'],
  },
  {
    when: (c) => c.weekday === 4 && c.hour >= 12,
    lines: ['Friday. Finish before the night starts.'],
  },
  {
    when: (c) => c.weekday >= 5,
    lines: ['Weekend. The ledger doesn’t care.'],
  },
  {
    when: (c) => c.eventCount === 0,
    lines: ['Quiet day on paper. Make it count anyway.'],
  },
  {
    when: (c) => c.eventCount >= 4,
    lines: ['Full day. You’ve had worse.'],
  },
  {
    when: (c) => c.hour >= 21 || c.hour < 3,
    lines: ['Still today until 3am. Use it.'],
  },
  {
    when: () => true,
    lines: ['Loadout’s set. Go be somewhere else.', 'Half done. Don’t stall now.'],
  },
]

/** Line shown after using the evening "set tomorrow" affordance. */
export const TOMORROW_SET_LINE = 'Tomorrow’s set. Sleep on it.'

export function coachLine(ctx: VoiceContext): string {
  const rule = rules.find((r) => r.when(ctx))!
  return rule.lines[dayHash(ctx.day, 97) % rule.lines.length]
}
