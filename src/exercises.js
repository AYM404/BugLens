import { logSuggestion } from './log-suggestion.js'
import { detectLanguage } from './diagnostics.js'

// Temporary evidence contains categories and revision numbers only.
export function record(seen, doc, issues, result) {
  const suggestion = logSuggestion(doc.lang, issues, result)
  if (result && !suggestion.verdict) return seen
  const category = suggestion.category
  if (!Number.isInteger(category) || category >= 5) return seen
  const { id, revision = 0, lang, inputRevision = 0 } = doc
  if (
    seen.some(
      (x) =>
        x.id === id &&
        x.lang === lang &&
        x.inputRevision === inputRevision &&
        x.revision === revision &&
        x.category === category,
    )
  )
    return seen
  return [...seen.slice(-99), { id, revision, lang, category, inputRevision }]
}

export function reconcile(rows, doc, row) {
  const category = row.override ?? row.detectedType ?? doc.suggestion?.category
  const i = rows.findLastIndex(
    (x) =>
      x.id === doc.id &&
      x.lang === doc.lang &&
      x.category === category &&
      x.revision <= (doc.revision || 0) &&
      x.revision >= (doc.fixedFrom ?? doc.revision ?? 0),
  )
  return i < 0 ? rows : rows.filter((_, index) => index !== i)
}

const syntax = {
  cpp: [
    'Which operator reads an integer?',
    'int n;\nstd::cin ___ n;',
    ['<<', '>>', '=='],
    1,
    'The extraction operator >> reads from cin. Use << to write to cout.',
  ],
  c: [
    'Which argument lets scanf store the integer?',
    'int n;\nscanf("%d", ___);',
    ['n', '*n', '&n'],
    2,
    'scanf needs the address of the integer.',
  ],
  py: [
    'Which line adds one to a whole number from input?',
    'n = input()',
    ['print(n + 1)', 'print(int(n) + 1)', 'print(n + "1")'],
    1,
    'input() returns text. Convert it before doing arithmetic.',
  ],
  java: [
    'Which file name matches the public class?',
    'public class Score {\n    public static void main(String[] args) {}\n}',
    ['Score.java', 'score.java', 'Main.java'],
    0,
    'The file name matches the public class, including capitalization.',
  ],
  js: [
    'Which call prints the value?',
    'const total = 42;',
    ['console.Log(total)', 'console.log(total)', 'Console.log(total)'],
    1,
    'JavaScript identifiers and method names are case-sensitive.',
  ],
  ts: [
    'Which expression converts numeric text to a number?',
    'const text = "42";\nconst count: number = ___;',
    ['text', 'text as unknown as number', 'Number(text)'],
    2,
    'A type assertion does not convert a runtime value. Number converts numeric text.',
  ],
  sql: [
    'Which expression matches missing scores?',
    'SELECT * FROM results WHERE ___;',
    ['score = NULL', 'score IS NULL', 'score <> NULL'],
    1,
    'Comparisons to NULL yield unknown. Test for missing values with IS NULL.',
  ],
  html: [
    'Which tag closes the inner element?',
    '<main><h1>Results___</main>',
    ['</h1>', '</h2>', '</main>'],
    0,
    'Close the most recently opened element with its matching name.',
  ],
  css: [
    'Which character separates a property and its value?',
    '.result { color ___ red; }',
    [';', '=', ':'],
    2,
    'A colon separates a CSS property and value. A semicolon ends the declaration.',
  ],
}
const common = [
  [
    'Which index selects the last element?',
    'values = [3, 9, 4, 7]   (zero-based)',
    ['4', '3', '2'],
    1,
    'Four elements have indices 0 through 3. The length is one past the last index.',
  ],
  null,
  [
    'Which input disproves the assumption that the first value is always smallest?',
    'Return the minimum of an unsorted list.',
    ['[1, 2, 3]', '[2, 2]', '[4, 1, 3]'],
    2,
    'In the last list, 1 is smaller than the first value, 4. Inspect all elements.',
  ],
  [
    'When should multiplication be widened?',
    'a = 90000, b = 60000\nBoth are signed 32-bit integers.',
    ['Before multiplying', 'After multiplying', 'Only when printing'],
    0,
    'The product is 5,400,000,000. A signed 32-bit intermediate cannot hold it.',
  ],
  [
    'How many times does visit run?',
    'for each x in n items:\n    for each y in n items:\n        visit(x, y)',
    ['n', '2n', 'n × n'],
    2,
    'Each of the n outer iterations runs all n inner iterations.',
  ],
]
export function selectQuestions(history, seen) {
  const groups = new Map()
  function add(category, lang, id, index) {
    if (!Number.isInteger(category) || category < 0 || category > 4) return
    const group = groups.get(category) || { category, ids: new Set(), count: 0 }
    group.ids.add(id)
    group.count++
    group.recent = index
    group.lang = lang
    groups.set(category, group)
  }
  history.forEach((row, i) => {
    if (!row.ok)
      add(
        row.type,
        row.language ? detectLanguage(row.language, row.source) : 'cpp',
        row.problemId || row.problem,
        i,
      )
  })
  seen.forEach((x, i) => add(x.category, x.lang, x.id, history.length + i))
  return [...groups.values()]
    .sort((a, b) => b.count - a.count || b.recent - a.recent)
    .slice(0, 3)
    .map(({ category, lang, ids, count }) => {
      const [prompt, code, options, answer, why] =
        common[category] || syntax[lang] || syntax.cpp
      return {
        category,
        lang,
        prompt,
        code,
        options,
        answer,
        why,
        count,
        recurring: ids.size > 1,
      }
    })
}
