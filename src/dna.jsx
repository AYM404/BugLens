import React from 'react'
import { group, confidence, contestStats } from './analytics'
import { types } from './data'
export function dna(rows, cards, sample) {
  const changes = contestStats(rows)
    .reverse()
    .map((r) => r.rows.find((x) => x.newRating != null))
    .filter(Boolean)
  const top = group(
    rows.filter((x) => !x.ok),
    'type',
  ).slice(0, 3)
  const insight = cards.find((c) => c.n >= 3)
  return [
    sample
      ? 'CodeTrace   /   Temporary preview (sample or public data)'
      : 'CodeTrace   /   Selected period',
    'Mistake DNA',
    'Failures by suggested category',
    ...top.map(
      ([t, items]) => types[t].name + '   ·   ' + confidence(items.length),
    ),
    ...(top.length ? [] : ['No failed attempts']),
    changes.length
      ? 'Rating   ' +
        (changes[0].oldRating ?? changes[0].newRating) +
        ' → ' +
        changes.at(-1).newRating +
        '   ·   ' +
        confidence(changes.length)
      : 'Rating history unavailable',
    insight
      ? insight.title + '   ·   ' + confidence(insight.n)
      : 'More comparable attempts needed',
    insight?.evidence || '',
    'Rule-based estimates. Check individual cases before drawing conclusions.',
  ]
}
export function DNA({ ctx, cards }) {
  function download() {
    const lines = dna(ctx.rows, cards, ctx.sample)
    const canvas = document.createElement('canvas')
    canvas.width = 1280
    canvas.height = 90 + lines.length * 78
    const c = canvas.getContext('2d')
    c.fillStyle = '#111319'
    c.fillRect(0, 0, canvas.width, canvas.height)
    lines.forEach((line, i) => {
      c.fillStyle = i === 1 ? '#ffffff' : i < 3 ? '#95b2ff' : '#d6dbe7'
      c.font =
        (i === 1 ? 'bold 58px' : i === lines.length - 1 ? '24px' : '30px') +
        ' Arial'
      c.fillText(line, 65, 75 + i * 78, 1150)
    })
    const link = document.createElement('a')
    link.href = canvas.toDataURL()
    link.download = 'CodeTrace-DNA.png'
    link.click()
  }
  return (
    <button className="btn" onClick={download}>
      Mistake DNA · PNG
    </button>
  )
}
