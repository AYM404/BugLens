import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyze, detectLanguage, patchText } from '../src/diagnostics.js'

for (const [lang, original, expected] of [
  ['ts', 'let n: number = "42";', 'let n: number = 42;'],
  [
    'c',
    'int main(){int x; scanf("%d", x);}',
    'int main(){int x; scanf("%d", &x);}',
  ],
  ['cpp', 'cout  "Hi"', 'cout << "Hi";'],
  ['cpp', 'int main(){ std::cout  "Hi"; }', 'int main(){ std::cout << "Hi"; }'],
  ['cpp', 'std::cerr "A" << x; cin n;', 'std::cerr << "A" << x; cin >> n;'],
  ['cpp', 'cout < "Hi"; cin << n;', 'cout << "Hi"; cin >> n;'],
  ['cpp', 'cout << "Hi" name;', 'cout << "Hi" << name;'],
  ['cpp', 'int main(){cout << "Hi; }', 'int main(){cout << "Hi"; }'],
  ['cpp', 'cout  "Hi"; // "bye"', 'cout << "Hi"; // "bye"'],
  ['c', 'int main(){printf("%d" n);}', 'int main(){printf("%d", n);}'],
  [
    'java',
    'class Test {void f(){ System.out.println("Hi" name); }}',
    'class Test {void f(){ System.out.println("Hi" + name); }}',
  ],
  [
    'py',
    'for i in range(len(a) + 1):\n    print(a[i])',
    'for i in range(len(a)):\n    print(a[i])',
  ],
  [
    'py',
    'for i in range(len(a)):\n    print(a[i+1])',
    'for i in range(len(a) - 1):\n    print(a[i+1])',
  ],
  ['ts', 'let count: Number = 1', 'let count: number = 1'],
  ['js', 'console.log("hi);', 'console.log("hi");'],
  ['js', 'console.log("Hi" name)', 'console.log("Hi", name)'],
  ['html', '<div><span>x</div>', '<div><span>x</span></div>'],
  ['html', '<h1>Heading</h2>', '<h1>Heading</h1>'],
  [
    'css',
    'p { color: red background: blue; }',
    'p { color: red; background: blue; }',
  ],
  ['sql', 'SELEC id, FROM users;', 'SELECT id FROM users;'],
  [
    'sql',
    'SELECT * FROM t WHERE x != NULL',
    'SELECT * FROM t WHERE x IS NOT NULL',
  ],
])
  test('Correct ' + lang + ' ' + original, () => {
    const issues = analyze(original, lang)
    assert.equal(patchText(original, issues), expected)
    assert.deepEqual(analyze(expected, lang), [])
  })
test('Valid strings, mutations, comments and optional tags stay intact', () => {
  for (const [lang, source] of [
    ['cpp', 'int main(){/* cout "Hi" */ std::cout << "Hi" " there";}'],
    ['cpp', 'std::cout << "cout \\"Hi\\"" << std::endl;'],
    ['py', 'a=[1,2]\nprint(a[-1])'],
    ['py', 'a=[]\na.append(42)\nprint(a[0])'],
    ['js', 'const a = [1, 2]; a.push(3); console.log(a[2])'],
    ['ts', 'const x: string = "let x: Number = 2"'],
    ['html', '<ul><li>Item<li>Another</ul><br><input disabled>'],
    ['sql', "SELECT 'SELEC x, FROM y' AS sample; -- SELECT FROM t"],
    ['css', 'p { color: blue; /* color red */ }'],
  ])
    assert.deepEqual(analyze(source, lang), [], source)
})
test('Report bounds without guessing a replacement for an arbitrary index', () => {
  for (const [lang, code] of [
    ['cpp', 'int a[] = {1, 2}; cout << a[5];'],
    ['cpp', 'std::vector<int> a(2); cout << a.at(5);'],
    ['c', 'int main(){int a[2];return a[5];}'],
    ['java', 'class Example{int[] a=new int[2];int n=a[5];}'],
    ['py', 'a = [1, 2]\nprint(a[5])'],
    ['js', 'const a=[1,2]; console.log(a[5]);'],
    ['ts', 'let a: number[]=[1, 2]; console.log(a[5]);'],
  ]) {
    const issue = analyze(code, lang).find(
      (x) => x.title === 'Array index out of bounds',
    )
    assert.ok(issue, code)
    assert.equal(code.slice(issue.from, issue.to), '5')
    assert.equal(issue.insert, undefined)
  }
})
test('Language selection distinguishes Java and JavaScript', () => {
  for (const [name, lang] of [
    ['JavaScript (Node.js)', 'js'],
    ['index.ts', 'ts'],
    ['Java 21', 'java'],
    ['SQLite', 'sql'],
    ['page.HTML', 'html'],
    ['CSS', 'css'],
  ])
    assert.equal(detectLanguage(name), lang)
})
