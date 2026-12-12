import React from 'react'
export function Brand() {
  return (
    <span className="brand">
      <svg
        width="37"
        height="34"
        viewBox="0 0 37 34"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M.5 17 10 4h7L7.6 17 17 30h-7zM19.5 4h7L36 17l-9.5 13h-7l9.4-13z" />
        <path d="M19.5 10h5l-7.4 14h-5z" />
      </svg>
      <span>CodeTrace</span>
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
