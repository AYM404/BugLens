import Papa from 'papaparse'
export const DAY = 86400000
export const day = (d) => Math.floor(new Date(d).getTime() / DAY)
export const today = () => day(Date.now())
export const fmt = (d, year = false) =>
  new Date(d * DAY).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: year ? 'numeric' : undefined,
    timeZone: 'UTC',
  })
export const types = [
  {
    name: 'Boundary errors',
    short: 'Boundary',
    color: '#38bdf8',
    action:
      'Test the minimum, maximum and one value beyond each boundary before submitting your next 5 solutions.',
    patterns: ['Off-by-one errors', 'Missing edge cases'],
    rx: /off.by.one|boundary|out.of.(bounds|range)|edge case|empty input|zero.index|indexerror|n\s*=+\s*1\b/i,
  },
  {
    name: 'Implementation',
    short: 'Implementation',
    color: '#7478f6',
    action:
      'Dry-run 5 solutions with two consecutive test cases and check that all state resets between them.',
    patterns: ['State not reset', 'Incorrect indexing'],
    rx: /reset|stale|typo|indexing|syntax|uninitiali|implementation|forgot|initialization/i,
  },
  {
    name: 'Wrong assumptions',
    short: 'Assumptions',
    color: '#2dd4bf',
    action:
      'For your next 5 problems, write down one assumption and try to break it with a small counterexample.',
    patterns: ['Invalid greedy choice', 'Assuming sorted input'],
    rx: /assum|counterexample|greedy|invariant|sorted input|incorrect logic/i,
  },
  {
    name: 'Integer overflow',
    short: 'Overflow',
    color: '#c084fc',
    action:
      'Calculate the largest possible intermediate product in 5 math problems. Widen operands before multiplication.',
    patterns: ['32-bit overflow', 'Overflow in multiplication'],
    rx: /overflow|32.bit|int64|long long|widen|precision loss/i,
  },
  {
    name: 'Complexity',
    short: 'Complexity',
    color: '#f59e0b',
    action:
      'Estimate worst-case operations and memory for 5 problems before coding. Compare each estimate with the limits.',
    patterns: ['Quadratic loops', 'Excess memory use'],
    rx: /complexity|quadratic|nested loop|memory limit|time limit|slow|timeout/i,
  },
  {
    name: 'Unclassified',
    short: 'Unclassified',
    color: '#8c94a5',
    action:
      'Review 5 unsuccessful submissions. Add a note about the failing test or the fix for each one.',
    patterns: ['Needs review'],
    rx: /$^/,
  },
]
export const verdicts = {
  AC: 'Accepted',
  WA: 'Wrong answer',
  RE: 'Runtime error',
  TLE: 'Time limit exceeded',
  MLE: 'Memory limit exceeded',
  CE: 'Compilation error',
  PE: 'Presentation error',
  OTHER: 'Other failure',
}
const aliases = {
  OK: 'AC',
  ACCEPTED: 'AC',
  WRONG_ANSWER: 'WA',
  RUNTIME_ERROR: 'RE',
  TIME_LIMIT_EXCEEDED: 'TLE',
  MEMORY_LIMIT_EXCEEDED: 'MLE',
  COMPILATION_ERROR: 'CE',
  PRESENTATION_ERROR: 'PE',
}
// Compare short before/after snippets as text only. No user code is executed.
export function diffSignal(source, fixed) {
  if (!source || !fixed || source === fixed) return null
  const compact = (x) => x.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ')
  const before = compact(source),
    after = compact(fixed)
  const count = (s, re) => (s.match(re) || []).length
  const wide = /\b(long long|int64_t|long|BigInt|BigInteger|1LL)\b/g
  if (count(after, wide) > count(before, wide))
    return [
      3,
      'The fix introduces wider arithmetic. Check the largest intermediate value.',
    ]
  const bound = /(<|>|<=|>=)\s*([a-zA-Z_]\w*)\s*(?:[+-]\s*1\b)?/g
  const stripBound = (s) => s.replace(bound, '$1$2').replace(/\s/g, '')
  if (
    before.replace(/\s/g, '') !== after.replace(/\s/g, '') &&
    stripBound(before) === stripBound(after)
  )
    return [
      0,
      'The fix changes comparison bounds by one. Test the first and last valid indices.',
    ]
  const signs = /<=|>=|(?<![<>=])<(?![<=])|(?<![<>=])>(?![>=])/g
  if (
    before.replace(signs, '?') === after.replace(signs, '?') &&
    before !== after
  )
    return [0, 'The fix changes comparison bounds. Test both endpoints.']
  if (
    count(after, /\b(if|while)\s*\([^)]*(?:==|<=)\s*[01]\s*\)/g) >
    count(before, /\b(if|while)\s*\([^)]*(?:==|<=)\s*[01]\s*\)/g)
  )
    return [
      0,
      'The fix adds a check for zero or one. Verify the smallest input.',
    ]
  if (
    count(after, /\b(sort|sorted)\s*\(/g) >
    count(before, /\b(sort|sorted)\s*\(/g)
  )
    return [
      2,
      'The fix adds sorting. Check whether the original algorithm assumed ordered input.',
    ]
  if (
    count(before, /\b(for|while)\s*\(/g) >
      count(after, /\b(for|while)\s*\(/g) &&
    /\b(binary_search|lower_bound|upper_bound|bisect|unordered_map|set|dict|sort)\b/.test(
      after,
    )
  )
    return [
      4,
      'The fix removes a loop and uses a search, sort or keyed collection. Check worst-case growth.',
    ]
  if (
    count(after, /\b(clear|reset|memset|fill)\s*\(/g) >
    count(before, /\b(clear|reset|memset|fill)\s*\(/g)
  )
    return [
      1,
      'The fix adds a reset. Check for state left over from previous test cases.',
    ]
  return null
}
export function classify(s) {
  if (s.verdict === 'AC') return { type: -1 }
  let type = types.findIndex((t) => s.notes && t.rx.test(s.notes))
  let reason = 'Matched the submission note'
  if (type < 0 && s.source && s.fixed) {
    const match = diffSignal(s.source, s.fixed)
    if (match) {
      type = match[0]
      reason = 'Possible cause from code comparison. ' + match[1]
    }
  }
  if (type < 0) {
    reason = 'Inferred from the verdict'
    type = { TLE: 4, MLE: 4, CE: 1, PE: 1 }[s.verdict] ?? 5
    if (type === 5)
      reason =
        'The verdict alone does not identify the cause. Add notes or choose a category.'
  }
  const manual = Number.isInteger(s.override) && types[s.override]
  if (manual) {
    type = s.override
    reason = 'Manually classified'
  }
  const patterns = types[type].patterns
  let pattern = patterns.find((p) =>
    s.notes?.toLowerCase().includes(p.toLowerCase()),
  )
  if (!pattern && type === 0)
    pattern =
      /off.by.one/i.test(s.notes) || reason.includes('comparison bounds')
        ? patterns[0]
        : patterns[1]
  if (!pattern && type === 4)
    pattern = s.verdict === 'MLE' ? patterns[1] : 'Time complexity'
  return { type, pattern: pattern || types[type].name, reason }
}
const details = [
  [
    'The loop stops one element early for the last valid index.',
    'The solution fails on a single-element array.',
  ],
  [
    'Values from the previous test case leak into the next one.',
    'The update uses the position instead of the mapped index.',
  ],
  [
    'Choosing the largest value first fails on a three-element counterexample.',
    'The input order changes the result when the same values are shuffled.',
  ],
  [
    'The accumulated sum exceeds the signed integer limit.',
    'The product is computed before conversion to a wider type.',
  ],
  [
    'Checking every pair exceeds the time limit at the maximum input size.',
    'The full state table exceeds the memory limit.',
  ],
]
const topics = [
  'Arrays',
  'Binary search',
  'Greedy',
  'Math',
  'Dynamic programming',
  'Graphs',
  'Strings',
  'Sorting',
  'Number theory',
  'Two pointers',
]
const first = [
  'Shifting',
  'Binary',
  'Lost',
  'Hidden',
  'Alternating',
  'Lucky',
  'Divisible',
  'Beautiful',
  'Magic',
  'Balanced',
  'Minimum',
  'Maximum',
  'Equal',
  'Perfect',
  'Strange',
  'Infinite',
  'Circular',
  'Nested',
  'Split',
  'Missing',
  'Closest',
  'Colorful',
  'Long',
  'Shortest',
  'Parallel',
  'Growing',
  'Secret',
  'Counting',
  'Distant',
  'Reversed',
  'Flipping',
  'Stable',
  'Simple',
  'Fast',
  'Special',
  'Distinct',
  'Final',
  'Broken',
  'Double',
  'Rotating',
]
const second = [
  'Pairs',
  'Segments',
  'Paths',
  'Numbers',
  'Sequences',
  'Trees',
  'Substrings',
  'Permutations',
  'Divisors',
  'Windows',
  'Queries',
  'Operations',
  'Groups',
  'Sets',
  'Points',
  'Cycles',
  'Letters',
  'Blocks',
  'Triples',
  'Moves',
]
export function demo(end = today()) {
  let seed = 42867,
    n = 0
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = (a) => a[Math.floor(rand() * a.length)]
  const data = []
  const solved = [
    10, 15, 13, 18, 14, 16, 19, 15, 13, 19, 17, 22, 16, 12, 18, 15, 24, 19, 22,
    16, 25, 28, 21, 24, 32, 29,
  ]
  const failed = [
    9, 12, 8, 9, 12, 7, 10, 13, 9, 10, 12, 10, 9, 6, 9, 5, 10, 7, 12, 8, 7, 11,
    6, 9, 5, 7,
  ]
  solved.forEach((ac, w) => {
    const base = end - 181 + w * 7
    const count = failed[w]
    const weeks = w % 3 === 1 ? 2 : 1
    const events = Array.from({ length: weeks }, (_, i) => ({
      contest:
        'Codeforces Round #' +
        (1018 + w + Math.floor((w + 1) / 3) + i) +
        ' (Div. ' +
        (w % 3 === 1 && i === 0 ? 3 : 2) +
        ')',
      duration: 120,
      d: base + (i === weeks - 1 ? 5 : 2),
      clock: 0,
    }))
    const attempts = events.map(
      (_, i) => [4, 3, 4, 5, 4, 3, 4, 4, 5][(w * 2 + i) % 9],
    )
    const missed = attempts.reduce((sum, x) => sum + 5 - x, 0)
    const problems = Array.from({ length: ac + missed }, (_, i) => {
      const ev = events[Math.floor(i / 5)]
      const ix = (n++ * 197) % 800
      const difficulty = ev
        ? 800 + 200 * (i % 5) + pick([0, 100, 200])
        : pick([
            800, 900, 1000, 1000, 1100, 1200, 1200, 1300, 1400, 1500, 1600,
            1700, 1800, 2000,
          ])
      return {
        problem:
          (ev ? 'ABCDE'[i % 5] + '. ' : '') +
          first[ix % 40] +
          ' ' +
          second[Math.floor(ix / 40)],
        difficulty,
        ev,
        solved: !ev || i % 5 < attempts[Math.floor(i / 5)],
        errors: 0,
      }
    })
    for (const p of problems) if (!p.solved) p.errors++
    for (let i = missed; i < count; i++) {
      let p = pick(problems.filter((p) => p.errors < 2 && p.difficulty >= 1000))
      if (rand() < 0.24) p = pick(problems.filter((p) => p.ev && p.errors < 3))
      p.errors++
    }
    problems.forEach((p) => {
      const { problem, difficulty, ev } = p
      const r = rand()
      const type = r < 0.35 ? 0 : r < 0.59 ? 1 : r < 0.77 ? 2 : r < 0.91 ? 3 : 4
      const topic = p.errors
        ? pick(
            [
              [0, 0, 1, 1, 6, 9],
              [0, 4, 5, 6],
              [2, 2, 7],
              [3, 3, 8],
              [4, 5, 6],
            ][type].map((i) => topics[i]),
          )
        : pick(topics)
      const d = ev ? ev.d : base + 1 + Math.floor(rand() * 6)
      const start = ev ? ev.clock : 0
      const time = ev
        ? Math.min(
            120,
            [12, 31, 53, 78 + ((w * 7) % 25), 118][
              Number('ABCDE'.indexOf(problem[0]))
            ] + Math.round(rand() * 10 - 5),
          )
        : Math.round(5 + (difficulty - 700) / 35 + rand() * (w < 13 ? 30 : 14))
      if (ev) ev.clock = time
      for (let j = 0; j < p.errors + Number(p.solved); j++) {
        const ok = j === p.errors
        const kind = rand() < (type === 0 ? 0.8 : 0.65) ? 0 : 1
        const verdict = ok
          ? 'AC'
          : type === 4
            ? kind
              ? 'MLE'
              : 'TLE'
            : type === 3 && rand() < 0.4
              ? 'RE'
              : 'WA'
        const notes = ok
          ? ''
          : types[type].patterns[kind] + '. ' + details[type][kind]
        const minute = Math.round(
          start + ((time - start) * (j + 1)) / (p.errors + Number(p.solved)),
        )
        data.push({
          id: 'demo-' + data.length,
          date: new Date(
            d * DAY +
              ((ev ? 16 * 60 : Math.round(480 + ixTime(problem))) + minute) *
                60000,
          ).toISOString(),
          problem,
          contest: ev?.contest || '',
          topic,
          difficulty,
          verdict,
          notes,
          minute: ev ? minute : null,
          duration: ev?.duration || null,
          elapsed: time - start,
        })
      }
    })
  })
  return data
}
function ixTime(str) {
  return [...str].reduce((v, c) => (v * 31 + c.charCodeAt(0)) % 720, 0)
}
export const fields = [
  'date',
  'problem',
  'verdict',
  'contest',
  'minute',
  'duration',
  'elapsed',
  'topic',
  'difficulty',
  'notes',
  'override',
  'source',
  'fixed',
]
export function csv(rows) {
  return Papa.unparse(rows, { columns: fields, escapeFormulae: true })
}
function decodeHistory(str) {
  let json
  try {
    json = JSON.parse(str.replace(/^\uFEFF/, '').trim())
  } catch (err) {
    const at = err.message.match(/line \d+ column \d+/i)?.[0]
    throw Error(
      'Invalid JSON' +
        (at ? ' at ' + at : '') +
        '. Check the quotes, commas and brackets.',
    )
  }
  if (Array.isArray(json)) return { rows: json }
  if (!json || typeof json !== 'object')
    throw Error(
      'Expected a submission list or an object containing "submissions".',
    )
  const root = json.data?.submissions ? json.data : json
  const rows =
    root.submissions ??
    root.records ??
    root.results ??
    root.result ??
    root.data ??
    (root.verdict ? [root] : null)
  if (!Array.isArray(rows)) {
    throw Error(
      'Could not find a list of attempts. Use a JSON array or put it inside "submissions".',
    )
  }
  const rounds = new Map()
  if (root.contests != null && !Array.isArray(root.contests))
    throw Error('The "contests" field must be an array.')
  for (const [i, c] of (root.contests || []).entries()) {
    const id = c?.contest_id ?? c?.contestId ?? c?.id
    if (id == null || id === '')
      throw Error('Contest ' + (i + 1) + ' is missing contest_id.')
    if (rounds.has(String(id)))
      throw Error(
        'Duplicate contest_id ' + id + '. Each contest needs a unique ID.',
      )
    rounds.set(String(id), c)
  }
  const handle = root.user?.handle ?? json.user?.handle
  return {
    rows,
    rounds,
    handle: typeof handle === 'string' ? handle.trim() : '',
  }
}

function normalizeSubmission(row, rounds, index) {
  if (!row || typeof row !== 'object' || Array.isArray(row))
    throw Error('Record ' + (index + 1) + ' must be a submission object.')
  const isPractice = ['PRACTICE', 'VIRTUAL'].includes(
    row.author?.participantType,
  )
  const cid = isPractice ? null : (row.contest_id ?? row.contestId)
  const c = cid != null ? rounds?.get(String(cid)) : null
  const contest =
    row.contest ??
    row.contest_name ??
    c?.name ??
    (cid == null ? '' : 'Contest ' + cid)
  const minute =
    row.minute ??
    row.minutes_from_start ??
    row.minutesFromStart ??
    (cid != null && row.relativeTimeSeconds != null
      ? Number(row.relativeTimeSeconds) / 60
      : null)
  const duration =
    row.duration ??
    row.duration_minutes ??
    c?.duration_minutes ??
    c?.durationMinutes ??
    c?.duration ??
    (c?.durationSeconds != null ? Number(c.durationSeconds) / 60 : null)
  let date =
    row.date ??
    row.submitted_at ??
    row.submittedAt ??
    row.timestamp ??
    row.submission_time ??
    row.creationTimeSeconds
  if (typeof date === 'number' || /^\d{10,13}$/.test(date))
    date = Number(date) * (Number(date) < 1e11 ? 1000 : 1)
  const start =
    c?.start_time ??
    c?.startTime ??
    (c?.startTimeSeconds != null ? Number(c.startTimeSeconds) * 1000 : null)
  const base = start == null ? NaN : new Date(start).getTime()
  if (date == null && Number.isFinite(base) && minute != null && minute !== '')
    date = base + Number(minute) * 60000
  if (date == null)
    throw Error(
      'Record ' +
        (index + 1) +
        ' needs a date or a matching contest with start_time and minutes_from_start.' +
        (cid != null && !c ? ' No contest matches ID ' + cid + '.' : ''),
    )
  const obj = typeof row.problem === 'object' ? row.problem : null
  const pid =
    row.problem_id ??
    row.problemId ??
    (obj?.index ? String(row.contestId ?? '') + obj.index : '')
  const title = obj?.name ?? row.problem_name ?? row.problemName ?? row.title
  const problem =
    typeof row.problem === 'string'
      ? row.problem
      : [pid, title]
          .filter((v) => v !== null && v !== undefined && v !== '')
          .join(' · ')
  const tags = row.tags ?? obj?.tags
  const difficulty = row.difficulty ?? row.rating ?? obj?.rating
  return {
    ...row,
    date,
    problem,
    contest,
    minute,
    duration,
    tags: Array.isArray(tags)
      ? tags.filter((t) => typeof t === 'string' && t.trim())
      : [],
    topic: row.topic ?? (Array.isArray(tags) ? tags[0] : tags),
    difficulty:
      typeof difficulty === 'string' &&
      /^(easy|medium|hard|unrated)$/i.test(difficulty)
        ? null
        : difficulty,
    verdict: row.verdict ?? row.status ?? row.result,
    language: row.language ?? row.programmingLanguage,
    source: row.source ?? row.source_code ?? row.sourceCode ?? row.code,
    fixed: row.fixed ?? row.fixed_code ?? row.corrected_code,
    elapsed: row.elapsed ?? row.time_taken_minutes,
    contestId: cid ?? row.contestId,
    problemId: pid,
    submissionId: row.submission_id ?? row.submissionId ?? row.id,
  }
}

export function parseHistory(str, json) {
  let rows, rounds, handle
  if (json) {
    ;({ rows, rounds, handle } = decodeHistory(str))
  } else {
    const parsed = Papa.parse(str.trim(), {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim().toLowerCase(),
    })
    if (parsed.errors.length)
      throw Error('Invalid CSV. Check the column count and quoted values.')
    rows = parsed.data
  }
  if (!rows.length)
    throw Error('The submission list is empty. Include at least one attempt.')
  if (rows.length > 25000)
    throw Error(
      'Found ' +
        rows.length.toLocaleString('en-US') +
        ' submissions. Import up to 25,000 at a time.',
    )
  const data = rows.map((raw, i) => {
    const row = normalizeSubmission(raw, rounds, i)
    const check = (yes, f) => {
      if (!yes) throw Error('Record ' + (i + 1) + ' • Check ' + f + '.')
    }
    const num = (key) => {
      if (row[key] == null || row[key] === '') return null
      let x = Number(row[key])
      check(isFinite(x) && x >= 0, key)
      return x
    }
    check(row && typeof row === 'object', 'submission')
    const v = String(row.verdict).trim().toUpperCase().replaceAll(' ', '_')
    check(Object.hasOwn(verdicts, v) || Object.hasOwn(aliases, v), 'verdict')
    check(typeof row.problem === 'string' && row.problem.trim(), 'problem')
    check(
      (typeof row.date === 'string' || typeof row.date === 'number') &&
        Number.isFinite(day(row.date)) &&
        day(row.date) <= today() &&
        day(row.date) > -10000,
      'date',
    )
    const minute = num('minute'),
      duration = num('duration')
    if (num('override') != null)
      check(
        Number.isInteger(num('override')) && types[num('override')],
        'override',
      )
    if (duration != null)
      check(duration > 0 && minute <= duration, 'duration and minute')
    return {
      id: 'file-' + i,
      date: new Date(row.date).toISOString(),
      problem: row.problem.trim(),
      contest: String(row.contest || '').trim(),
      topic: String(row.topic || 'Untagged'),
      difficulty: num('difficulty'),
      verdict: aliases[v] || v,
      minute,
      duration,
      elapsed: num('elapsed'),
      notes: String(row.notes || ''),
      source: String(row.source || ''),
      fixed: String(row.fixed || ''),
      override: num('override'),
      tags: row.tags,
      language: String(row.language ?? ''),
      submissionId: String(row.submissionId ?? ''),
      contestId: String(row.contestId ?? ''),
      problemId: String(row.problemId ?? ''),
    }
  })
  return { data, handle }
}
export function parseFile(str, json) {
  return parseHistory(str, json).data
}
export function fromCF({ status, contests }) {
  const rounds = new Map(contests.map((c) => [c.id, c]))
  const rows = []
  for (const s of status) {
    if (!s.verdict || ['TESTING', 'SKIPPED', 'CHALLENGED'].includes(s.verdict))
      continue
    const live = ['CONTESTANT', 'OUT_OF_COMPETITION'].includes(
      s.author.participantType,
    )
    const c = live && rounds.get(s.contestId)
    if (
      live &&
      (!c ||
        c.phase !== 'FINISHED' ||
        s.relativeTimeSeconds > c.durationSeconds)
    )
      continue
    rows.push({
      id: 'cf-' + s.id,
      date: new Date(s.creationTimeSeconds * 1000).toISOString(),
      problem: s.contestId + s.problem.index + ' · ' + s.problem.name,
      contest: c ? c.name + ' #' + c.id : '',
      topic: s.problem.tags[0] || 'Untagged',
      difficulty: s.problem.rating || null,
      verdict: aliases[s.verdict] || 'OTHER',
      minute: c ? +(s.relativeTimeSeconds / 60).toFixed(1) : null,
      duration: c ? c.durationSeconds / 60 : null,
      elapsed: null,
      notes: '',
      url:
        'https://codeforces.com/contest/' + s.contestId + '/submission/' + s.id,
    })
  }
  if (!rows.length)
    throw Error('No completed rounds or practice submissions found.')
  return rows
}
