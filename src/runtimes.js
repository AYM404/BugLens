const clang = [
  '@live-codes/clang-wasm/dist/clang-wasm.global.js',
  ...[
    'runtime-manifest.v1.json',
    'bin/clang.wasm.gz',
    'bin/lld.wasm.gz',
    'bin/memfs.wasm.gz',
    'bin/sysroot.tar.gz',
  ].map((file) => '@live-codes/clang-wasm/assets/' + file),
]
export const runtimes = {
  cpp: clang,
  c: clang,
  java: [
    'worker-java.js',
    'teavm/compiler.wasm',
    'teavm/compiler.wasm-deobfuscator.wasm',
    'teavm/compile-classlib-teavm.bin',
    'teavm/runtime-classlib-teavm.bin',
  ].map((file) => '@live-codes/java-wasm/dist/' + file),
  py: [
    'pyodide.asm.js',
    'pyodide.js',
    'pyodide.asm.wasm',
    'python_stdlib.zip',
    'pyodide-lock.json',
  ].map((file) => 'pyodide/' + file),
  js: [],
  ts: ['typescript/lib/typescript.js', 'ts-libs.json'],
  sql: ['sql.js/dist/sql-wasm-browser.js', 'sql.js/dist/sql-wasm-browser.wasm'],
}
export const fileName = (path) => path.split('/').pop()
