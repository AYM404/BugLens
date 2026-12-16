import React from 'react'
import beetle from './beetle.png'

export function Brand() {
  return (
    <span className="brand">
      <svg
        width="34"
        height="34"
        viewBox="0 0 32 32"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M8 1h3v3H8zm13 0h3v3h-3zM11 4h10v3h2v3H9V7h2zM6 12h9v18h-4v-2H8v-3H6zm11 0h9v13h-2v3h-3v2h-4z" />
        <path
          d="M2 8v5h5M2 26v-4h5m-7-5h7M30 8v5h-5m5 13v-4h-5m7-5h-7"
          stroke="currentColor"
          strokeWidth="2.6"
          fill="none"
        />
      </svg>
      <span>BugLens</span>
    </span>
  )
}
export function Avatar({ profile }) {
  return (
    <span className="avatar">
      {profile
        .replace(/^@/, '')
        .split(/[ ._-]/)
        .filter(Boolean)
        .slice(0, 2)
        .map((x) => x[0])
        .join('')
        .toUpperCase()}
    </span>
  )
}

export function LensArt() {
  return (
    <div className="specimen" aria-hidden="true">
      <svg
        viewBox="0 0 600 444"
        fill="none"
        stroke="currentColor"
        strokeWidth=".8"
      >
        <path opacity=".36" d="M10 222h580M300 0v444" strokeDasharray="3 6" />
        <circle cx="300" cy="222" r="158" strokeOpacity=".35" />
        <circle
          cx="300"
          cy="222"
          r="197"
          strokeDasharray="1 5"
          strokeOpacity=".52"
        />
        {Array.from({ length: 80 }, (_, i) => (
          <path
            key={i}
            d={i % 5 ? 'M300 53v4' : 'M300 46v11'}
            transform={'rotate(' + i * 4.5 + ' 300 222)'}
            opacity={i % 5 ? 0.35 : 0.9}
          />
        ))}
        <path
          d="M98 63h-12v12M502 63h12v12M98 381h-12v-12M502 381h12v-12M59 222h12m-6-6v12m464-6h12m-6-6v12"
          strokeWidth="1.3"
        />
      </svg>
      <img src={beetle} alt="" width="1200" height="888" />
    </div>
  )
}
