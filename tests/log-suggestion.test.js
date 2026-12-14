import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from '../src/diagnostics.js'
import { classify, csv, parseFile } from '../src/data.js'
import { logSuggestion } from '../src/log-suggestion.js'

test('Prefill the specific syntax findings for all nine languages', () => {
  for (const [lang, code] of [
    ['cpp', 'cout  "Hi";'],
    ['c', 'int main(){printf("%d" n);}'],
    ['java', 'class Main{void f(){System.out.println("Hi" name);}}'],
    ['py', 'def f()\n  pass'],
    ['ts', 'const n: number = "oops";'],
    ['js', 'console.log(1 2)'],
    ['css', 'p {color red;}'],
    ['html', '<div>Hello</span>'],
    ['sql', 'SELEC id, FROM users;'],
  ]) {
    const issues = analyze(code, lang)
    const draft = logSuggestion(lang, issues)
    assert.equal(
      draft.verdict,
      lang === 'css' || lang === 'html' ? 'OTHER' : 'CE',
      lang,
    )
    assert.equal(draft.category, 1)
    assert.match(draft.notes, /Line 1/)
    for (const issue of issues) assert.ok(draft.notes.includes(issue.title))
  }
})
test('Current failure takes priority over other findings', () => {
  const issues = analyze('cout "Hi";', 'cpp')
  for (const [status, stderr, verdict, category] of [
    ['Runtime error', 'ArrayIndexOutOfBoundsException', 'RE', 0],
    ['Runtime error', 'IndexError: list index out of range', 'RE', 0],
    ['Runtime error', 'Array index 8 out of bounds at main.cpp:5:5', 'RE', 0],
    ['Runtime error', 'ZeroDivisionError: division by zero', 'RE', 1],
    ['Runtime error', 'integer division overflow', 'RE', 3],
    ['Runtime error', 'OutOfMemoryError', 'MLE', 4],
    ['Time limit reached', 'Stopped after 4 seconds', 'TLE', 4],
    ['Compilation error', 'TS2322', 'CE', 1],
    ['SQL error', 'no such table', 'RE', 1],
    ['SQL error', 'syntax error', 'CE', 1],
    ['Runtime error', 'Unexpected termination', 'RE', 5],
  ]) {
    const draft = logSuggestion('cpp', issues, {
      status,
      stderr,
      stdout: 'private output',
    })
    assert.equal(draft.verdict, verdict)
    assert.equal(draft.category, category)
    assert.ok(draft.notes.includes(stderr))
    assert.match(draft.notes, /Missing <</)
    assert.doesNotMatch(draft.notes, /private output/)
  }
})
test('Do not invent a verdict on success, cancellation, or a warning', () => {
  for (const status of [
    'Finished',
    'Stopped',
    'Runner error',
    'Runner unavailable',
    undefined,
  ]) {
    const clean = logSuggestion('js', [], {
      status,
      stderr: 'internal',
      stdout: 'ok',
    })
    assert.equal(clean.verdict, '')
    assert.equal(clean.notes, '')
    assert.equal(clean.category, '')
  }
  const draft = logSuggestion('py', analyze('a=[1]\nprint(a[1])', 'py'))
  assert.equal(draft.verdict, '')
  assert.equal(draft.category, 0)
  assert.match(draft.notes, /Warning · Line 2/)
})
test('Detected categories survive CSV and respect review overrides', () => {
  const attempt = {
    date: '2025-01-01',
    problem: 'Example',
    verdict: 'RE',
    notes: 'ArrayIndexOutOfBoundsException',
    detectedType: 0,
  }
  const [row] = parseFile(csv([attempt]))
  assert.equal(classify(row).type, 0)
  assert.match(classify(row).reason, /Code review/)
  assert.equal(classify({ ...row, override: 2 }).type, 2)
  assert.equal(classify({ ...row, verdict: 'AC' }).type, -1)
})
