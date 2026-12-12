import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseFile, classify, today, demo, fromCF, csv } from '../src/data.js'
import {
  prepare,
  stats,
  pressure,
  contestStats,
  patterns,
  levels,
  bins,
} from '../src/analytics.jsx'
const item = {
  problem: 'Q1',
  date: '2026-03-12',
  verdict: 'WA',
  duration: 120,
  contest: 'Round',
  minute: 8,
  difficulty: 1200,
}
test('Weak evidence stays unclassified and review overrides win', () => {
  assert.equal(classify(item).type, 5)
  assert.equal(classify({ ...item, verdict: 'TLE' }).type, 4)
  assert.equal(classify({ ...item, notes: 'off-by-one' }).type, 0)
  assert.equal(classify({ ...item, notes: 'off-by-one', override: 1 }).type, 1)
  assert.equal(classify({ ...item, verdict: 'AC', override: 3 }).type, -1)
})
test('Code comparison supports all five failure classes', () => {
  for (const [source, fixed, index] of [
    ['i <= n', 'i < n', 0],
    ['read(a);', 'a.clear();read(a);', 1],
    ['find(a);', 'sort(a);find(a);', 2],
    ['int x;', 'long long x;', 3],
    ['for (int i=0;i<n;i++) find(i);', 'lower_bound(a,b,k);', 4],
  ])
    assert.equal(classify({ ...item, source, fixed }).type, index)
})
test('CSV round trip and JSON validation', () => {
  const data = demo()
  const next = parseFile(csv(data))
  assert.equal(data.length, next.length)
  assert.deepEqual(
    prepare(data).map((r) => r.type),
    prepare(next).map((r) => r.type),
  )
  assert.equal(parseFile(JSON.stringify([item]), true)[0].verdict, 'WA')
  assert.throws(() =>
    parseFile(JSON.stringify([{ ...item, minute: 123 }]), true),
  )
  assert.throws(() => parseFile('date,problem,verdict\n2026-02-02,X,XX'))
})
test('Competition timeline, estimated solves, retries and final-quarter cutoffs', () => {
  const data = prepare([
    item,
    { ...item, minute: 20, verdict: 'AC' },
    { ...item, minute: 90, problem: 'Q2' },
  ])
  const round = contestStats(data)[0]
  assert.equal(round.abandoned, 1)
  assert.equal(round.retries, 1)
  assert.equal(pressure(data)[3].rows.length, 1)
  assert.equal(stats(data).time, 20)
  assert.equal(levels(data)[0].value, 50)
  assert.equal(patterns(data)[0].problems, 2)
})
test('Demo metrics reconcile across all weekly buckets', () => {
  const end = today(),
    rows = prepare(demo()).filter((x) => x.day > end - 90)
  const all = stats(rows),
    weeks = bins(rows, end - 89, end, 7)
  assert.equal(
    weeks.reduce((sum, w) => sum + w.count + w.failed, 0),
    rows.length,
  )
  assert.equal(all.solved, 285)
  assert.equal(all.failed, 102)
  assert.ok(patterns(rows).some((p) => p.contests > 1 && p.topics.length > 1))
  assert.equal(contestStats(rows).length, 18)
})
test('Codeforces separates practice from finished rounds and skips unfinished contests', () => {
  const s = {
    id: 123,
    contestId: 12,
    problem: { name: 'A', index: 'C', tags: [] },
    creationTimeSeconds: 1730000000,
    author: { participantType: 'CONTESTANT' },
    verdict: 'OK',
    relativeTimeSeconds: 300,
  }
  const data = fromCF({
    status: [
      s,
      { ...s, id: 124, author: { participantType: 'PRACTICE' } },
      { ...s, id: 125, contestId: 20 },
    ],
    contests: [
      { id: 12, phase: 'FINISHED', durationSeconds: 7200, name: 'Round' },
      { id: 20, phase: 'CODING' },
    ],
  })
  assert.equal(data.length, 2)
  assert.equal(data[0].minute, 5)
  assert.equal(data[1].contest, '')
})

test('Nested JSON combines timezone-aware contest starts with attempt minutes and compares fixes', () => {
  const contests = [
    {
      contest_id: 12,
      name: 'Test round',
      start_time: '2025-11-01T20:00:00+05:30',
      duration_minutes: 120,
    },
  ]
  const base = {
    contest_id: 12,
    problem_id: '12A',
    title: 'Test',
    language: 'C++',
    tags: ['math', 'arrays'],
  }
  const submissions = [
    {
      ...base,
      submission_id: 1,
      minutes_from_start: 6,
      verdict: 'WRONG_ANSWER',
      source_code: 'int total;',
    },
    {
      ...base,
      submission_id: 2,
      minutes_from_start: 12,
      verdict: 'ACCEPTED',
      source_code: 'long long total;',
    },
    {
      ...base,
      problem_id: '12B',
      submission_id: 3,
      minutes_from_start: 14,
      verdict: 'WRONG_ANSWER',
      source_code: 'for(i=1; i < n - 1; i++)',
    },
    {
      ...base,
      problem_id: '12B',
      submission_id: 4,
      minutes_from_start: 17,
      verdict: 'ACCEPTED',
      source_code: 'for(i=1; i < n; i++)',
    },
    {
      ...base,
      problem_id: '12C',
      submission_id: 5,
      minutes_from_start: 101,
      verdict: 'TIME_LIMIT_EXCEEDED',
    },
  ]
  const rows = prepare(
    parseFile(
      JSON.stringify({ contests, submissions: submissions.reverse() }),
      true,
    ),
  )
  assert.equal(rows[0].date, '2025-11-01T14:36:00.000Z')
  assert.equal(rows[0].pairedWith, '2')
  assert.deepEqual(
    rows.map((x) => x.type),
    [3, -1, 0, -1, 4],
  )
  assert.equal(rows[2].pattern, 'Off-by-one errors')
  assert.equal(rows[4].duration, 120)
  assert.equal(rows[0].topic, 'math')
  assert.equal(contestStats(rows)[0].retries, 2)
})
test('JSON errors distinguish a missing list, empty list and missing contest metadata', () => {
  assert.throws(() => parseFile('{}', true), /list of attempts/)
  assert.throws(() => parseFile('{"submissions":[]}', true), /empty/)
  assert.throws(
    () => parseFile('{"submissions":[{"contest_id":99}]}', true),
    /No contest matches ID 99/,
  )
  assert.throws(() => parseFile('{', true), /Invalid JSON/)
})
test('Attempts from other contests or languages are never used as fixes', () => {
  const rows = prepare(
    parseFile(
      JSON.stringify({
        submissions: [
          { ...item, language: 'C', source: 'int sum;', minute: 2 },
          {
            ...item,
            language: 'C++',
            source: 'long long sum;',
            verdict: 'AC',
            minute: 5,
          },
          {
            ...item,
            contest: 'Different',
            language: 'C',
            source: 'long long sum;',
            verdict: 'AC',
            minute: 8,
          },
        ],
      }),
      true,
    ),
  )
  assert.equal(rows[0].type, 5)
})
