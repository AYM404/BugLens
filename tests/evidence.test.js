import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  classify,
  evidence,
  fromCF,
  parseFile,
  csv,
  tagsOf,
} from '../src/data.js'
import { byTag, prepare, patterns } from '../src/analytics.jsx'
for (const [verdict, failedTest, tags, type, pattern] of [
  ['WA', 1, [], 1, /Early/],
  ['RE', 2, [], 1, /Early/],
  ['WA', 3, [], 0, /edge/],
  ['WA', 10, ['dp'], 3, /overflow/],
  ['WA', 10, [], 2, /assumption/],
  ['TLE', 1, [], 4, /algorithm/],
  ['TLE', 15, [], 4, /constant/],
  ['RE', 4, [], 0, /access/],
  ['MLE', 5, [], 4, /memory/],
  ['WA', null, [], 5, /Unclassified/],
])
  test(verdict + ' test ' + failedTest + ' ' + tags, () => {
    const r = classify({ verdict, failedTest, tags })
    assert.equal(r.type, type)
    assert.match(r.pattern, pattern)
    assert.ok(r.confidence)
    if (failedTest) assert.match(r.reason, /test #/)
  })
test('limits, priority, totals and uncertainty', () => {
  const x = {
    verdict: 'WA',
    failedTest: 3,
    totalTests: 41,
    memoryConsumedBytes: 96,
    memoryLimitBytes: 100,
  }
  assert.equal(classify(x).type, 4)
  assert.equal(evidence(x), 'WA on test #3 of 41')
  const diff = { ...x, source: 'int i;', fixed: 'long long i;' }
  assert.equal(classify(diff).type, 3)
  assert.equal(classify({ ...diff, notes: 'boundary' }).type, 0)
  assert.equal(classify({ ...diff, notes: 'boundary', override: 5 }).type, 5)
  assert.equal(
    classify({ ...x, failedTest: 10, memoryLimitBytes: null }).type,
    0,
  )
})
test('Codeforces signals and all tags survive CSV and JSON', () => {
  const [row] = fromCF({
    contests: [],
    status: [
      {
        id: 1,
        contestId: 2,
        problem: {
          index: 'B',
          tags: ['math', 'dp', 'math'],
          rating: 1300,
          name: 'Example',
        },
        creationTimeSeconds: 1700000000,
        author: { participantType: 'PRACTICE' },
        verdict: 'WRONG_ANSWER',
        passedTestCount: 2,
        timeConsumedMillis: 12,
        memoryConsumedBytes: 2048,
        programmingLanguage: 'C++',
      },
    ],
  })
  for (const x of [
    row,
    ...parseFile(csv([row])),
    ...parseFile(JSON.stringify([row]), true),
  ]) {
    assert.equal(x.failedTest, 3)
    assert.equal(x.timeConsumedMillis, 12)
    assert.equal(x.memoryConsumedBytes, 2048)
    assert.deepEqual(tagsOf(x), ['math', 'dp'])
    assert.equal(x.primaryTopic, 'math')
    assert.equal(byTag([x]).length, 2)
    assert.equal(patterns(prepare([x]))[0].topics.length, 2)
  }
  assert.throws(() =>
    parseFile('date,problem,verdict,failed_test\n2024-01-01,A,WA,-1'),
  )
})
