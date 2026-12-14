import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyze, patchText, explainAttempt } from '../src/diagnostics.js'
import { sampleDoc, readSources } from '../src/review.jsx'

for (const lang of [
  'c',
  'cpp',
  'java',
  'py',
  'ts',
  'js',
  'html',
  'css',
  'sql',
]) {
  test(
    'Editor can open, diagnose and correct the ' + lang + ' example',
    async () => {
      const doc = sampleDoc(lang)
      const [loaded] = await readSources([new File([doc.text], doc.name)])
      assert.equal(loaded.lang, lang)
      const issues = analyze(loaded.text, lang)
      assert.ok(issues.length)
      assert.ok(
        issues.every(
          (x) =>
            x.message.includes('line ' + x.line) ||
            x.message.includes('Line ' + x.line),
        ),
      )
      const fixed = patchText(doc.text, issues)
      assert.deepEqual(analyze(fixed, lang), [])
    },
  )
}
test('Missing comma reports the precise line and column and keeps comments intact', () => {
  const doc = '\n'.repeat(36) + 'print(1 2) # 9 8'
  const [x] = analyze(doc, 'py')
  assert.equal(x.line, 37)
  assert.equal(x.title, 'Missing comma')
  assert.equal(x.column, 8)
  assert.ok(x.message.includes('line 37'))
  assert.equal(patchText(doc, [x]), doc.replace('1 2', '1, 2'))
})
test('No changes for strings, comments, valid syntax or escaped quotes', () => {
  for (const [lang, doc] of [
    [
      'cpp',
      'int main(){\n// if (x = y)\n std::cout << "[(//" << std::endl;\n}',
    ],
    ['c', 'int main(void){ printf("Hi" " world"); return 0; }'],
    ['py', 'print("hello" " world")\n# [if 2/0'],
    ['java', 'class Test { String hello = "example; }"; }'],
  ])
    assert.deepEqual(analyze(doc, lang), [])
})
test('Flag incomplete code without inventing a missing value', () => {
  const doc = 'int main(){ int x = ; }'
  const issues = analyze(doc, 'cpp')
  assert.equal(issues[0].title, 'Missing value')
  assert.equal(patchText(doc, issues), doc)
})
test('Syntax suggestions handle semicolons, brackets and indents', () => {
  for (const [lang, doc] of [
    ['cpp', 'int main(){\n int x = 10\n cout << x << endl;\n return 0;\n}'],
    [
      'java',
      'class Main {public static void main(String[] args){System.out.println(4)}}',
    ],
    ['py', 'def fun():\nprint(1)'],
    ['c', 'int main(){\nreturn 1;'],
  ]) {
    const issues = analyze(doc, lang)
    assert.ok(issues.length)
    assert.equal(analyze(patchText(doc, issues), lang).length, 0)
  }
})
test('Imported history describes the changed line and its consequence', () => {
  const diagnosis = explainAttempt({
    type: 0,
    reason:
      'Possible cause from code comparison. The fix changes comparison bounds by one.',
    source: '// example\nfor(int i=0;i<n-1;i++)',
    fixed: '// example\nfor(int i=0;i<n;i++)',
  })
  assert.match(diagnosis, /line 2/)
  assert.match(diagnosis, /last value/)
})
test('Editor rejects unsupported formats', async () => {
  await assert.rejects(
    readSources([new File(['text'], 'file.txt')]),
    /Choose a/,
  )
})
