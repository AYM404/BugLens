import React, { useEffect, useRef, useState, useMemo } from 'react'
import { EditorState } from '@codemirror/state'
import {
  EditorView,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  drawSelection,
} from '@codemirror/view'
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  undo,
  redo,
} from '@codemirror/commands'
import { bracketMatching, indentUnit } from '@codemirror/language'
import { setDiagnostics, lintGutter } from '@codemirror/lint'
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { oneDark } from '@codemirror/theme-one-dark'
import { cpp } from '@codemirror/lang-cpp'
import { java } from '@codemirror/lang-java'
import { python } from '@codemirror/lang-python'
import {
  FilePlus2,
  Upload,
  Download,
  Undo2,
  Redo2,
  CodeXml,
  CheckCircle2,
  FileCode2,
  TriangleAlert,
  CircleX,
  X,
  WandSparkles,
  FileText,
  MessageSquareText,
  ScanLine,
} from 'lucide-react'
import { analyze, languages, patchText, maxLength } from './diagnostics'
import { Menu } from './charts'

const examples = {
  cpp: `#include <iostream>
using namespace std;

int main() {
    int values[4] = {3, 9, 4, 7};
    int total = 0;
    for (int i = 0; i <= 4; i++) {
        total += values[i];
    }
    cout << total
    return 0;
}`,
  c: `#include <stdio.h>

int main(void) {
    int score = 42;
    printf("Score: %d" score);
    return 0;
}`,
  py: `def average(values)
    return sum(values) / len(values)

scores = [12, 24 36]
print(average(scores))`,
  java: `public class Main {
    public static void main(String[] args) {
        int a = 90000;
        int b = 60000;
        long area = a * b;
        System.out.println(area)
    }
}`,
}
function named(lang) {
  return (lang === 'java' ? 'Main' : 'main') + '.' + lang
}
export function makeDocument(lang = 'cpp', name = named(lang), text = '') {
  return {
    lang,
    name,
    text: text.replace(/\r\n?/g, '\n'),
    id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
    original: text.replace(/\r\n?/g, '\n'),
  }
}
export function sampleDoc(lang = 'cpp') {
  return makeDocument(
    lang,
    lang === 'java' ? 'Main.java' : 'example.' + lang,
    examples[lang],
  )
}
export async function readSources(files) {
  const result = []
  for (const f of files) {
    const lang = f.name.split('.').pop().toLowerCase()
    if (!Object.hasOwn(languages, lang))
      throw Error('Choose a .c, .cpp, .java or .py file.')
    if (f.size > maxLength * 4)
      throw Error(
        f.name + ' is too large. Use up to 120,000 characters per file.',
      )
    const text = await f.text()
    if (text.includes('\0')) throw Error('Choose a plain text source file.')
    if (text.length > maxLength)
      throw Error(
        f.name + ' is too large. Use up to 120,000 characters per file.',
      )
    result.push(makeDocument(lang, f.name, text))
  }
  return result
}
const syntax = { cpp, c: cpp, py: python, java }
const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    background: '#0d1423',
    fontSize: '14px',
    color: '#e2e8f0',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: '"SFMono-Regular",Consolas,"Liberation Mono",monospace',
    lineHeight: '1.75',
    overflow: 'auto',
  },
  '.cm-content': { padding: '16px 0', caretColor: '#fff' },
  '.cm-line': { padding: '0 14px 0 10px' },
  '.cm-gutters': {
    background: '#0d1423',
    borderRight: '1px solid #1d2638',
    color: '#667694',
  },
  '.cm-activeLine,.cm-activeLineGutter': { backgroundColor: '#18223a' },
  '.cm-tooltip': {
    backgroundColor: '#182236',
    borderColor: '#334155',
    color: '#f1f5f9',
    maxWidth: '330px',
  },
  '.cm-cursor': { borderLeftColor: '#fff' },
  '.cm-gutter-lint': { width: '22px' },
  '.cm-lintRange-error': {
    textDecoration: 'underline wavy #ef4444',
    textUnderlineOffset: '4px',
    backgroundImage: 'none',
  },
  '.cm-lintRange-warning': {
    textDecoration: 'underline wavy #f59e0b',
    textUnderlineOffset: '4px',
    backgroundImage: 'none',
  },
})
function Editor({ doc, view, issues, onChange }) {
  const ref = useRef()
  useEffect(() => {
    const state = EditorState.create({
      doc: doc.text,
      extensions: [
        oneDark,
        editorTheme,
        lineNumbers(),
        lintGutter(),
        history(),
        bracketMatching(),
        closeBrackets(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        drawSelection(),
        indentUnit.of('    '),
        syntax[doc.lang](),
        EditorView.contentAttributes.of({
          'aria-label': 'Source code',
          spellcheck: 'false',
          autocorrect: 'off',
        }),
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          indentWithTab,
        ]),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onChange(u.state.doc.toString())
        }),
      ],
    })
    const instance = new EditorView({ state, parent: ref.current })
    view.current = instance
    return () => {
      instance.destroy()
      view.current = null
    }
  }, [doc.id, doc.lang])
  useEffect(() => {
    const v = view.current
    if (!v || v.state.doc.toString() !== doc.text) return
    v.dispatch(
      setDiagnostics(
        v.state,
        issues.map((x) => ({
          from: x.from === x.to ? Math.max(0, x.from - 1) : x.from,
          to: x.to,
          message: x.message,
          severity: x.severity,
        })),
      ),
    )
  }, [issues, doc.id, doc.lang])
  return <div ref={ref} className="source-editor" />
}
function download(body, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([body], { type: 'text/plain;charset=utf-8' }),
  )
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
export default function Review({
  docs,
  active,
  select,
  setDocs,
  add,
  tell,
  log,
}) {
  const doc = docs.find((x) => x.id === active) ?? docs[0]
  const input = useRef(),
    view = useRef(),
    tab = useRef()
  useEffect(() => {
    tab.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [doc.id])
  const [over, setOver] = useState(false)
  const [plain, setPlain] = useState(true)
  const issues = useMemo(
    () => analyze(doc.text, doc.lang),
    [doc.lang, doc.text],
  )
  const context = doc.original === doc.text ? doc.context : null
  const fixes = issues.filter(
    (x) => x.insert !== undefined && x.severity === 'error',
  )
  const errors = issues.filter((x) => x.severity === 'error').length
  const warnings = issues.length - errors
  const update = (changes) =>
    setDocs((all) =>
      all.map((d) => (d.id === doc.id ? { ...d, ...changes } : d)),
    )
  const jump = (x) => {
    const v = view.current
    v.dispatch({
      selection: { anchor: x.from, head: x.to },
      effects: EditorView.scrollIntoView(x.from, { y: 'center' }),
    })
    v.focus()
  }
  function fix(list) {
    const v = view.current
    if (v.state.doc.toString() !== doc.text) return
    const next = patchText(doc.text, list)
    v.dispatch({
      changes: { from: 0, to: doc.text.length, insert: next },
      selection: { anchor: Math.min(list[0].from, next.length) },
      scrollIntoView: true,
      userEvent: 'input.fix',
    })
    v.focus()
  }
  function close(d) {
    if (
      d.text !== d.original &&
      !window.confirm('Close ' + d.name + ' and discard your unsaved edits?')
    )
      return
    const rest = docs.filter((x) => x !== d)
    if (!rest.length) rest.push(makeDocument(d.lang))
    if (d === doc) select(rest[0].id)
    setDocs(rest)
  }
  async function upload(files) {
    if (!files.length) return
    try {
      add(await readSources(files))
    } catch (e) {
      tell(e.message)
    }
  }
  function saveReport() {
    const text = [
      'CodeTrace code review',
      doc.name,
      languages[doc.lang],
      context?.message || '',
      errors + ' errors · ' + warnings + ' warnings',
      '',
      ...issues.map(
        (x) =>
          'Line ' +
          x.line +
          ', column ' +
          x.column +
          ' — ' +
          x.title +
          ' (' +
          x.severity +
          ')\n' +
          x.message +
          '\n' +
          doc.text.split('\n')[x.line - 1] +
          '\n',
      ),
      'Static review only. Test the program to confirm correctness.',
    ].join('\n')
    download(text, doc.name + '-review.txt')
  }
  return (
    <div
      className="stack review"
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        upload([...e.dataTransfer.files])
      }}
    >
      {over && <div className="dropzone">Drop source files to review</div>}
      <div className="spread heading">
        <h1>Code review</h1>
        <div className="tools">
          <input
            hidden
            type="file"
            accept=".py,.c,.cpp,.java"
            multiple
            ref={input}
            onChange={(e) => {
              upload([...e.target.files])
              e.target.value = ''
            }}
          />
          <button className="btn" onClick={() => add([makeDocument(doc.lang)])}>
            <FilePlus2 />
            New file
          </button>
          <button className="btn primary" onClick={() => input.current.click()}>
            <Upload />
            Upload files
          </button>
        </div>
      </div>
      <div className="reviewgrid">
        <section className="panel codepanel">
          <div className="filetabs">
            {docs.map((d) => (
              <div
                key={d.id}
                ref={d === doc ? tab : null}
                className={d === doc ? 'active' : ''}
              >
                <button className="flex" onClick={() => select(d.id)}>
                  <FileCode2 size={16} />
                  {d.name}
                  {d.text !== d.original ? ' •' : ''}
                </button>
                <button aria-label={'Close ' + d.name} onClick={() => close(d)}>
                  <X size={15} />
                </button>
              </div>
            ))}
          </div>
          <div className="spread codebar">
            <Menu
              label="Language"
              small
              choices={Object.entries(languages)}
              value={doc.lang}
              onChange={(lang) =>
                update({ lang, name: doc.name.replace(/\.[^.]+$/, '.' + lang) })
              }
            />
            <div className="flex">
              <button
                className="icon"
                aria-label="Undo"
                title="Undo"
                onClick={() => undo(view.current)}
              >
                <Undo2 size={17} />
              </button>
              <button
                className="icon"
                aria-label="Redo"
                title="Redo"
                onClick={() => redo(view.current)}
              >
                <Redo2 size={17} />
              </button>
              <button
                className="btn small"
                disabled={!doc.text}
                onClick={() => download(doc.text, doc.name)}
              >
                <Download />
                Download code
              </button>
            </div>
          </div>
          <Editor
            doc={doc}
            view={view}
            issues={issues}
            onChange={(text) => update({ text })}
          />
          <div className="spread codefoot">
            <span className="flex">
              <span className="livedot" />
              Live checks
            </span>
            <button
              className="link"
              disabled={!doc.text.trim()}
              onClick={() => log(doc)}
            >
              Log practice
            </button>
            <button className="link" onClick={() => add([sampleDoc(doc.lang)])}>
              Load example
            </button>
          </div>
        </section>
        <section className="panel findings">
          <div className="spread">
            <h2>
              <ScanLine size={19} />
              Analysis
            </h2>
            <button
              className="icon"
              aria-label="Download code review"
              title="Download code review"
              disabled={!doc.text.trim()}
              onClick={saveReport}
            >
              <FileText size={18} />
            </button>
          </div>
          <div className="spread totals" aria-live="polite">
            <div className="flex">
              <span className="flex">
                <CircleX size={15} color="var(--error)" />
                {errors} error{errors === 1 ? '' : 's'}
              </span>
              <span className="flex">
                <TriangleAlert size={15} color="var(--warning)" />
                {warnings} warning{warnings === 1 ? '' : 's'}
              </span>
            </div>
          </div>
          <div className="tabs">
            <button
              className={plain ? 'active' : ''}
              onClick={() => setPlain(true)}
            >
              <MessageSquareText size={16} /> Plain English
            </button>
            <button
              className={!plain ? 'active' : ''}
              onClick={() => setPlain(false)}
            >
              <CodeXml size={16} /> Error list
            </button>
          </div>
          <div className="issues">
            {context && (
              <article>
                <h3>Submission history</h3>
                <p>{context.message}</p>
                {context.fixed && (
                  <button
                    className="link"
                    onClick={() =>
                      fix([
                        { from: 0, to: doc.text.length, insert: context.fixed },
                      ])
                    }
                  >
                    <CheckCircle2 />
                    {context.pairedWith
                      ? 'Use accepted submission #' + context.pairedWith
                      : 'Use saved correction'}
                  </button>
                )}
              </article>
            )}
            {!doc.text.trim() ? (
              <div className="empty">
                <CodeXml />
                <h3>Start writing code</h3>Paste a solution, upload a source
                file or load an example. Feedback appears here as you type.
              </div>
            ) : !issues.length ? (
              context ? null : (
                <div className="empty">
                  <CheckCircle2 color="var(--success)" />
                  <h3>No issues detected</h3>These checks passed. Test your
                  solution with sample and boundary inputs to confirm the
                  result.
                </div>
              )
            ) : (
              issues.map((x, i) => (
                <article key={i}>
                  <button className="diagnostic" onClick={() => jump(x)}>
                    <span className="flex">
                      {x.severity === 'error' ? (
                        <CircleX size={16} color="var(--error)" />
                      ) : (
                        <TriangleAlert size={16} color="var(--warning)" />
                      )}
                      <strong>{x.title}</strong>
                      <small>
                        Ln {x.line}, Col {x.column}
                      </small>
                    </span>
                    {plain && <p>{x.message}</p>}
                  </button>
                  {x.insert !== undefined && (
                    <button className="link" onClick={() => fix([x])}>
                      <WandSparkles />{' '}
                      {x.severity === 'warning'
                        ? 'Apply suggestion'
                        : 'Apply fix'}
                    </button>
                  )}
                </article>
              ))
            )}
          </div>
          <button
            className="btn primary"
            disabled={!fixes.length}
            onClick={() => fix(fixes)}
          >
            <WandSparkles />
            Fix syntax {fixes.length ? '(' + fixes.length + ')' : ''}
          </button>
        </section>
      </div>
      <p className="privacy">
        Supports .c, .cpp, .java and .py. Checks run in your browser without
        compiling or executing code. Download edits before refreshing.
      </p>
    </div>
  )
}
