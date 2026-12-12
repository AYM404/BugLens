import React, { useEffect, useState, useMemo, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  Plus,
  Users,
  Bug,
  PanelLeft,
  Settings2,
  ChevronsUpDown,
  ChevronRight,
  CircleHelp,
  Search,
  CodeXml,
  Trophy,
  SquareCode,
  FileChartColumn,
  Upload,
  ChevronDown,
  CalendarDays,
  FileText,
  X,
  ArrowLeft,
  Database,
  Download,
  RefreshCw,
  ArrowRight,
  LoaderCircle,
  FileUp,
  MonitorDown,
} from 'lucide-react'
import './style.css'
import './dashboard.css'
import { Start, LogAttempt, Profiles } from './start'
import {
  loadProject,
  storeProject,
  emptyProject,
  mergeHistory,
} from './workspace'
import Review, { makeDocument, readSources } from './review'
import { detectLanguage, explainAttempt } from './diagnostics'
import { today, types, fmt, parseHistory, csv, fromCF } from './data'
import { prepare, stats, unique } from './analytics'
import { Brand, Avatar } from './art'
import { Metrics, Trend, Breakdown, Insight, Menu } from './charts'
import {
  PatternTable,
  Submissions,
  Mistakes,
  Contests,
  Practice,
  Report,
  Detail,
  Edit,
  Empty,
  save,
} from './views'
const counted = (n, noun) =>
  n.toLocaleString() + ' ' + noun + (n === 1 ? '' : 's')
const pages = [
  ['Overview', LayoutDashboard, 'Performance overview'],
  ['Mistakes', Bug, 'Mistake analysis'],
  ['Contests', Trophy, 'Contest performance'],
  ['Practice', SquareCode, 'Practice history'],
  ['Reports', FileChartColumn, 'Reports'],
  ['Code review', CodeXml, 'Code review'],
]
const rangeOptions = [
  [30, 'Last 30 days'],
  [90, 'Last 90 days'],
  [180, 'Last 180 days'],
  [365, 'Last year'],
  [0, 'All time'],
]
function App() {
  const [project, setProject] = useState(() => loadProject()),
    [range, setRange] = useState(0)
  const [page, setPage] = useState(0),
    [stack, setStack] = useState([]),
    [nav, setNav] = useState(false),
    [toast, tell] = useState('')
  const [collapsed, collapse] = useState(false)
  const [docs, setDocs] = useState(() => [makeDocument()])
  const [active, select] = useState(docs[0].id)
  const { data, profile, tasks = {} } = project
  const history = useMemo(() => prepare(data), [data])
  const end = range ? today() : (history.at(-1)?.day ?? today()),
    start = range ? end - range + 1 : Math.min(history[0]?.day ?? end, end)
  const rows = history.filter((x) => x.day >= start && x.day <= end),
    prevRows = history.filter(
      (x) => range && x.day < start && x.day >= start - range,
    )
  const go = (p) => {
    setPage(p)
    setNav(false)
    setStack([])
    window.scrollTo(0, 0)
  }
  function add(files) {
    if (!files.length) return
    setDocs((prev) =>
      prev.length === 1 && !prev[0].text && !prev[0].original
        ? files
        : [...prev, ...files],
    )
    select(files[0].id)
    go(5)
  }
  const show = (modal) => {
    setNav(false)
    setStack((x) => [...x, modal])
  }
  useEffect(() => {
    const handle = (e) => {
      if (e.key === 'Escape') setNav(false)
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'k' &&
        !stack.length
      ) {
        e.preventDefault()
        show({ kind: 'search' })
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [stack.length])
  const hide = () => setStack((x) => x.slice(0, -1))
  const m = stack.at(-1)
  const ctx = {
    profile,
    rows,
    prevRows,
    start,
    end,
    go,
    show,
    s: stats(rows),
    previous: stats(prevRows),
    tasks,
    setTasks: (t) => setProject({ ...project, tasks: t }),
    review(row) {
      const lang = detectLanguage(row.language, row.source)
      const doc = makeDocument(
        lang,
        row.problem.replace(/[^A-Za-z0-9_-]+/g, '_') + '.' + lang,
        row.source,
      )
      if (!row.ok)
        doc.context = {
          message: explainAttempt(row),
          fixed: row.fixed,
          pairedWith: row.pairedWith,
        }
      add([doc])
    },
    update: (id, updates) => {
      setProject({
        ...project,
        data: data.map((r) => (r.id === id ? { ...r, ...updates } : r)),
      })
      tell('Review saved. Analysis updated.')
    },
  }
  useEffect(() => {
    document.title = pages[page][2] + ' · CodeTrace'
  }, [page])
  useEffect(() => {
    try {
      storeProject(project)
    } catch {
      tell('Storage full. Changes only apply to this session.')
    }
  }, [project])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => tell(''), 3500)
    return () => clearTimeout(id)
  }, [toast])
  function replace(incoming) {
    const next = mergeHistory(project, incoming)
    const count = next.data.length - project.data.length
    setProject(next)
    setRange(0)
    go(0)
    tell(
      count
        ? count + (count === 1 ? ' submission added' : ' submissions added')
        : 'Already imported. No duplicate attempts added.',
    )
  }
  function switchTo(next) {
    const blank = makeDocument()
    setDocs([blank])
    select(blank.id)
    setProject(next)
    setRange(0)
    go(0)
  }
  const modalTitles = {
    info: 'Your workspace',
    help: 'Help & shortcuts',
    search: 'Search submissions',
    import: 'Import data',
    edit: 'Submission review',
    type: types[m?.type]?.name,
    reset: 'Clear this profile?',
    log: 'Log practice',
    profiles: 'Local profiles',
  }
  const Page = [null, Mistakes, Contests, Practice, Report][page]
  return (
    <div className={'layout ' + (collapsed ? 'mini' : '')}>
      <aside className={'rail ' + (nav ? 'display' : '')}>
        <div className="railbrand">
          <button onClick={() => go(0)} aria-label="CodeTrace home">
            <Brand />
          </button>
          <button
            className="mobile icon"
            aria-label="Close menu"
            onClick={() => setNav(false)}
          >
            <X size={18} />
          </button>
        </div>
        <div className="railitems">
          {[
            [0, 1, 2, 3],
            [5, 4],
          ].map((indices, index) => (
            <div key={index} className="railgroup">
              <small>{index ? 'Tools' : 'Analytics'}</small>
              {indices.map((i) => {
                const [name, Icon] = pages[i]
                return (
                  <button
                    key={name}
                    aria-label={name}
                    title={name}
                    aria-current={i === page ? 'page' : undefined}
                    className={i === page ? 'selected' : ''}
                    onClick={() => go(i)}
                  >
                    <Icon />
                    <span>{name}</span>
                  </button>
                )
              })}
            </div>
          ))}
          <div className="railgroup railbottom">
            <button
              aria-label="Help and shortcuts"
              title="Help and shortcuts"
              onClick={() => show({ kind: 'help' })}
            >
              <CircleHelp />
              <span>Help & shortcuts</span>
            </button>
            <button
              aria-label="Settings"
              title="Settings"
              onClick={() => show({ kind: 'info' })}
            >
              <Settings2 />
              <span>Settings</span>
            </button>
          </div>
        </div>
        <button
          className="railprofile"
          aria-label="Profile and data settings"
          onClick={() => show({ kind: 'info' })}
        >
          <Avatar profile={profile} />
          <span className="accounttitle">
            {profile}
            <small>Local profile</small>
          </span>
          <ChevronsUpDown size={16} />
        </button>
      </aside>
      {nav && (
        <button
          className="curtain"
          aria-label="Close navigation"
          onClick={() => setNav(false)}
        />
      )}
      <div className="canvas">
        <header className="top">
          <div className="spread topinner">
            <div className="flex crumbs">
              <button
                className="icon"
                aria-label="Toggle navigation"
                onClick={() =>
                  window.innerWidth <= 970 ? setNav(!nav) : collapse(!collapsed)
                }
              >
                <PanelLeft size={18} />
              </button>
              <span className="separator" />
              <span>Workspace</span>
              <ChevronRight size={15} />
              <strong>{pages[page][0]}</strong>
            </div>
            <div className="flex topactions">
              <button
                className="btn"
                aria-label="Import data"
                onClick={() => show({ kind: 'import' })}
              >
                <Upload />
                Import data
              </button>
              <button
                className="icon"
                aria-label="Search submissions"
                title="Search submissions (Ctrl + K)"
                onClick={() => show({ kind: 'search' })}
              >
                <Search size={19} />
              </button>
            </div>
          </div>
        </header>
        <main className="shell">
          {page === 5 ? (
            <Review
              docs={docs}
              setDocs={setDocs}
              active={active}
              select={select}
              add={add}
              tell={tell}
              log={(doc) => show({ kind: 'log', doc })}
            />
          ) : (
            <>
              <div className="spread heading">
                <div>
                  <h1>{pages[page][2]}</h1>
                  {page === 0 && (
                    <p className="subtitle">
                      {counted(rows.length, 'submission')} ·{' '}
                      {counted(unique(rows, 'contest'), 'contest')} ·{' '}
                      {counted(
                        rows.filter((x) => !x.contest).length,
                        'practice attempt',
                      )}
                    </p>
                  )}
                </div>
                <div className="tools">
                  {data.length > 0 && (
                    <Menu
                      label="Date range"
                      choices={rangeOptions}
                      value={range}
                      onChange={setRange}
                      icon={<CalendarDays />}
                    />
                  )}
                  {(!data.length || page === 3) && (
                    <button
                      className="btn primary"
                      onClick={() => show({ kind: 'log' })}
                    >
                      <Plus />
                      Log practice
                    </button>
                  )}
                  {page !== 4 && page !== 3 && rows.length > 0 && (
                    <button className="btn primary" onClick={() => go(4)}>
                      <FileText />
                      Generate report
                    </button>
                  )}
                </div>
              </div>
              {!data.length ? (
                <Start page={page} ctx={ctx} />
              ) : !rows.length ? (
                <section className="panel blank">
                  <Database size={30} />
                  <Empty />
                  <button className="btn" onClick={() => setRange(0)}>
                    Show all time
                  </button>
                </section>
              ) : (
                <div className="stack" key={range + '-' + profile}>
                  {page === 0 ? (
                    <>
                      <Metrics ctx={ctx} />
                      <div className="columns">
                        <Trend ctx={ctx} />
                        <Breakdown
                          ctx={ctx}
                          open={(type) =>
                            type == null ? go(1) : show({ kind: 'type', type })
                          }
                        />
                      </div>
                      <div className="columns second">
                        <PatternTable ctx={ctx} />
                        <Insight ctx={ctx} go={go} />
                      </div>
                    </>
                  ) : (
                    <Page ctx={ctx} />
                  )}
                </div>
              )}
              <footer className="spread">
                <button className="flex" onClick={() => show({ kind: 'info' })}>
                  <Database size={14} />
                  {profile} · {counted(rows.length, 'submission')}
                </button>
                <span>
                  {fmt(start, true)} – {fmt(end, true)}
                </span>
              </footer>
            </>
          )}
        </main>
      </div>
      {m && (
        <Modal
          key={stack.length}
          title={modalTitles[m.kind] || m.name}
          wide={['type', 'group', 'pattern', 'round', 'search'].includes(
            m.kind,
          )}
          back={stack.length > 1}
          hide={hide}
          close={() => setStack([])}
        >
          {m.kind === 'import' ? (
            <Import replace={replace} profile={profile} add={add} />
          ) : m.kind === 'profiles' ? (
            <Profiles
              project={project}
              change={(id, name) =>
                switchTo(id ? loadProject(undefined, id) : emptyProject(name))
              }
            />
          ) : m.kind === 'log' ? (
            <LogAttempt doc={m.doc} save={replace} />
          ) : m.kind === 'search' ? (
            <Submissions
              ctx={{ ...ctx, rows: history }}
              rows={history}
              title="All submissions"
              limit={7}
            />
          ) : m.kind === 'help' ? (
            <div className="stack">
              <div>
                <h3>Analyze contest history</h3>
                <p>
                  Log practice or import a Codeforces handle, CSV or JSON file.
                  Choose a mistake to see its evidence. Press Ctrl + K or ⌘ + K
                  to search all attempts.
                </p>
              </div>
              <div>
                <h3>Review a solution</h3>
                <p>
                  Upload .c, .cpp, .java or .py files. Select an issue to go to
                  its line. Apply a suggested change, then use Ctrl + Z or ⌘ + Z
                  to undo. Download the code before leaving the page.
                </p>
              </div>
              <button className="btn primary" onClick={() => go(5)}>
                Open code review
              </button>
              <div>
                <h3>Save results</h3>
                <p>
                  Reports include patterns, explanations and a practice plan.
                  Download a text copy or select Print / PDF.
                </p>
              </div>
              <button className="btn" onClick={() => go(4)}>
                Open reports
              </button>
            </div>
          ) : m.kind === 'edit' ? (
            <Edit ctx={ctx} id={m.id} close={hide} />
          ) : m.kind === 'info' ? (
            <div className="stack">
              <div className="flex">
                <Avatar profile={profile} />
                <div>
                  <h3>{profile}</h3>
                  <p>
                    {counted(data.length, 'submission')} · Saved in this browser
                  </p>
                </div>
              </div>
              <p>
                New submissions are added to this profile. Your history, notes
                and goals stay in this browser. Export a copy before changing
                devices.
              </p>
              <button
                className="btn"
                disabled={!data.length}
                onClick={() => save(csv(data), 'CodeTrace-history.csv')}
              >
                <Download />
                Export history as CSV
              </button>
              <button className="btn" onClick={() => show({ kind: 'import' })}>
                <Upload />
                Import new history
              </button>
              <button
                className="btn"
                onClick={() => show({ kind: 'profiles' })}
              >
                <Users />
                New or switch profile
              </button>
              <button className="btn" onClick={() => show({ kind: 'reset' })}>
                <RefreshCw />
                Clear my progress
              </button>
              <div className="guidance panel">
                <h3>How classification works</h3>
                <p>
                  CodeTrace checks notes and code changes for known patterns,
                  then checks verdicts for compilation, time and memory limits.
                  A wrong answer or runtime error alone stays unclassified.
                  Click a submission to review or override its category.
                </p>
              </div>
              {location.protocol !== 'file:' && (
                <a
                  className="link"
                  download="CodeTrace.zip"
                  href="/CodeTrace.zip"
                >
                  <MonitorDown size={16} /> Download project and offline app
                </a>
              )}
            </div>
          ) : m.kind === 'reset' ? (
            <div className="stack">
              <p>
                This removes submissions, notes, goals and open editor files for{' '}
                {profile} in this browser. Other profiles are unaffected. This
                cannot be undone.
              </p>
              <button
                className="btn primary"
                onClick={() => {
                  switchTo(emptyProject(profile, project.key))
                  tell('Progress cleared.')
                }}
              >
                Clear progress
              </button>
            </div>
          ) : (
            <Detail ctx={ctx} modal={m} />
          )}
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
function Modal({ title, children, wide, back, hide, close }) {
  const ref = useRef()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = ''
    }
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        hide()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="dialogtitle spread">
          <h2>
            {back && (
              <button className="icon" aria-label="Back" onClick={hide}>
                <ArrowLeft />
              </button>
            )}
            {title}
          </h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <div className="dialogbody">{children}</div>
      </div>
    </dialog>
  )
}
const exampleHistory = {
  user: { handle: 'example' },
  contests: [
    {
      contest_id: 42,
      name: 'Practice round',
      start_time: '2025-01-10T18:00:00+05:30',
      duration_minutes: 120,
    },
  ],
  submissions: [
    {
      submission_id: 1,
      contest_id: 42,
      problem_id: '42A',
      title: 'Range sum',
      difficulty: 900,
      tags: ['math'],
      language: 'C++',
      minutes_from_start: 8,
      verdict: 'WRONG_ANSWER',
      source_code: 'int total = 0;',
    },
    {
      submission_id: 2,
      contest_id: 42,
      problem_id: '42A',
      title: 'Range sum',
      difficulty: 900,
      tags: ['math'],
      language: 'C++',
      minutes_from_start: 13,
      verdict: 'ACCEPTED',
      source_code: 'long long total = 0;',
    },
  ],
}
function Import({ replace, profile, add }) {
  const [isSource, setSource] = useState(false)
  const [file, set] = useState(0),
    [error, warn] = useState(''),
    [handle, type] = useState(''),
    [busy, wait] = useState(false),
    [pending, stage] = useState(null)
  const controller = useRef(new AbortController())
  useEffect(() => () => controller.current.abort(), [])
  async function submit(e) {
    e.preventDefault()
    warn('')
    wait(true)
    try {
      if (file === 2) {
        add(await readSources([...e.currentTarget.elements.file.files]))
        return
      }
      if (file) {
        const f = e.currentTarget.elements.file.files[0]
        if (/\.(cpp|py|c|java)$/i.test(f.name)) {
          add(await readSources([f]))
          return
        }
        if (f.size > 8000000) throw Error('File is larger than 8 MB.')
        const { data, handle } = parseHistory(
          await f.text(),
          /\.json$/i.test(f.name),
        )
        stage({ data, profile: handle ? '@' + handle : f.name })
      } else {
        const opts = { signal: controller.current.signal }
        let payload
        if (location.protocol === 'file:') {
          const a = await fetch(
            'https://codeforces.com/api/user.status?handle=' +
              encodeURIComponent(handle.trim()) +
              '&from=1&count=500',
            opts,
          )
          await new Promise((done) => setTimeout(done, 2100))
          const b = await fetch(
            'https://codeforces.com/api/contest.list?gym=false',
            opts,
          )
          payload = {
            status: (await a.json()).result,
            contests: (await b.json()).result,
          }
        } else {
          const res = await fetch(
            '/api/history?handle=' + encodeURIComponent(handle.trim()),
            opts,
          )
          payload = await res.json()
        }
        if (payload.error) throw Error(payload.error)
        stage({ profile: '@' + handle.trim(), data: fromCF(payload) })
      }
    } catch (err) {
      warn(
        file
          ? err.message
          : 'Check the handle or try again later. ' +
              (err.message || 'Codeforces unavailable.'),
      )
    } finally {
      wait(false)
    }
  }
  return pending ? (
    <div className="stack">
      <h3>{pending.profile}</h3>
      <p>
        Ready to analyze {pending.data.length} submissions across{' '}
        {new Set(pending.data.map((x) => x.contest).filter(Boolean)).size}{' '}
        contests. {pending.data.filter((x) => x.verdict === 'AC').length}{' '}
        accepted · {pending.data.filter((x) => x.verdict !== 'AC').length}{' '}
        unsuccessful.
      </p>
      <p>
        New submissions will be added to {profile}. Repeated imports keep
        existing notes and goals.
      </p>
      <button className="btn primary" onClick={() => replace(pending)}>
        Import and analyze <ArrowRight />
      </button>
      <button className="btn" onClick={() => stage(null)}>
        Back
      </button>
    </div>
  ) : (
    <form onSubmit={submit} className="stack">
      <div className="tabs importtabs">
        {['Codeforces', 'CSV / JSON', 'Code files'].map((t, i) => (
          <button
            key={t}
            type="button"
            disabled={busy}
            className={file === i ? 'active' : ''}
            onClick={() => {
              set(i)
              setSource(false)
              warn('')
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {file === 2 ? (
        <div className="stack" key="code">
          <label className="drop">
            <FileUp />
            <strong>Choose one or more source files</strong>
            <input
              type="file"
              name="file"
              accept=".c,.cpp,.py,.java"
              multiple
              required
              onChange={() => warn('')}
            />
          </label>
          <p>
            Review C, C++, Java and Python in the editor. Source files open in
            their own tabs and keep your contest history intact.
          </p>
          <button
            className="link"
            type="button"
            onClick={() => add([makeDocument()])}
          >
            <CodeXml size={16} />
            Start with a blank file
          </button>
        </div>
      ) : file ? (
        <>
          <label className="drop">
            <FileUp />
            <strong>Choose a CSV or JSON file</strong>
            <input
              type="file"
              name="file"
              onChange={(e) => {
                warn('')
                setSource(
                  /\.(cpp|py|c|java)$/i.test(e.target.files[0]?.name || ''),
                )
              }}
              required
              accept=".csv,.json,.cpp,.java,.py,.c"
            />
          </label>
          <p>
            Upload a CSV or JSON list with date, problem and verdict, or a JSON
            object with contests and submissions. CodeTrace matches contest IDs
            and uses start_time plus minutes_from_start to date each attempt.
          </p>
          <p>
            Include source_code to compare failed attempts with later accepted
            solutions. Files are processed in your browser.
          </p>
          <div className="flex" style={{ flexWrap: 'wrap', gap: '14px' }}>
            <button
              className="link"
              type="button"
              onClick={() =>
                save(
                  JSON.stringify(exampleHistory, null, 2),
                  'codetrace-example.json',
                  'application/json',
                )
              }
            >
              <Download size={16} />
              Download example JSON
            </button>
            <button
              className="link"
              type="button"
              onClick={() =>
                save(
                  csv([
                    {
                      date: '2025-01-10',
                      problem: 'Range sum',
                      verdict: 'AC',
                      topic: 'Math',
                    },
                  ]),
                  'codetrace-example.csv',
                )
              }
            >
              <Download size={16} />
              Download example CSV
            </button>
          </div>
        </>
      ) : (
        <>
          <label>
            Codeforces handle
            <input
              required
              placeholder="e.g. tourist"
              value={handle}
              onChange={(e) => type(e.target.value)}
              maxLength="32"
              pattern="[a-zA-Z0-9_.\-]+"
            />
          </label>
          <p>
            Analyze up to 500 recent public submissions from completed rounds
            and practice. Public verdicts may need review notes for accurate
            classification.{' '}
            {location.protocol === 'file:' &&
              'Use the local server for reliable Codeforces access. File imports work offline.'}
          </p>
        </>
      )}
      {error && (
        <p className="bad" role="alert">
          {error}
        </p>
      )}
      <button className="btn primary" disabled={busy}>
        {busy ? (
          <>
            <LoaderCircle className="spin" />
            Loading submissions…
          </>
        ) : (
          <>
            {file === 2 || (file && isSource)
              ? 'Open in code review'
              : 'Preview import'}
          </>
        )}
      </button>
    </form>
  )
}
createRoot(document.getElementById('root')).render(<App />)
