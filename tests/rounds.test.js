import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseFile, csv, fromCF } from '../src/data.js'
import { contestStats, prepare } from '../src/analytics.jsx'
import { describeRound, worst } from '../src/rounds.jsx'
import { mergeHistory, emptyProject } from '../src/workspace.js'
test('ratings, rank, wrong before AC, level estimate and worst rounds', () => {
  const a = parseFile(
    'date,problem,verdict,contest,difficulty,rating_before,rating_after,rank\n' +
      ['A,WA', 'A,AC', 'B,AC', 'C,AC']
        .map((x) => '2025-01-01,' + x + ',Round,1200,1300,1250,4')
        .join('\n'),
  )
  const r = describeRound(contestStats(prepare(parseFile(csv(a))))[0])
  assert.equal(r.delta, -50)
  assert.equal(r.rank, 4)
  assert.equal(r.level, 1200)
  assert.equal(r.wrong, 1)
  assert.equal(worst([r])[0], r)
})
test('optional CF ratings backfill old attempts and retain notes', () => {
  const cf = {
    status: [
      {
        author: { participantType: 'CONTESTANT' },
        contestId: 1,
        id: 9,
        problem: { index: 'A', name: 'Q' },
        verdict: 'OK',
        relativeTimeSeconds: 60,
        creationTimeSeconds: 1700000000,
      },
    ],
    contests: [{ id: 1, phase: 'FINISHED', durationSeconds: 100, name: 'R' }],
  }
  const base = fromCF(cf)
  assert.equal(base[0].newRating, null)
  base[0].notes = 'keep'
  const data = fromCF({
    ...cf,
    ratings: [{ contestId: 1, oldRating: 1, newRating: 12, rank: 3 }],
  })
  const p = mergeHistory({ ...emptyProject(), data: base }, { data })
  assert.equal(p.data.length, 1)
  assert.equal(p.data[0].newRating, 12)
  assert.equal(p.data[0].notes, 'keep')
})
