import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diffSignal, classify, parseFile } from '../src/data.js'
import { analyze } from '../src/diagnostics.js'
test('Python division changes survive comments and quoted markers', () => {
  for (const language of ['Python 3', 'PyPy 3', 'py']) {
    assert.equal(
      diffSignal('s="#" ; x=n//2 # old', 's="#" ; x=n//3 # new', language)?.[0],
      2,
    )
    assert.equal(diffSignal('x=1', 'x=1 # long long sort()', language), null)
  }
  for (const lang of ['C', 'C++', 'Java']) {
    assert.equal(
      diffSignal('x=1;', 'x=1; /* long long\nsort(a); */', lang),
      null,
    )
    assert.equal(
      diffSignal(
        'url="http://host"; int x;',
        'url="http://host"; long long x;',
        lang,
      )?.[0],
      3,
    )
  }
})
test('negated, uncertain and mixed notes defer to other evidence', () => {
  const note = (notes) => classify({ verdict: 'WA', notes }).type
  for (const s of [
    'This was not an overflow',
    'slowly',
    'not slow',
    'no boundary error',
    'overflow or typo',
    'maybe overflow',
    'overflow was not the issue',
    'not an off-by-one',
    'wasn’t overflow',
    'slow algorithm or overflow?',
  ])
    assert.equal(note(s), 5, s)
  assert.equal(note('not an overflow, but a typo'), 1)
  assert.equal(note('slow'), 4)
  assert.equal(
    classify({ verdict: 'WA', notes: 'not overflow', failedTest: 3 }).type,
    0,
  )
})
test('ambiguous dates and invalid calendars fail across all formats', () => {
  for (const date of [
    '03/04/2025',
    '2025-02-29',
    'March 4 2025',
    '2025-04-31T08:00:00Z',
  ])
    assert.throws(
      () => parseFile('date,problem,verdict\n' + date + ',A,AC'),
      /ISO 8601/,
    )
  assert.throws(
    () =>
      parseFile(
        JSON.stringify({
          contests: [{ contest_id: 1, start_time: '03/04/2025' }],
          submissions: [
            { contest_id: 1, minute: 2, problem: 'A', verdict: 'AC' },
          ],
        }),
        true,
      ),
    /ISO 8601/,
  )
  for (const date of [
    '1741046400',
    '1741046400000',
    '2025-03-04',
    '2025-03-04T05:30:00+05:30',
  ])
    assert.equal(
      parseFile('date,problem,verdict\n' + date + ',A,AC')[0].date,
      '2025-03-04T00:00:00.000Z',
    )
})
for (const [lang, code, title] of [
  [
    'cpp',
    'void f(int n){ vector<int> v(n); for(int i=0;i<=n;i++) v[i]=0; }',
    'Off-by-one error',
  ],
  [
    'cpp',
    'void f(vector<int>& v){for(int i=0;i<=v.size();++i){cout<<v[i];}}',
    'Off-by-one error',
  ],
  [
    'c',
    'void f(int n){ int a[n]; for(int i=0;i<=n;i++) a[i]=1; }',
    'Off-by-one error',
  ],
  [
    'cpp',
    'void f(int x, int y){ long long s=0; s += x * y; }',
    'Possible integer overflow',
  ],
  [
    'cpp',
    'void f(int x){ int total; total += x; }',
    'Uninitialized accumulator',
  ],
  ['py', 'for i in range(len(a)+1):\n    print(a[i])', 'Index out of range'],
  ['py', 'for i in range(len(a)):\n    print(a[i+1])', 'Index out of range'],
])
  test(title + ' ' + code, () =>
    assert.ok(analyze(code, lang).some((x) => x.title === title)),
  )
test('safe guards, widened products and initialized variables stay clean', () => {
  for (const code of [
    'void f(int n){int a[n+1]; for(int i=0;i<=n;i++) a[i]=0;}',
    'void f(int n){ vector<int> v(n); for(int i=0;i<=n;i++) if(i<n) v[i]=0; }',
    'void f(int x,int y){ long long s=0; s+=1LL*x*y; }',
    'void f(long long x,int y){long long s=0; s+=x*y;}',
    'void f(int x){int total; total=0;total+=x;}',
    'void f(){static int sum;sum+=1;}',
  ])
    assert.deepEqual(analyze(code, 'cpp'), [], code)
  for (const code of [
    'for i in range(len(a)-1):\n    print(a[i+1])',
    'for i in range(len(a)+1):\n    if i<len(a): print(a[i])',
  ])
    assert.deepEqual(analyze(code, 'py'), [])
})
