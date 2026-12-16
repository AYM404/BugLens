import { GradientText } from './overview'
import { logSuggestion } from './log-suggestion'
import { Console } from './console'
import { runtimes } from './runtimes'
import { sourceExtensions, sourceLanguage } from './diagnostics'
import { javascript } from '@codemirror/lang-javascript'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { sql, SQLite } from '@codemirror/lang-sql'
import { Finder } from './finder'
import React, { useEffect, useRef, useState, useMemo } from 'react'
import { EditorState, Compartment } from '@codemirror/state'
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
import {
  bracketMatching,
  indentUnit,
  HighlightStyle,
  syntaxHighlighting,
} from '@codemirror/language'
import { setDiagnostics, lintGutter } from '@codemirror/lint'
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { tags } from '@lezer/highlight'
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
  Wrench,
  FileText,
  MessageSquareText,
  ScanLine,
  Play,
} from 'lucide-react'
import {
  analyze,
  languages,
  patchText,
  maxLength,
  compilerAdvice,
  pasteLanguage,
  javaNames,
  batchable,
  batchFix,
} from './diagnostics'
import { Menu } from './charts'

const examples = {
  js: 'const values = [3, 9, 4, 7]\nconsole.log("Last value:" values[values.length - 1])',
  ts: 'const scores: number[] = [12, 24 36]\nconsole.log(scores.reduce((a, b) => a + b, 0))',
  html: '<main>\n  <h1>Score board</h2>\n  <p>Three tasks solved.</p>\n</main>',
  css: '.score {\n  color #6b91ff;\n  font-size: 18px;\n}',
  sql: 'CREATE TABLE scores (points INTEGER);\nINSERT INTO scores VALUES (12), (24), (36);\nSELECT SUM(points) AS total, FROM scores;',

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
    const lang = sourceLanguage(f.name)
    if (!Object.hasOwn(languages, lang))
      throw Error(
        'Choose a source file with one of these extensions: ' +
          sourceExtensions,
      )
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
const syntax = {
  cpp,
  c: cpp,
  py: python,
  java,
  js: javascript,
  ts: () => javascript({ typescript: true }),
  html,
  css,
  sql: () => sql({ dialect: SQLite }),
}
const ink = HighlightStyle.define([
  {
    tag: [
      tags.keyword,
      tags.modifier,
      tags.definitionKeyword,
      tags.standard(tags.typeName),
      tags.processingInstruction,
      tags.meta,
      tags.bool,
      tags.tagName,
    ],
    color: 'var(--keyword)',
  },
  { tag: tags.controlKeyword, color: 'var(--flow)' },
  {
    tag: [
      tags.string,
      tags.regexp,
      tags.attributeValue,
      tags.special(tags.string),
    ],
    color: 'var(--string)',
  },
  { tag: tags.number, color: 'var(--number)' },
  { tag: tags.comment, color: 'var(--comment)' },
  {
    tag: [tags.typeName, tags.className, tags.namespace],
    color: 'var(--type)',
  },
  {
    tag: [tags.variableName, tags.propertyName, tags.attributeName],
    color: 'var(--variable)',
  },
  {
    tag: [tags.function(tags.variableName), tags.function(tags.propertyName)],
    color: 'var(--function)',
  },
])
const editorTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      background: 'var(--bg)',
      fontSize: '15px',
      color: 'var(--white)',
    },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': {
      fontFamily: 'Consolas, "Cascadia Mono", var(--mono)',
      lineHeight: '1.65',
      overflow: 'auto',
    },
    '.cm-content': { padding: '16px 0', caretColor: 'var(--white)' },
    '.cm-line': { padding: '0 14px 0 10px' },
    '.cm-gutters': {
      background: 'var(--bg)',
      borderRight: '1px solid var(--line)',
      color: 'var(--muted)',
    },
    '.cm-activeLine,.cm-activeLineGutter': { backgroundColor: 'var(--tint)' },
    '.cm-tooltip': {
      backgroundColor: 'var(--raised)',
      borderColor: 'var(--edge)',
      color: 'var(--white)',
      maxWidth: '330px',
    },
    '.cm-cursor': { borderLeftColor: 'var(--white)' },
    '.cm-gutter-lint': { width: '22px' },
    '.cm-lintRange-error': {
      textDecoration: 'underline wavy var(--white)',
      textUnderlineOffset: '4px',
      backgroundImage: 'none',
    },
    '.cm-lintRange-warning': {
      textDecoration: 'underline dotted var(--sub)',
      textUnderlineOffset: '4px',
      backgroundImage: 'none',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      { backgroundColor: 'var(--edge)' },
  },
  { dark: true },
)
function Editor({ doc, view, issues, onChange }) {
  const ref = useRef()
  const language = useMemo(() => new Compartment(), [])
  useEffect(() => {
    const state = EditorState.create({
      doc: doc.text,
      extensions: [
        editorTheme,
        syntaxHighlighting(ink),
        lineNumbers(),
        lintGutter(),
        history(),
        bracketMatching(),
        closeBrackets(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        drawSelection(),
        indentUnit.of('    '),
        language.of(syntax[doc.lang]()),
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
          if (!u.docChanged) return
          const action = ['undo', 'redo'].find((name) =>
            u.transactions.some((tr) => tr.isUserEvent(name)),
          )
          const dom = u.view.dom
          if (action) dom.dataset.history = action
          else delete dom.dataset.history
          const text = u.state.doc.toString()
          let suggested = null
          if (u.transactions.some((tr) => tr.isUserEvent('input.paste'))) {
            u.changes.iterChanges((_a, _b, _c, _d, inserted) => {
              const guess = pasteLanguage(inserted.toString())
              if (guess && pasteLanguage(text) === guess) suggested = guess
            })
          }
          onChange(
            text,
            suggested,
            u.transactions.some((tr) => tr.isUserEvent('input.fix')),
          )
        }),
      ],
    })
    const instance = new EditorView({ state, parent: ref.current })
    view.current = instance
    return () => {
      instance.destroy()
      view.current = null
    }
  }, [doc.id])
  useEffect(() => {
    view.current.dispatch({ effects: language.reconfigure(syntax[doc.lang]()) })
  }, [doc.lang])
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
  observe,
}) {
  const doc = docs.find((x) => x.id === active) ?? docs[0]
  const input = useRef(),
    view = useRef(),
    tab = useRef()
  useEffect(() => {
    tab.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [doc.id])
  const [over, setOver] = useState(false)
  const [running, setRunning] = useState(false)
  const [offer, suggest] = useState(null)
  const proposed =
    offer?.id === doc.id && offer.lang !== doc.lang ? offer.lang : null
  const javaInfo = useMemo(
    () =>
      doc.lang === 'java' && doc.text.trim() && doc.text.length <= maxLength
        ? javaNames(doc.text)
        : null,
    [doc.lang, doc.text],
  )
  const rename = javaInfo?.sourceFile && javaInfo.sourceFile !== doc.name
  const inputRevision = useRef(0)
  const [lastRun, saveRun] = useState(null)
  const result = lastRun?.doc === doc ? lastRun.value : null
  const show = React.useCallback(
    (value) => {
      saveRun(value ? { doc, value } : null)
      if (value)
        observe({ ...doc, inputRevision: inputRevision.current }, [], value)
    },
    [doc],
  )
  const failed = result && !['Finished', 'Stopped'].includes(result.status)
  const advice =
    result?.status === 'Compilation error'
      ? compilerAdvice(doc.text, doc.lang, result.stderr)
      : null
  const [plain, setPlain] = useState(true)
  const issues = useMemo(
    () => analyze(doc.text, doc.lang),
    [doc.lang, doc.text],
  )
  const context = doc.original === doc.text ? doc.context : null
  const fixes = issues.filter(batchable)
  const warnings = issues.filter((x) => x.severity === 'warning').length
  const errors = issues.length - warnings + (failed ? 1 : 0)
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
  function changeMode(lang) {
    suggest(null)
    const name = doc.name.replace(/\.[^.]+$/, '') + '.' + lang
    update({ lang, name })
    view.current.focus()
  }
  function fix(list, all = false) {
    const v = view.current
    if (v.state.doc.toString() !== doc.text) return
    const next = all ? batchFix(doc.text, doc.lang) : patchText(doc.text, list)
    if (next === doc.text) return
    if (list[0].title)
      observe({ ...doc, inputRevision: inputRevision.current }, list)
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
      'BugLens code review',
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
      ...(result
        ? ['Last run', result.status, result.stdout, result.stderr]
        : ['Static review only. Test the program to confirm correctness.']),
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
        <h1>
          <GradientText>Code review</GradientText>
        </h1>
        <div className="tools">
          <input
            hidden
            type="file"
            accept={sourceExtensions}
            multiple
            ref={input}
            onChange={(e) => {
              upload([...e.target.files])
              e.target.value = ''
            }}
          />
          <button
            className="btn"
            onClick={() => add([makeDocument(doc.lang)], true)}
          >
            <FilePlus2 />
            New file
          </button>
          <button className="btn primary" onClick={() => input.current.click()}>
            <Upload />
            Upload files
          </button>
        </div>
      </div>
      {proposed && (
        <div className="notice spread paste-offer" role="status">
          <span>This looks like {languages[proposed]}. Switch language?</span>
          <div className="flex">
            <button
              className="btn small"
              onClick={() => {
                suggest(null)
                view.current.focus()
              }}
            >
              Keep {languages[doc.lang]}
            </button>
            <button
              className="btn small primary"
              onClick={() => changeMode(proposed)}
            >
              Switch to {languages[proposed]}
            </button>
          </div>
        </div>
      )}
      <div className="reviewgrid">
        <section
          className="panel codepanel"
          onAnimationEnd={(e) => {
            if (e.animationName === 'turn' && view.current)
              delete view.current.dom.dataset.history
          }}
        >
          <div className="filetabs">
            {docs.map((d) => (
              <div
                key={d.id}
                ref={d === doc ? tab : null}
                className={d === doc ? 'active' : ''}
              >
                <button
                  className="flex"
                  title={d.name}
                  aria-pressed={d === doc}
                  onClick={() => select(d.id)}
                >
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
              onChange={changeMode}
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
                aria-label="Download code"
                title="Download code"
                disabled={!doc.text}
                onClick={() => download(doc.text, doc.name)}
              >
                <Download />
                <span>Download code</span>
              </button>
              {runtimes[doc.lang] && (
                <button
                  className="btn small primary"
                  aria-label="Run code"
                  form="program-console"
                  disabled={
                    running || !doc.text.trim() || doc.text.length > maxLength
                  }
                >
                  <Play />
                  Run
                </button>
              )}
            </div>
          </div>
          <Editor
            doc={doc}
            view={view}
            issues={issues}
            onChange={(text, lang, fixed) => {
              suggest(lang ? { id: doc.id, lang } : null)
              setDocs((all) =>
                all.map((d) =>
                  d.id === doc.id
                    ? {
                        ...d,
                        text,
                        fixedFrom: fixed
                          ? (d.fixedFrom ?? d.revision ?? 0)
                          : undefined,
                        revision: (d.revision || 0) + 1,
                      }
                    : d,
                ),
              )
            }}
          />
          <div className="spread codefoot">
            <span className="flex">
              <span className="livedot" />
              Local checks
            </span>
            <button
              className="link"
              disabled={running || !doc.text.trim()}
              onClick={() =>
                log({
                  ...doc,
                  suggestion: logSuggestion(doc.lang, issues, result),
                })
              }
            >
              Log problem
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
              Diagnostics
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
              aria-pressed={plain}
              className={plain ? 'active' : ''}
              onClick={() => setPlain(true)}
            >
              <MessageSquareText size={16} /> Plain English
            </button>
            <button
              aria-pressed={!plain}
              className={!plain ? 'active' : ''}
              onClick={() => setPlain(false)}
            >
              <CodeXml size={16} /> Error list
            </button>
          </div>
          <div className="issues" key={doc.id + plain + Boolean(failed)}>
            {rename && (
              <article>
                <h3>Java file name</h3>
                <p>Match the file name to its class before downloading.</p>
                <button
                  className="link"
                  onClick={() => update({ name: javaInfo.sourceFile })}
                >
                  Rename to {javaInfo.sourceFile}
                </button>
              </article>
            )}
            {javaInfo?.error && !failed && (
              <article>
                <h3>Java entry point</h3>
                <p>{javaInfo.error}</p>
              </article>
            )}
            {failed && (
              <article className="error">
                <h3>{result.status}</h3>
                <p>
                  {result.stderr
                    ?.trim()
                    .split('\n')
                    .at(doc.lang === 'py' ? -1 : 0) ||
                    'Program exited with code ' + result.exitCode}
                </p>
                <button
                  className="link"
                  onClick={() =>
                    document
                      .getElementById('program-console')
                      ?.scrollIntoView({ block: 'center' })
                  }
                >
                  View console
                </button>
                {advice && (
                  <>
                    <pre className="suggested-code">{advice.insert}</pre>
                    <button className="link" onClick={() => fix([advice])}>
                      Apply suggestion
                    </button>
                  </>
                )}
              </article>
            )}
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
                <h3>Ready for a solution</h3>Paste code in the editor or drop a
                file here. Findings update as you type.
              </div>
            ) : !issues.length ? (
              context || failed || rename || javaInfo?.error ? null : (
                <div className="empty">
                  <CheckCircle2 color="var(--success)" />
                  <h3>No findings</h3>Static checks can miss logic errors.{' '}
                  {runtimes[doc.lang]
                    ? 'Try sample and boundary inputs in the console.'
                    : 'Check your work in a browser.'}
                </div>
              )
            ) : (
              issues.map((x, i) => (
                <article key={i} className={x.severity}>
                  <button className="diagnostic" onClick={() => jump(x)}>
                    <span className="flex">
                      {x.severity === 'error' ? (
                        <CircleX size={16} color="var(--error)" />
                      ) : (
                        <TriangleAlert size={16} color="var(--warning)" />
                      )}
                      <strong>
                        <span className="sr-only">{x.severity}: </span>
                        {x.title}
                      </strong>
                      <small>
                        Ln {x.line}, Col {x.column}
                      </small>
                    </span>
                    {plain && <p>{x.message}</p>}
                  </button>
                  {x.insert !== undefined && (
                    <button className="link" onClick={() => fix([x])}>
                      <Wrench />{' '}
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
            onClick={() => fix(fixes, true)}
          >
            <Wrench />
            Fix syntax {fixes.length ? '(' + fixes.length + ')' : ''}
          </button>
        </section>
        {runtimes[doc.lang] && (
          <Console
            inputRevision={inputRevision}
            key={doc.id + doc.lang}
            doc={doc}
            result={result}
            show={show}
            setRunning={setRunning}
            jump={jump}
          />
        )}
      </div>
      {doc.lang === 'py' && <Finder key={doc.id} doc={doc} log={log} />}
      <p className="privacy">
        Local checks never run your code. HTML and CSS use static analysis only.
        Download edits before refreshing.
      </p>
    </div>
  )
}
