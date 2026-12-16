/* global clangWasm, ts, loadPyodide, initSqlJs, importScripts */
// Last script in the worker. The Java package supplies its own message loop.
;(() => {
  const javaWorker = self.onmessage
  const send = self.postMessage.bind(self)
  const baseUrl = 'https://runtime.invalid/'
  const limit = 32768
  function finish(
    status,
    stdout = '',
    stderr = '',
    exitCode = status === 'Finished' ? 0 : 1,
  ) {
    const clip = (s) =>
      s.length > limit ? s.slice(0, limit - 20) + '\n[Output truncated]' : s
    send({
      type: 'result',
      status,
      stdout: clip(stdout),
      stderr: clip(stderr),
      exitCode,
    })
  }
  // Clang emits calls to these UBSan hooks. WASI has no native sanitizer
  // runtime, so supply the abort handlers for the enabled checks.
  const handlers = String.raw`
#include <stdio.h>
#include <stdlib.h>
#ifdef __cplusplus
extern "C" {
#endif
struct CTLocation {const char *file; unsigned line, column;};
void __ubsan_handle_out_of_bounds_abort(struct CTLocation *loc, unsigned index){
    fprintf(stderr, "Array index %d out of bounds at %s:%u:%u\n", (int)index, loc->file, loc->line, loc->column);
    exit(1);
}
void __ubsan_handle_divrem_overflow_abort(struct CTLocation *loc, unsigned left, unsigned right){
    fprintf(stderr, "%s at %s:%u:%u\n", right ? "Integer division overflow" : "Division by zero", loc->file, loc->line, loc->column);
    exit(1);
}
#ifdef __cplusplus
}
#endif
`
  function prepareNative(lang) {
    return clangWasm.createCompiler(lang, {
      baseUrl,
      compileArgs: [
        '-O0',
        '-fsanitize=array-bounds,integer-divide-by-zero',
        '-D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_DEBUG',
      ],
    })
  }
  async function native(lang, source, input, compiler) {
    try {
      // libc++ normally traps without forwarding the reason to WASI.
      const prefix =
        lang === 'cpp'
          ? `[[noreturn]] void ct_fatal(const char*,...);
#define _LIBCPP_VERBOSE_ABORT(...) ::ct_fatal(__VA_ARGS__)
#line 1 "main.cpp"
`
          : ''
      const fatal =
        lang === 'cpp'
          ? `
#include <stdarg.h>
void ct_fatal(const char*fmt,...){
    va_list args;
    va_start(args,fmt);
    vfprintf(stderr,fmt,args);
    va_end(args);
    exit(1);
}
`
          : ''
      const result = await compiler.run(
        prefix + source + '\n#line 1 "buglens-runtime"\n' + handlers + fatal,
        input,
      )
      if (result.errors.length)
        return finish('Compilation error', '', result.errors.join('\n'))
      return finish(
        result.exitCode ? 'Runtime error' : 'Finished',
        result.stdout,
        result.stderr,
        result.exitCode,
      )
    } catch (e) {
      if (e instanceof WebAssembly.RuntimeError)
        return finish(
          'Runtime error',
          '',
          'WebAssembly trap: ' +
            e.message +
            '. Check memory access, container bounds and failed assertions.',
        )
      throw e
    } finally {
      compiler.dispose()
    }
  }

  function preparePython() {
    return loadPyodide({
      indexURL: baseUrl,
      jsglobals: Object.create(null),
      stdout: () => {},
      stderr: () => {},
    })
  }
  async function python(source, input, py) {
    py.globals.set('_source', source)
    py.globals.set('_input', input)
    const result = py.runPython(`
import io, sys, traceback, json
class Output(io.StringIO):
    def write(self, s):
        if self.tell()+len(s)>32768:
            raise ValueError("Output limit exceeded")
        return super().write(s)
def run_program():
    out, err = Output(), Output()
    sys.stdin,sys.stdout,sys.stderr=io.StringIO(_input),out,err
    status, code, message = "Finished", 0, ""
    try:
        program=compile(_source,"main.py","exec")
        exec(program,{"__name__":"__main__","__file__":"main.py"})
    except SystemExit as e:
        code = e.code if isinstance(e.code,int) else int(e.code is not None)
        if code:
            status = "Runtime error"
            message = str(e)
    except BaseException as e:
        status,code = ("Compilation error" if isinstance(e,SyntaxError) else "Runtime error"),1
        message="".join(traceback.format_exception(type(e),e,e.__traceback__.tb_next))
    return json.dumps([status,out.getvalue(),err.getvalue()+message,code])
run_program()
`)
    finish(...JSON.parse(result))
  }

  function typecheck(source, libs) {
    const options = {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
      strict: true,
      skipLibCheck: true,
      lib: ['lib.es2022.d.ts', 'lib.webworker.d.ts'],
      types: [],
    }
    const files = {
      ...JSON.parse(new TextDecoder().decode(libs)),
      'main.ts': source,
      'input.d.ts':
        'declare const stdin: string; declare function readline(): string | undefined;',
    }
    let output
    const host = {
      getSourceFile: (name, version) =>
        Object.hasOwn(files, name)
          ? ts.createSourceFile(name, files[name], version)
          : undefined,
      getDefaultLibFileName: () => 'lib.es2022.d.ts',
      writeFile: (name, text) => {
        if (name === 'main.js') output = text
      },
      getCurrentDirectory: () => '',
      getCanonicalFileName: (name) => name,
      getDirectories: () => [],
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => '\n',
      fileExists: (name) => Object.hasOwn(files, name),
      readFile: (name) => files[name],
    }
    const program = ts.createProgram(['main.ts', 'input.d.ts'], options, host)
    const errors = ts.getPreEmitDiagnostics(program)
    if (errors.length) {
      finish(
        'Compilation error',
        '',
        ts.formatDiagnostics(errors.slice(0, 50), host),
      )
      return
    }
    program.emit()
    return output
  }

  async function script(lang, source, input, libs) {
    if (lang === 'ts') {
      source = typecheck(source, libs)
      if (source == null) return
    }
    const lines = input.split('\n')
    // A final newline ends a line. Preserve blank lines inside the input.
    if (lines.at(-1) === '') lines.pop()
    let nextLine = 0
    self.stdin = input
    self.readline = () => lines[nextLine++]
    let stdout = '',
      stderr = ''
    const format = (values) =>
      values
        .map((v) => {
          if (v && typeof v === 'object') {
            try {
              return JSON.stringify(v)
            } catch {}
          }
          return String(v)
        })
        .join(' ') + '\n'
    const write = (error, ...args) => {
      if (stdout.length + stderr.length >= limit)
        throw Error('Output limit exceeded')
      if (error) stderr += format(args)
      else stdout += format(args)
    }
    for (const method of ['log', 'info', 'debug', 'warn', 'error'])
      console[method] = write.bind(null, ['warn', 'error'].includes(method))
    const file = lang === 'ts' ? 'compiled.js' : 'main.js'
    const url = URL.createObjectURL(
      new Blob([source, '\n//# sourceURL=' + file], {
        type: 'text/javascript',
      }),
    )
    try {
      let pendingError
      self.onunhandledrejection = (e) => {
        pendingError = e.reason
        e.preventDefault()
      }
      importScripts(url)
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (pendingError) throw pendingError
      finish('Finished', stdout, stderr)
    } catch (e) {
      finish(
        e instanceof SyntaxError ? 'Compilation error' : 'Runtime error',
        stdout,
        stderr +
          String(e?.stack || e)
            .split('\n')
            .filter((line) => !line.includes('blob:'))
            .join('\n'),
      )
    }
  }

  async function sql(source, wasmBinary) {
    const SQL = await initSqlJs({ wasmBinary })
    const db = new SQL.Database()
    let out = ''
    try {
      for (const statement of db.iterateStatements(source)) {
        const names = statement.getColumnNames()
        if (names.length) out += names.join(' | ') + '\n'
        while (statement.step()) {
          out +=
            statement
              .get()
              .map((v) => (v === null ? 'NULL' : String(v)))
              .join(' | ') + '\n'
          if (out.length > limit) return finish('Finished', out)
        }
      }
      finish('Finished', out || 'Statements executed successfully.')
    } catch (e) {
      finish('SQL error', out, e.message)
    } finally {
      db.close()
    }
  }
  self.onmessage = async ({ data }) => {
    const { lang, assets, replay } = data
    self.retainBinary = (bytes, fileName) => {
      if (!replay && bytes?.byteLength > 0 && bytes.byteLength <= 8388608)
        send({ type: 'compiled', bytes: new Uint8Array(bytes), fileName })
    }
    self.fetch = async (path) => {
      const name = String(path.url ?? path)
        .split('/')
        .pop()
      if (!Object.hasOwn(assets, name))
        throw Error('Asset unavailable: ' + name)
      return new Response(assets[name], {
        headers: {
          'Content-Type': name.endsWith('.wasm')
            ? 'application/wasm'
            : 'application/octet-stream',
        },
      })
    }
    try {
      if (replay) {
        self.onmessage = async ({ data: { binary, input } }) => {
          try {
            if (lang === 'java') {
              const result = await self.runBinary(binary.bytes, input)
              send({
                type: 'result',
                ...result,
                ok: result.error == null,
                exitCode: result.error ? 1 : 0,
              })
            } else {
              const result = await self.runBinary(
                { ...binary, target: 'wasm32-wasi', format: 'wasi-core-wasm' },
                { args: [], input },
              )
              finish(
                result.exitCode ? 'Runtime error' : 'Finished',
                result.stdout,
                result.stderr,
                result.exitCode,
              )
            }
          } catch (e) {
            finish('Runtime error', '', String(e))
          }
        }
        send({ type: 'initialized' })
        return
      }
      const runtime =
        lang === 'py'
          ? await preparePython()
          : lang === 'c' || lang === 'cpp'
            ? await prepareNative(lang)
            : null
      if (lang === 'java') await javaWorker({ data: { cmd: 'init', baseUrl } })
      self.onmessage = async ({
        data: { source, input, sourceFile, mainClass },
      }) => {
        try {
          if (lang === 'java') {
            self.sourceFile = sourceFile
            await javaWorker({ data: { cmd: 'run', source, input, mainClass } })
          } else if (lang === 'cpp' || lang === 'c')
            await native(lang, source, input, runtime)
          else if (lang === 'py') await python(source, input, runtime)
          else if (lang === 'sql')
            await sql(source, assets['sql-wasm-browser.wasm'])
          else await script(lang, source, input, assets['ts-libs.json'])
        } catch (e) {
          finish('Runner error', '', String(e))
        }
      }
      if (lang !== 'java') send({ type: 'initialized' })
    } catch (e) {
      send({ type: 'init-error', error: String(e) })
    }
  }
})()
