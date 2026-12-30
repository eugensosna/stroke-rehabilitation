/**
 * Check of the hand rotation angle on recordings made with ?record=1 (docs/roll-check.md).
 *
 * Run: npm run check:roll -- --right right.json --left left.json
 * Prints a Markdown table. The recordings contain landmarks, so they must not be committed.
 */
import { readFileSync } from 'node:fs'
import { checkRoll, MAX_STALL_S, MAX_STILL_DEG, MIN_HAND_PCT, STILL_S, TURNS, type RollProblem } from '../src/dev/rollCheck'
import type { HandRecording } from '../src/types/landmarks'

const HANDS = { '--right': 'Right', '--left': 'Left' } as const
const args = process.argv.slice(2)
const rows: string[] = []
const notes: string[] = []
const PROBLEMS: Record<RollProblem, string> = {
  noHand: 'кисть не розпізнано в жодному кадрі',
  stalled: `кадри переривалися довше ніж на ${MAX_STALL_S} с — не перемикайте вкладку й не згортайте вікно`,
  noStill: `немає ${STILL_S} с поспіль із видимою кистю`,
  fewTurns: `менше ніж ${TURNS} повних поворотів туди й назад`,
}
let ok = true
const f = (v: number | null, digits = 1) => (v === null ? '—' : v.toFixed(digits))

for (let i = 0; i < args.length; i += 2) {
  const hand = HANDS[args[i] as keyof typeof HANDS]
  const file = args[i + 1]
  if (!hand || !file) {
    rows.length = 0
    break
  }
  const r = checkRoll((JSON.parse(readFileSync(file, 'utf8')) as HandRecording).frames, hand)
  ok &&= r.accepted
  rows.push(
    `| ${hand === 'Right' ? 'права' : 'ліва'} | ${f(r.leadS)} | ${f(r.durationS)} | ${f(r.fps)} | ${f(r.handPct)} | ${f(r.longestGapS, 2)} | ${f(r.reliablePct)} | ${f(r.labelPct)} ` +
      `| ${f(r.stillRangeDeg)} | ${f(r.stillSdDeg, 2)} | ${f(r.turnRangeDeg)} | ${r.turns} | ${r.problems.length > 0 ? 'повторити запис' : r.accepted ? 'так' : 'ні'} |`,
  )
  for (const p of r.problems) notes.push(`- ${hand === 'Right' ? 'права' : 'ліва'}: ${PROBLEMS[p]}`)
}

if (rows.length === 0) {
  console.error('npm run check:roll -- --right right.json --left left.json')
  process.exitCode = 2
} else {
  console.log('| Рука | До появи кисті, с | Тривалість, с | Кадр/с | Кадри з кистю, % | Найдовша втрата, с | Надійний кут, % | Правильна мітка, % | Коливання в спокої, ° | σ у спокої, ° | Розмах повороту, ° | Поворотів | Прийнятно |')
  console.log(`|${'---|'.repeat(13)}`)
  for (const row of rows) console.log(row)
  console.log(`\nКритерій: кисть не менше ніж у ${MIN_HAND_PCT} % кадрів, коливання в спокої не більше ${MAX_STILL_DEG}°.`)
  if (notes.length > 0) console.log(`\nЗапис треба повторити:\n${notes.join('\n')}`)
  if (!ok) process.exitCode = 1
}
