import { Tests } from './tests'
import { record, reconcile } from './exercises'
import { GradientText } from './overview'
import React, { useEffect, useState, useMemo, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Plus,
  Users,
  Upload,
  CalendarDays,
  FileText,
  Database,
  ScanLine,
  Download,
  RefreshCw,
  MonitorDown,
} from 'lucide-react'
import './style.css'
import './dashboard.css'
import './mono.css'
import './guest.css'
import './access.css'
import './motion.css'
import {
  endSession,
  forgetAccount,
  rememberEmail,
  restoreAccount,
  savedEmail,
  watchAccount,
} from './auth'
import { Access } from './access'
import { CookieNotice, Privacy, Policy } from './privacy'
import { Start, LogAttempt, Profiles } from './start'
import { emptyProject, mergeHistory } from './workspace'
import { openWorkspace } from './storage'
import { Import, Modal } from './dialogs'
import Review, { makeDocument } from './review'
import { detectLanguage, explainAttempt } from './diagnostics'
import { today, types, fmt, csv, demo } from './data'
import { prepare, stats, unique } from './analytics'
import { Sidebar, Header, pages } from './navigation'
import { Avatar } from './art'
import { Metrics, Trend, Breakdown, Insight, Menu } from './charts'
import {
  PatternTable,
  Submissions,
  Mistakes,
  Practice,
  Report,
  Detail,
  Edit,
  Empty,
  save,
} from './views'
const routes = pages.map(
  ([name]) => '#' + name.toLowerCase().replaceAll(' ', '-'),
)
const route = () => Math.max(0, routes.indexOf(location.hash))
const counted = (n, noun) =>
  n.toLocaleString() + ' ' + noun + (n === 1 ? '' : 's')

const rangeOptions = [
  [30, 'Last 30 days'],
  [90, 'Last 90 days'],
  [180, 'Last 180 days'],
  [365, 'Last year'],
  [0, 'All time'],
]
export default function App() {
  const [session, set] = useState(null)
  useEffect(() => {
    const workspace = openWorkspace()
      .then(async (store) => {
        const project = await store.loadProject()
        if (!project) throw Error('Missing profile')
        return { store, project }
      })
      .catch(() => ({ project: emptyProject(), store: null }))
    Promise.all([workspace, restoreAccount()]).then(([local, account]) =>
      set({ ...local, account }),
    )
  }, [])
  return session ? (
    <Workspace session={session} />
  ) : (
    <p className="empty" role="status">
      Opening local history…
    </p>
  )
}
function Workspace({ session }) {
  const { store } = session
  const [warning, warnStorage] = useState(
    store
      ? ''
      : 'Storage unavailable. Only this tab will retain changes. Export before closing.',
  )
  const [account, setAccount] = useState(session.account)
  useEffect(() => {
    savedEmail()
  }, [])
  useEffect(() => {
    if (!account) return
    const unsubscribe = watchAccount(account, setAccount)
    const expire = () => {
      if (Date.now() >= account.expires) {
        unsubscribe()
        forgetAccount()
        void account.client.dispose()
        setAccount(null)
        tell('Session ended. You can continue as a guest.')
      }
    }
    const timer = setTimeout(
      expire,
      Math.max(0, account.expires - Date.now() + 10),
    )
    document.addEventListener('visibilitychange', expire)
    return () => {
      unsubscribe()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', expire)
    }
  }, [account])
  async function signOut() {
    setAccount(null)
    rememberEmail('')
    setNav(false)
    setStack([{ kind: 'access' }])
    const revoked = await endSession(account.client)
    tell(
      revoked
        ? 'Signed out.'
        : 'Signed out on this device. Server sign-out could not be confirmed.',
    )
  }
  const [observations, setObservations] = useState(new Map())

  function changeSeen(change) {
    setObservations((prev) => {
      const copy = new Map(prev)
      const rows = change(copy.get(project.key) || [])
      if (rows.length) copy.set(project.key, rows)
      else copy.delete(project.key)
      return copy
    })
  }
  function observe(doc, issues, result) {
    changeSeen((rows) => record(rows, doc, issues, result))
  }
  const [profiles, setProfiles] = useState([])
  const [project, setProject] = useState(session.project),
    [range, setRange] = useState(0)
  const [page, setPage] = useState(route),
    [stack, setStack] = useState(() =>
      location.hash === '#sign-in' && !session.account
        ? [{ kind: 'access' }]
        : [],
    ),
    [nav, setNav] = useState(false),
    [toast, tell] = useState('')
  const pendingSave = useRef(null)
  function saveWithConfirmation(next, message) {
    // A reload is safe only after IndexedDB commits both the profile and active key.
    if (store && !next.sample) pendingSave.current = { next, message }
    else tell(message + (next.sample ? ' · Preview only' : ' · This tab only'))
    setProject(next)
  }
  const [collapsed, collapse] = useState(false)
  const [mobile, setMobile] = useState(() => window.innerWidth <= 970)
  const rail = useRef(null)
  const toggle = useRef(null)
  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 970px)')
    const resize = () => {
      setMobile(narrow.matches)
      setNav(false)
    }
    narrow.addEventListener('change', resize)
    return () => narrow.removeEventListener('change', resize)
  }, [])
  useEffect(() => {
    if (!nav) return
    rail.current.querySelector('.mobile').focus()
    return () => toggle.current?.focus()
  }, [nav])
  const [docs, setDocs] = useState(() => [makeDocument()])
  const [active, select] = useState(docs[0].id)
  const { data, profile, tasks = {} } = project
  const identity = account?.displayName || account?.email || profile
  const history = useMemo(() => prepare(data), [data])
  const recentFailure = history.findLast(
    (r) => !r.ok && !r.notes && !r.source && r.override == null,
  )
  const end = range ? today() : (history.at(-1)?.day ?? today()),
    start = range ? end - range + 1 : Math.min(history[0]?.day ?? end, end)
  const rows = history.filter((x) => x.day >= start && x.day <= end),
    prevRows = history.filter(
      (x) => range && x.day < start && x.day >= start - range,
    )
  useEffect(() => {
    function navigate() {
      setPage(route())
      setNav(false)
      setStack(
        location.hash === '#sign-in' && !account ? [{ kind: 'access' }] : [],
      )
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [account])
  const go = (p) => {
    if (location.protocol !== 'file:' && route() !== p)
      window.history.pushState(null, '', routes[p])
    else if (location.hash === '#sign-in') historyReplace()
    setPage(p)
    setNav(false)
    setStack([])
    window.scrollTo(0, 0)
  }
  function add(files, keepBlank = false) {
    if (!files.length) return
    setDocs((prev) =>
      !keepBlank && prev.length === 1 && !prev[0].text && !prev[0].original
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
  function closeDialogs() {
    if (location.hash === '#sign-in') historyReplace()
    setStack([])
  }
  function historyReplace() {
    try {
      window.history.replaceState(null, '', location.href.split('#')[0])
    } catch {
      location.hash = ''
    }
  }
  const hide = () => setStack((x) => x.slice(0, -1))
  const m = stack.at(-1)
  const previewBackup = useRef(null)
  function preview(data, label) {
    previewBackup.current = { project, docs, active }
    const blank = makeDocument()
    setDocs([blank])
    select(blank.id)
    setProject({ ...emptyProject(label), sample: true, data })
    setRange(0)
    go(0)
  }
  function leavePreview() {
    changeSeen(() => [])
    const saved = previewBackup.current
    setProject(saved.project)
    setDocs(saved.docs)
    select(saved.active)
    previewBackup.current = null
    setRange(0)
    go(0)
  }
  const ctx = {
    history,
    sample: project.sample,
    trySample: () => preview(demo(), 'Sample data'),
    // Keep contact details out of printable practice reports.
    profile: account ? 'Practice history' : profile,
    signedIn: !!account,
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
      doc.problem = row.problem
      if (!row.ok)
        doc.context = {
          message: explainAttempt(row),
          fixed: row.fixed,
          pairedWith: row.pairedWith,
        }
      add([doc])
    },
    update: (id, updates) => {
      saveWithConfirmation(
        {
          ...project,
          data: data.map((r) => (r.id === id ? { ...r, ...updates } : r)),
        },
        'Review saved. Analysis updated.',
      )
    },
  }
  useEffect(() => {
    document.title = pages[page][2] + ' · BugLens'
  }, [page])
  useEffect(() => {
    if (!store || project.sample) return
    if (
      project === session.project &&
      !data.length &&
      !Object.keys(tasks).length &&
      profile === 'My workspace'
    ) {
      store
        .listProfiles()
        .then(setProfiles)
        .catch(() => warnStorage('Could not open profiles.'))
      return
    }
    store
      .storeProject(project)
      .then(() => {
        if (pendingSave.current?.next === project) {
          tell(pendingSave.current.message)
          pendingSave.current = null
        }
        return store.listProfiles()
      })
      .then(setProfiles)
      .catch(() =>
        warnStorage(
          'Save failed. Check browser storage and export before closing.',
        ),
      )
  }, [project, store])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => tell(''), 3500)
    return () => clearTimeout(id)
  }, [toast])
  function replace(incoming) {
    const next = mergeHistory(project, incoming)
    const count = next.data.length - project.data.length
    setRange(0)
    go(0)
    saveWithConfirmation(
      next,
      count
        ? count + (count === 1 ? ' submission added' : ' submissions added')
        : 'Already imported. No duplicate attempts added.',
    )
  }
  function switchTo(next) {
    if (project.sample || next.key === project.key) changeSeen(() => [])
    previewBackup.current = null
    const blank = makeDocument()
    setDocs([blank])
    select(blank.id)
    setProject(next)
    setRange(0)
    go(0)
  }
  const modalTitles = {
    access: 'Sign in',
    privacy: 'Privacy & data',
    info: 'Your workspace',
    help: 'Help & shortcuts',
    search: 'Search submissions',
    import: 'Import data',
    edit: 'Submission review',
    type: types[m?.type]?.name,
    reset: 'Clear local progress?',
    log: m?.doc?.suggestion ? 'Log problem' : 'Log practice',
    profiles: 'Local profiles',
  }
  const Page = [null, Mistakes, null, Practice, Report][page]
  return (
    <div className={'layout ' + (collapsed ? 'mini' : '')}>
      <Sidebar
        account={account}
        signOut={signOut}
        rail={rail}
        nav={nav}
        setNav={setNav}
        go={go}
        page={page}
        show={show}
        profile={identity}
        sample={project.sample}
      />
      {nav && (
        <button
          className="curtain"
          tabIndex={-1}
          aria-label="Close navigation"
          onClick={() => setNav(false)}
        />
      )}
      <div className="canvas" inert={nav}>
        <Header
          toggle={toggle}
          mobile={mobile}
          nav={nav}
          setNav={setNav}
          collapsed={collapsed}
          collapse={collapse}
          page={page}
          show={show}
          sample={project.sample}
          leavePreview={leavePreview}
        />
        <CookieNotice open={() => show({ kind: 'privacy' })} />
        <main key={page} className={page === 0 ? 'shell overview' : 'shell'}>
          {project.sample && (
            <div className="notice preview">
              <span>
                <ScanLine size={16} />
                {profile} · Temporary preview. Edits disappear when you leave.
              </span>
              <button className="btn" onClick={leavePreview}>
                Clear preview
              </button>
            </div>
          )}
          {warning && (
            <div role="alert" className="notice">
              {warning}
              <button onClick={() => warnStorage('')}>Dismiss</button>
            </div>
          )}
          {page === 2 ? (
            <Tests ctx={ctx} seen={observations.get(project.key) || []} />
          ) : page === 5 ? (
            <Review
              observe={observe}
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
                  <h1>
                    <GradientText>{pages[page][2]}</GradientText>
                  </h1>
                  {page === 0 && data.length > 0 && (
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
                      className={data.length ? 'btn primary' : 'btn'}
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
                <div
                  className={page === 0 ? 'bento' : 'stack'}
                  key={range + '-' + profile}
                >
                  {page === 0 ? (
                    <>
                      <Metrics ctx={ctx} />
                      {recentFailure && !project.sample && (
                        <section className="notice spread preview">
                          <span>
                            Review a failed attempt · {recentFailure.problem} (
                            {recentFailure.verdict})
                          </span>
                          <button
                            className="btn"
                            onClick={() =>
                              show({ kind: 'edit', id: recentFailure.id })
                            }
                          >
                            Add notes or compare code
                          </button>
                        </section>
                      )}
                      <Trend ctx={ctx} />
                      <Breakdown
                        ctx={ctx}
                        open={(type) =>
                          type == null ? go(1) : show({ kind: 'type', type })
                        }
                      />
                      <PatternTable ctx={ctx} />
                      <Insight ctx={ctx} go={go} />
                    </>
                  ) : (
                    <Page ctx={ctx} />
                  )}
                </div>
              )}
              {data.length > 0 && (
                <footer className="spread">
                  <button
                    className="flex"
                    onClick={() => show({ kind: 'info' })}
                  >
                    <Database size={14} />
                    {identity} · {counted(rows.length, 'submission')}
                  </button>
                  <span>
                    {fmt(start, true)} – {fmt(end, true)}
                  </span>
                </footer>
              )}
            </>
          )}
        </main>
      </div>
      {m && (
        <Modal
          access={m.kind === 'access'}
          key={stack.length}
          title={modalTitles[m.kind] || m.name}
          wide={[
            'type',
            'group',
            'pattern',
            'round',
            'search',
            'edit',
          ].includes(m.kind)}
          back={stack.length > 1}
          hide={m.kind === 'access' ? closeDialogs : hide}
          close={closeDialogs}
        >
          {m.kind === 'access' ? (
            <Access
              leave={closeDialogs}
              signedIn={(session, saved) => {
                setAccount(session)
                if (!saved) tell('Email storage unavailable.')
              }}
            />
          ) : m.kind === 'privacy' ? (
            <Privacy
              restored={async (activate) => {
                setProfiles(await store.listProfiles())
                if (
                  activate &&
                  !project.sample &&
                  !data.length &&
                  !Object.keys(tasks).length
                )
                  setProject(await store.loadProject())
              }}
              account={account}
              store={store}
              show={show}
              leave={closeDialogs}
            />
          ) : m.kind === 'policy' ? (
            <Policy name={m.name} />
          ) : m.kind === 'import' ? (
            <Import
              handle={m.handle}
              replace={replace}
              profile={account ? 'this browser' : profile}
              add={add}
            />
          ) : m.kind === 'profiles' ? (
            <Profiles
              project={project}
              profiles={profiles}
              change={async (id, name) => {
                try {
                  const next = id
                    ? await store.loadProject(id)
                    : emptyProject(name)
                  if (!next) throw Error()
                  switchTo(next)
                } catch {
                  warnStorage('Could not open that profile.')
                  hide()
                }
              }}
            />
          ) : m.kind === 'log' ? (
            <LogAttempt
              doc={m.doc}
              save={(incoming) => {
                if (m.doc && incoming.data[0]?.verdict !== 'AC') {
                  const d = m.doc
                  changeSeen((rows) => reconcile(rows, d, incoming.data[0]))
                }
                replace(incoming)
              }}
            />
          ) : m.kind === 'search' ? (
            <Submissions
              ctx={{ ...ctx, rows: history }}
              rows={history}
              title="All submissions"
              limit={7}
            />
          ) : m.kind === 'help' ? (
            <div className="stack help-list">
              <div>
                <h3>Analyze contest history</h3>
                <p>
                  Log practice or import a CSV or JSON file. Choose a mistake to
                  see its evidence. Press <kbd>Ctrl + K</kbd> or{' '}
                  <kbd>⌘ + K</kbd> to search all attempts.
                </p>
              </div>
              <div>
                <h3>Review a solution</h3>
                <p>
                  Upload source files or paste code. Use Run to test a program
                  with input. Select an issue to go to its line. Apply a
                  suggested change, then use <kbd>Ctrl + Z</kbd> or{' '}
                  <kbd>⌘ + Z</kbd> to undo. Download the code before leaving the
                  page.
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
            <Edit ctx={{ ...ctx, rows: history }} id={m.id} close={hide} />
          ) : m.kind === 'info' ? (
            <div className="stack settings-list">
              <div className="flex">
                <Avatar profile={identity} />
                <div className="account-name">
                  <h3>{identity}</h3>
                  {account && (
                    <p>{account.displayName ? account.email : 'Signed in'}</p>
                  )}
                  <p>
                    {counted(data.length, 'submission')} ·{' '}
                    {project.sample
                      ? 'Temporary preview'
                      : store
                        ? 'Saved in this browser'
                        : 'This tab only'}
                  </p>
                </div>
              </div>
              <p>
                Your work stays in this browser. Supabase processes your account
                details when you sign up, sign in or recover a password. No
                history is synced. Anyone using this browser profile can access
                its saved work.
              </p>
              {account ? (
                <button className="btn" onClick={signOut}>
                  Sign out
                </button>
              ) : (
                <button
                  className="btn"
                  onClick={() => show({ kind: 'access' })}
                >
                  Sign in
                </button>
              )}
              <button className="btn" onClick={() => show({ kind: 'privacy' })}>
                Privacy &amp; data
              </button>
              <button
                className="btn"
                disabled={!data.length || project.sample}
                onClick={() => save(csv(data), 'BugLens-history.csv')}
              >
                <Download />
                Export history as CSV
              </button>
              <button
                className="btn"
                onClick={() =>
                  project.sample ? leavePreview() : show({ kind: 'import' })
                }
              >
                <Upload />
                {project.sample ? 'Exit preview' : 'Import new history'}
              </button>
              {(!account || profiles.length > 1) && (
                <button
                  className="btn"
                  onClick={() => show({ kind: 'profiles' })}
                >
                  <Users />
                  New or switch profile
                </button>
              )}
              <button className="btn" onClick={() => show({ kind: 'reset' })}>
                <RefreshCw />
                Clear my progress
              </button>
              <div className="guidance panel">
                <h3>How classification works</h3>
                <p>
                  BugLens checks notes and code changes for known patterns, then
                  uses test and resource clues and verdicts. Suggested causes
                  need verification. Click a submission to review or override
                  its category.
                </p>
              </div>
              {location.protocol !== 'file:' && (
                <a
                  className="link"
                  download="BugLens-offline.zip"
                  href="./BugLens-offline.zip"
                >
                  <MonitorDown size={16} /> Download offline app
                </a>
              )}
            </div>
          ) : m.kind === 'reset' ? (
            <div className="stack">
              <p>
                This removes submissions, notes, goals and open editor files for{' '}
                {account ? 'the active workspace' : profile} in this browser.
                Other profiles are unaffected. This cannot be undone.
              </p>
              <button
                className="btn primary"
                onClick={() => {
                  project.sample
                    ? leavePreview()
                    : switchTo(emptyProject(profile, project.key))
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
// Fast Refresh updates the mounted components when Vite re-evaluates this entry.
if (!import.meta.hot?.data.mounted) {
  createRoot(document.getElementById('root')).render(<App />)
  if (import.meta.hot) import.meta.hot.data.mounted = true
}
