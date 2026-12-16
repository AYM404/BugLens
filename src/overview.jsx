// Adapted from React Bits JS + CSS. See licenses/react-bits.txt.
import React, { useLayoutEffect, useRef } from 'react'

export function GradientText({ children }) {
  return <span className="gradient-text__content">{children}</span>
}

function format(value, unit) {
  if (unit === 'time') {
    const seconds = Math.round(value * 60)
    return (
      Math.floor(seconds / 60) +
      'm ' +
      String(seconds % 60).padStart(2, '0') +
      's'
    )
  }
  return String(value) + (unit === 'acceptance' ? '%' : '')
}

export function CountUp({ to, unit, inline = false }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const node = ref.current
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    if (
      !to ||
      reduce.matches ||
      document.activeElement?.matches(':focus-visible')
    )
      return
    const duration = parseFloat(
      getComputedStyle(node).getPropertyValue('--count-duration'),
    )
    if (!(duration > 0)) return
    const start = performance.now()
    let raf
    const render = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration))
      if (t === 1 || reduce.matches) {
        node.removeAttribute('data-count')
        return
      }
      const value = to * (1 - (1 - t) ** 3)
      const rounded =
        unit === 'time'
          ? value
          : unit === 'acceptance'
            ? Math.round(value * 10) / 10
            : Math.round(value)
      node.dataset.count = format(rounded, unit)
      raf = requestAnimationFrame(render)
    }
    render(start)
    return () => {
      cancelAnimationFrame(raf)
      node.removeAttribute('data-count')
    }
  }, [to, unit])
  // Keep the final value in the accessibility tree and reserve its width.
  const Value = inline ? 'span' : 'div'
  const text = to == null ? '—' : format(to, unit)
  return (
    <Value
      className={
        inline
          ? text.length > 5
            ? 'summary-value long-number'
            : 'summary-value'
          : text.length > 7
            ? 'metricvalue long-value'
            : 'metricvalue'
      }
      ref={ref}
    >
      {text}
    </Value>
  )
}

const spotlight = globalThis.matchMedia?.(
  '(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)',
)

export function SpotlightCard({ className = '', children, ...rest }) {
  const edgeRef = useRef(null)
  const lightRef = useRef(null)
  function move(event) {
    if (event.pointerType !== 'mouse' || !spotlight?.matches) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left,
      y = event.clientY - rect.top
    const gradient = `radial-gradient(circle 180px at ${x}px ${y}px, var(--accent), transparent)`
    edgeRef.current.style.background = gradient
    lightRef.current.style.background = gradient
  }
  return (
    <section
      className={'panel spotlight-card ' + className}
      onPointerMove={move}
      {...rest}
    >
      <span
        ref={lightRef}
        className="spotlight-card__light"
        aria-hidden="true"
      />
      <span ref={edgeRef} className="spotlight-card__edge" aria-hidden="true" />
      {children}
    </section>
  )
}
