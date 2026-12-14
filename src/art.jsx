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

export function TraceStack() {
  return (
    <svg
      className="trace-art"
      viewBox="0 0 460 270"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <pattern id="pins" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="9" cy="9" r="1" fill="#394052" />
        </pattern>
        <path
          id="plate"
          d="M120 95 Q110 89 120 83 L219 29 Q230 23 241 29 L340 83 Q350 89 340 95 L241 149 Q230 155 219 149Z"
        />
      </defs>
      <rect width="460" height="270" fill="url(#pins)" />
      <g stroke="#495574" strokeLinejoin="round">
        <path
          d="M32 100L230 208 425 102M57 209l172-94 168 92M93 35l275 150M90 184L360 37"
          strokeDasharray="4 5"
        />
        <path
          stroke="#7798fc"
          d="M18 147h41l91 50 80-43 79 43 76-42h56M67 66h38l46 25M303 94l63-35h36"
        />
        {[
          [18, 147],
          [441, 155],
          [67, 66],
          [402, 59],
        ].map(([x, y]) => (
          <circle
            key={x}
            cx={x}
            cy={y}
            r="4"
            fill="#101421"
            stroke="#86a6ff"
            strokeWidth="2"
          />
        ))}
        {[76, 38, 0].map((y) => (
          <g key={y} transform={'translate(0 ' + y + ')'}>
            <use href="#plate" y="9" fill="#131927" />
            <use
              href="#plate"
              fill={y ? '#1c263c' : '#263a71'}
              stroke={y ? '#6080c7' : '#93b3ff'}
              strokeWidth="1.5"
            />
            <path d="M134 112l18 10m5 3 6 3" stroke="#87a7ff" strokeWidth="3" />
          </g>
        ))}
        <path
          d="M209 72l-31 17 31 17m42-34 31 17-31 17m-7-47-28 60"
          stroke="#e2ebff"
          strokeWidth="8"
        />
      </g>
    </svg>
  )
}
