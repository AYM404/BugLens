import React from 'react'
import {
  LayoutDashboard,
  X,
  Bug,
  PanelLeft,
  Settings2,
  ChevronsUpDown,
  ChevronRight,
  CircleHelp,
  Search,
  CodeXml,
  ClipboardCheck,
  SquareCode,
  FileChartColumn,
  Upload,
  LogOut,
  LogIn,
  UserRound,
} from 'lucide-react'
import { Brand, Avatar } from './art'
export const pages = [
  ['Overview', LayoutDashboard, 'Performance overview'],
  ['Mistakes', Bug, 'Mistake analysis'],
  ['Tests', ClipboardCheck, 'Tests'],
  ['Practice', SquareCode, 'Practice history'],
  ['Reports', FileChartColumn, 'Reports'],
  ['Code review', CodeXml, 'Code review'],
]
// React Bits Pill Nav mobile menu. The existing rail owns focus and dismissal.
export function Sidebar({
  account,
  signOut,
  rail,
  nav,
  setNav,
  go,
  page,
  show,
  profile,
  sample,
}) {
  return (
    <aside
      id="navigation"
      ref={rail}
      aria-label="Workspace navigation"
      className={'rail ' + (nav ? 'display' : '')}
    >
      <div className="railbrand">
        <button onClick={() => go(0)} aria-label="BugLens home">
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
      <nav aria-label="Main" className="railitems pill-nav__panel">
        {[
          [0, 1, 3],
          [5, 2, 4],
        ].map((indices, index) => (
          <div key={index} className="railgroup pill-nav__menu">
            <small>{index ? 'Tools' : 'Analytics'}</small>
            {indices.map((i) => {
              const [name, Icon] = pages[i]
              return (
                <button
                  key={name}
                  aria-label={name}
                  title={name}
                  aria-current={i === page ? 'page' : undefined}
                  className={'pill-nav__row' + (i === page ? ' selected' : '')}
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
            aria-label={account ? 'Account' : 'Sign in'}
            title={account ? 'Account' : 'Sign in'}
            onClick={() => show({ kind: account ? 'info' : 'access' })}
          >
            {account ? <UserRound /> : <LogIn />}
            <span>{account ? 'Account' : 'Sign in'}</span>
          </button>
          {account && (
            <button aria-label="Sign out" title="Sign out" onClick={signOut}>
              <LogOut />
              <span>Sign out</span>
            </button>
          )}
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
      </nav>
      <button
        className="railprofile"
        aria-label="Profile and data settings"
        onClick={() => show({ kind: 'info' })}
      >
        <Avatar profile={profile} />
        <span className="accounttitle">
          {profile}
          <small>
            {account
              ? account.displayName
                ? account.email
                : 'Signed in'
              : sample
                ? 'Temporary preview'
                : 'Local profile'}
          </small>
        </span>
        <ChevronsUpDown size={16} />
      </button>
    </aside>
  )
}
export function Header({
  toggle,
  mobile,
  nav,
  setNav,
  collapsed,
  collapse,
  page,
  show,
  sample,
  leavePreview,
}) {
  return (
    <header className="top">
      <div className="spread topinner">
        <div className="flex crumbs">
          <button
            className="icon"
            ref={toggle}
            aria-controls="navigation"
            aria-expanded={mobile ? nav : !collapsed}
            aria-label="Toggle navigation"
            title="Toggle navigation"
            onClick={() => (mobile ? setNav(!nav) : collapse(!collapsed))}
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
            className="quickfind"
            aria-label="Search submissions"
            title="Search submissions (Ctrl + K)"
            onClick={() => show({ kind: 'search' })}
          >
            <Search size={16} />
            <span>Search submissions</span>
            <kbd>{navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
          </button>
          <button
            className="btn"
            aria-label={sample ? 'Exit preview' : 'Import data'}
            onClick={() => (sample ? leavePreview() : show({ kind: 'import' }))}
          >
            {sample ? <LogOut /> : <Upload />}
            {sample ? 'Exit preview' : 'Import data'}
          </button>
        </div>
      </div>
    </header>
  )
}
