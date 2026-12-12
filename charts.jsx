import React, { useState, useRef, useEffect } from 'react'
import {
  ArrowUpRight,
  ArrowDownRight,
  CodeXml,
  CircleCheck,
  Timer,
  TriangleAlert,
  Info,
  ArrowRight,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  MoveUpRight,
  ChevronDown,
  Check,
} from 'lucide-react'
import { bins, percent, insights } from './analytics'
import { types, fmt } from './data'

export function Menu({ label, choices, value, onChange, icon, small }) {
  const [open, set] = useState(false)
  const ref = useRef()
  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (!ref.current?.contains(e.target) || e.key === 'Escape') set(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])
  return (
    <div className="menu" ref={ref}>
      <button
        aria-label={label}
        aria-expanded={open}
        className={'btn ' + (small ? 'small' : '')}
        onClick={() => set(!open)}
      >
        {icon}
        {choices.find((x) => x[0] === value)?.[1]}
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="popup">
          {choices.map(([key, name]) => (
            <button
              key={key}
              onClick={() => {
                onChange(key)
                set(false)
              }}
            >
              {name}
              {value === key && <Check size={15} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export function InfoTip({ children }) {
  return (
    <span tabIndex={0} className="infotip" role="note" aria-label={children}>
      <Info size={15} />
      <span>{children}</span>
    </span>
  )
}
function curve(pts, t = 0.16) {
  return pts
    .map(([x, y], i) => {
      if (!i) return 'M' + x + ' ' + y
      const [u, v] = pts[i - 1],
        a = pts[i - 2] || [u, v],
        b = pts[i + 1] || [x, y]
      const clamp = (n) => Math.max(Math.min(y, v), Math.min(Math.max(y, v), n))
      return (
        'C' +
        [
          u + (x - a[0]) * t,
          clamp(v + (y - a[1]) * t),
          x - (b[0] - u) * t,
          clamp(y - (b[1] - v) * t),
          x,
          y,
        ].join(' ')
      )
    })
    .join(' ')
}
function Spark({ values, color, id }) {
  const valid = values.filter((x) => x != null)
  const low = Math.min(...valid),
    hi = Math.max(...valid)
  const d = curve(
    values.map((x, i) => [
      (i * 100) / (values.length - 1 || 1),
      hi === low ? 22 : 35 - (((x ?? low) - low) / (hi - low)) * 30,
    ]),
    0.12,
  )
  return (
    <svg preserveAspectRatio="none" className="spark" viewBox="0 0 100 46">
      <path
        d={d}
        stroke={color}
        strokeWidth="2"
        fill="none"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
      />
    </svg>
  )
}
const metrics = [
  [
    'Problems solved',
    'solved',
    CodeXml,
    '#8588ff',
    'Distinct problem names with at least one accepted submission.',
  ],
  [
    'Acceptance rate',
    'acceptance',
    CircleCheck,
    '#22c55e',
    'Accepted submissions divided by all submissions.',
  ],
  ['Avg. solve time', 'time', Timer, '#38bdf8', ''],
  [
    'Total mistakes',
    'failed',
    TriangleAlert,
    '#f87171',
    'All unsuccessful attempts, including retries.',
  ],
]
export function Metrics({ ctx }) {
  const { s, previous, rows, start, end, prevRows } = ctx
  const values = bins(
    rows,
    start,
    end,
    Math.max(1, Math.ceil((end - start + 1) / 14)),
  )
  return (
    <div className="metrics">
      {metrics.map(([label, k, Icon, c, hint], i) => {
        const value = s[k],
          past = previous[k]
        const change =
          prevRows.length && past && value != null
            ? +(((value - past) * 100) / past).toFixed(1)
            : null
        const better = i < 2 ? change > 0 : change < 0
        const mins = Math.floor(Math.round((value || 0) * 60) / 60)
        return (
          <section key={k} className="metric panel" style={{ '--tone': c }}>
            <div className="flex label">
              <span className="tile">
                <Icon size={18} />
              </span>
              {label}
              <InfoTip>
                {hint ||
                  'Mean of ' +
                    s.timed +
                    ' timed accepts. ' +
                    s.estimated +
                    ' estimated from the previous solve or contest start. Untimed attempts excluded.'}
              </InfoTip>
            </div>
            <div className="metricvalue">
              {value == null ? (
                '—'
              ) : k === 'time' ? (
                <>
                  {mins}
                  <span>m</span>{' '}
                  {String(Math.round(value * 60) % 60).padStart(2, '0')}
                  <span>s</span>
                </>
              ) : (
                value + (i === 1 ? '%' : '')
              )}
            </div>
            <div className="change">
              {change != null ? (
                <>
                  <span className={change === 0 ? '' : better ? 'good' : 'bad'}>
                    {change !== 0 &&
                      (change > 0 ? <ArrowUpRight /> : <ArrowDownRight />)}
                    {Math.abs(change)}%
                  </span>{' '}
                  vs previous
                </>
              ) : (
                <>
                  {k === 'time'
                    ? s.timed +
                      (s.timed === 1 ? ' timed solve' : ' timed solves')
                    : rows.length +
                      (rows.length === 1 ? ' submission' : ' submissions')}
                </>
              )}
            </div>
            {values.length > 1 && value != null && (
              <Spark values={values.map((b) => b[k])} color={c} id={k} />
            )}
          </section>
        )
      })}
    </div>
  )
}
export function Trend({ ctx }) {
  const { start, end, rows } = ctx
  const [mode, setMode] = useState(7),
    [hover, setHover] = useState(null)
  const options = [
    [1, 'Daily'],
    [7, 'Weekly'],
    [30, 'Monthly'],
  ].filter(([d]) => (end - start) / d <= 185)
  const size = options.some((x) => x[0] === mode)
    ? mode
    : options[0]?.[0] || Math.ceil((end - start) / 100)
  const points = bins(rows, start, end, size)
  const [hidden, hide] = useState([])
  const lines = [
    ['count', 'Accepted', '#818cf8'],
    ['failed', 'Failed', '#f97382'],
  ]
  const shown = lines.filter((x) => !hidden.includes(x[0]))
  const max = Math.max(...points.flatMap((p) => shown.map(([k]) => p[k])), 4)
  const step = [
    1, 2, 3, 4, 5, 8, 10, 15, 20, 25, 40, 50, 100, 200, 500, 1000, 2000, 5000,
    10000,
  ].find((x) => x * 4 >= max)
  const pos = (i) =>
    points.length === 1 ? 50 : (i * 100) / (points.length - 1)
  const y = (v) => 100 - (v / (step * 4)) * 100
  const h = hover != null && points[hover] ? hover : null
  const n = points.length
  const [narrow, setNarrow] = useState(window.innerWidth < 500)
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < 500)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const skip = Math.max(1, Math.ceil((n - 1) / (narrow ? 3 : 6)))
  return (
    <section className="panel trend">
      <div className="spread">
        <h2>Submission trends</h2>
        <Menu
          small
          label="Chart interval"
          choices={options.length ? options : [[size, 'Grouped']]}
          value={size}
          onChange={(v) => {
            setMode(v)
            setHover(null)
          }}
        />
      </div>
      <div className="legend">
        {lines.map(([k, l, c]) => (
          <button
            key={k}
            style={{ opacity: hidden.includes(k) ? 0.4 : 1 }}
            aria-pressed={!hidden.includes(k)}
            onClick={() => hide(hidden.includes(k) || hidden.length ? [] : [k])}
          >
            <i style={{ background: c }} />
            {l}
          </button>
        ))}
      </div>
      <div
        className="graph"
        tabIndex={0}
        role="group"
        aria-label="Submissions over time. Use arrow keys to inspect data."
        onKeyDown={(e) => {
          if (['ArrowLeft', 'ArrowRight'].includes(e.key))
            setHover(
              Math.min(
                n - 1,
                Math.max(0, (h ?? 0) + (e.key === 'ArrowLeft' ? -1 : 1)),
              ),
            )
        }}
        onBlur={() => setHover(null)}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect()
          setHover(Math.round(((e.clientX - b.left) / b.width) * (n - 1)))
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <div className="guide" key={i} style={{ bottom: i * 25 + '%' }}>
            <span>{step * i}</span>
          </div>
        ))}
        {points.map(
          (p, i) =>
            ((i % skip === 0 && n - 1 - i >= skip * 0.8) || i === n - 1) && (
              <span className="tick" key={i} style={{ left: pos(i) + '%' }}>
                {p.label}
              </span>
            ),
        )}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="plot">
          {shown.map(([k, , c]) => {
            const d = curve(
              points.map((p, i) => [pos(i), y(p[k])]),
              0.19,
            )
            return (
              <g key={k}>
                <path
                  d={d}
                  fill="none"
                  stroke={c}
                  strokeWidth="2.7"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            )
          })}
        </svg>
        {shown.map(([k, , c]) =>
          points.map(
            (p, i) =>
              (i === h || n === 1 || i === n - 1) && (
                <i
                  key={k + i}
                  className="point"
                  style={{
                    left: pos(i) + '%',
                    top: y(p[k]) + '%',
                    background: c,
                    borderColor: 'var(--card)',
                  }}
                />
              ),
          ),
        )}
        {h != null && (
          <div className="cross" style={{ left: pos(h) + '%' }}>
            <div
              className="hoverbox"
              style={pos(h) > 56 ? { right: 10 } : { left: 10 }}
            >
              {points[h].label}
              {size > 1 && ' – ' + fmt(points[h].last)}
              {shown.map(([k, l, c]) => (
                <div key={k} className="spread">
                  <span>
                    <i style={{ background: c }} />
                    {l}
                  </span>
                  <b>{points[h][k]}</b>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
export function Breakdown({ ctx, open }) {
  const { s } = ctx
  const [hover, set] = useState(null)
  let a = 0
  const parts = types
    .map((t, i) => ({ ...t, i, rows: s.loss.filter((x) => x.type === i) }))
    .filter((t) => t.rows.length)
    .sort((a, b) => b.rows.length - a.rows.length)
  const current = parts.find((t) => t.i === hover)
  return (
    <section className="panel breakdown">
      <div className="spread">
        <h2>
          Mistake breakdown{' '}
          <InfoTip>
            Share of all unsuccessful submissions by cause. Select a category to
            inspect the evidence.
          </InfoTip>
        </h2>
        <button
          className="icon"
          onClick={() => open()}
          aria-label="Open mistakes"
        >
          <MoveUpRight size={19} />
        </button>
      </div>
      {s.failed ? (
        <div className="breakbody">
          <div className="donut" onPointerLeave={() => set(null)}>
            <svg viewBox="0 0 120 120">
              {parts.map((t) => {
                const fraction = (t.rows.length / s.failed) * 100
                const gap =
                  parts.length === 1 ? 0 : Math.min(0.74, fraction / 4)
                const offset = a
                a += fraction
                return (
                  <circle
                    key={t.i}
                    onPointerEnter={() => set(t.i)}
                    onClick={() => open(t.i)}
                    pathLength="100"
                    cx="60"
                    cy="60"
                    r="50"
                    transform="rotate(-90 60 60)"
                    fill="none"
                    stroke={t.color}
                    strokeDasharray={fraction - gap + ' 100'}
                    strokeDashoffset={-offset - gap / 2}
                    strokeWidth={hover === t.i ? 16 : 13}
                    opacity={current && hover !== t.i ? 0.5 : 1}
                  />
                )
              })}
            </svg>
            <div>
              <strong>{current ? current.rows.length : s.failed}</strong>
              <small>{current?.short || 'Mistakes'}</small>
            </div>
          </div>
          <div className="categories">
            {parts.map((t) => (
              <button
                key={t.i}
                onPointerEnter={() => set(t.i)}
                onPointerLeave={() => set(null)}
                onClick={() => open(t.i)}
              >
                <i style={{ background: t.color }} />
                {t.name}
                <strong>{percent(t.rows.length, s.failed)}%</strong>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="empty">No failed submissions this period.</div>
      )}
    </section>
  )
}
export function Insight({ ctx, go }) {
  const cards = insights(ctx.rows)
  const [index, set] = useState(0)
  const c = cards[index % cards.length]
  return (
    <section className="panel insight">
      <div className="spread">
        <h2>
          <Sparkles size={18} color="var(--accent)" />
          Key insights
        </h2>
        {cards.length > 1 && (
          <div className="switches">
            <button
              aria-label="Previous insight"
              onClick={() => set((index + cards.length - 1) % cards.length)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next insight"
              onClick={() => set((index + 1) % cards.length)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>

      <div className="insighttext">
        <h3>{c.title}</h3>
        <p>{c.body}</p>
        <div className="recommendation">
          <b>Next step</b>
          <p>{c.action}</p>
        </div>
      </div>
      <div className="spread insightfoot">
        <button className="link" onClick={() => go(c.page)}>
          Explore insight <ChevronRight />
        </button>
        <div>
          {cards.map((_, i) => (
            <button
              key={i}
              className={i === index % cards.length ? 'active' : ''}
              aria-label={'Insight ' + (i + 1)}
              onClick={() => set(i)}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
