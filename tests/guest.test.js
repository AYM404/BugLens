import test from 'node:test'
import assert from 'node:assert/strict'
import * as checks from '../src/diagnostics.js'

test('Pasted code needs positive evidence', () => {
  for (const [text, want] of [
    ['print(42)', 'py'],
    ['n = int(input())', 'py'],
    ['import sys\nn=sys.stdin.readline()', 'py'],
    ['public class Foo {public static void main(String[] args) {}}', 'java'],
    ['function add(a: number, b: number): number {return a+b}', 'ts'],
    ['console.log(1)', 'js'],
    ['#include <stdio.h>\nint main(){}', 'c'],
    ['#include <iostream>\nint main(){}', 'cpp'],
    ['<div>Hello</div>', 'html'],
    ['.item {color: red;}', 'css'],
    ['SELECT 1;', 'sql'],
    ['x = 3', null],
    ['// print(3)', null],
    ['a + b', null],
    ['int main() {}', null],
  ])
    assert.equal(checks.pasteLanguage(text), want, text)
})
test('Java public type and launch class can differ', () => {
  const names = checks.javaNames(
    'public class Helper {} class Solution {public static void main(String[] args){}}',
  )
  assert.equal(names.mainClass, 'Solution')
  assert.equal(names.sourceFile, 'Helper.java')
  assert.match(
    checks.javaNames('public class A { /* static void main() {} */ }').error,
    /main/,
  )
})
test('Repair input and output with explicit suggestions and protect comments', () => {
  for (const [lang, before, after] of [
    ['java', 'System.out.printIn(42);', 'System.out.println(42);'],
    ['py', 'n = input() + 1', 'n = int(input()) + 1'],
    ['js', 'console.Log(42)', 'console.log(42)'],
    ['ts', 'console.Log(42)', 'console.log(42)'],
    [
      'c',
      'int main(){int n; scanf("%d",n);}',
      'int main(){int n; scanf("%d",&n);}',
    ],
    ['cpp', 'std::cin << n;', 'std::cin >> n;'],
  ]) {
    const issues = checks.analyze(before, lang)
    assert.equal(checks.patchText(before, issues), after)
    if (lang !== 'cpp') assert.equal(checks.batchFix(before, lang), before)
  }
  assert.deepEqual(checks.analyze('// console.Log(4)', 'js'), [])
  assert.equal(
    checks.batchFix('let n: number = "42";', 'ts'),
    'let n: number = "42";',
  )
})
test('Repeated repairs stop on valid code', () => {
  assert.equal(checks.batchFix('cout  "Hi"', 'cpp'), 'cout << "Hi";')
  assert.equal(checks.batchFix('print("hello")', 'py'), 'print("hello")')
})

test('Avoid CSS guesses for JS objects, detect Python unpacking and C input', () => {
  assert.equal(checks.pasteLanguage('const o = {x: 1};'), 'js')
  assert.equal(checks.pasteLanguage('a,b = map(int, input().split())'), 'py')
  assert.equal(checks.pasteLanguage('int main(){int x;scanf("%d",&x);}'), 'c')
  assert.equal(checks.pasteLanguage('# print(1)'), null)
})
test('Java entry and I/O capitalization require approval', () => {
  const text =
    'public class Demo { public static void Main(String[] args){ system.out.println(42); } }'
  const repaired = checks.patchText(text, checks.analyze(text, 'java'))
  assert.equal(
    repaired,
    text.replace('Main', 'main').replace('system', 'System'),
  )
  assert.equal(checks.batchFix(text, 'java'), text)
})
test('Compiler-confirmed include and namespace suggestions are explicit', () => {
  const text = 'int main(){ cout << 3; }'
  const problem = checks.compilerAdvice(
    text,
    'cpp',
    "error: use of undeclared identifier 'cout'",
  )
  assert.equal(problem.insert, '#include <iostream>\nusing std::cout;\n')
  assert.equal(checks.compilerAdvice(text, 'cpp', 'unrelated error'), null)
})
test('Avoid ambiguous paste prompts and distinguish C headers', () => {
  for (const [s, lang] of [
    ['#include <string.h>', 'c'],
    ['<T>(value: T) => value', 'ts'],
    ['interface Animal {}', null],
    ['def square(x):\n  return x*x\nconsole.log(3)', null],
  ])
    assert.equal(checks.pasteLanguage(s), lang)
})
test('Java filename follows public interface, ignoring invalid overloads', () => {
  const info = checks.javaNames(
    'public interface Example {} class A { public static void main(String[] a, int n){} } class B {public static void main(String... a){} }',
  )
  assert.equal(info.sourceFile, 'Example.java')
  assert.equal(info.mainClass, 'B')
  assert.equal(info.error, null)
})
test('Bulk fixes leave ambiguous stream comparisons and block scope alone', () => {
  for (const code of [
    'int main(){int cout = 1; if(cout < 2) return 1;}',
    'int main(){int cin = 1; if(cin > 2) return 1;}',
  ])
    assert.equal(checks.batchFix(code, 'cpp'), code)
  const code = 'if ok:\nprint(42)\nprint(43)'
  assert.equal(checks.batchFix(code, 'py'), code)
})
