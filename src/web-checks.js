import { parser as javascript } from '@lezer/javascript'
import { parser as html } from '@lezer/html'
import { parser as css } from '@lezer/css'
import { SQLite } from '@codemirror/lang-sql'

export const webParsers = {
  js: javascript,
  ts: javascript.configure({ dialect: 'ts' }),
  html,
  css,
  sql: SQLite.language.parser,
}
const optionalEnd = new Set(
  'html head body p li dt dd rt rp optgroup option colgroup thead tbody tfoot tr td th area base br col embed hr img input link meta param source track wbr'.split(
    ' ',
  ),
)

function markup(doc, tree, report) {
  const text = (n) => doc.slice(n.from, n.to)
  const closing = new Map()
  tree.iterate({
    enter(n) {
      if (n.name === 'OpenTag' || n.name === 'SelfClosingTag') {
        const seen = new Set()
        for (const attr of n.node.getChildren('Attribute')) {
          const key = attr.getChild('AttributeName')
          if (!key) continue
          const name = text(key).toLowerCase()
          if (seen.has(name))
            report(
              key.from,
              key.to,
              'Duplicate attribute',
              'Keep only one ' + name + ' attribute.',
            )
          seen.add(name)
        }
      }
      if (n.name === 'MismatchedCloseTag') {
        report(
          n.from,
          n.to,
          'Unexpected closing tag',
          'Check the nesting of ' + text(n) + '.',
        )
      }
      if (n.name !== 'Element') return
      const el = n.node
      const start = el.getChild('OpenTag')?.getChild('TagName')
      if (!start) return
      const tag = text(start)
      const end = el.getChild('CloseTag')?.getChild('TagName')
      if (end) {
        if (tag.toLowerCase() !== text(end).toLowerCase())
          report(
            end.from,
            end.to,
            'Mismatched closing tag',
            'Close <' + tag + '> with </' + tag + '>.',
            tag,
          )
      } else if (!optionalEnd.has(tag.toLowerCase())) {
        closing.set(n.to, '</' + tag + '>' + (closing.get(n.to) || ''))
      }
    },
  })
  for (const [pos, tags] of closing)
    report(
      pos,
      pos,
      'Missing closing tag',
      'Add ' + tags + ' to close the open element.',
      tags,
    )
}

function stylesheet(mask, report) {
  for (const m of mask.matchAll(
    /[;{]\s*([-a-zA-Z][\w-]*)([ \t]*)([^;{}]*)(?=;|}|$)/g,
  )) {
    const [, prop, space, value] = m
    const pos = m.index + m[0].length - value.length
    if (space && value && !value.startsWith(':') && !/^\s*$/.test(value)) {
      report(
        pos - space.length,
        pos - space.length,
        'Missing colon',
        'Separate ' + prop + ' from its value with a colon.',
        ':',
      )
    } else if (value.startsWith(':') && !prop.startsWith('--')) {
      if (!value.slice(1).trim())
        report(
          pos + 1,
          pos + 1,
          'Missing CSS value',
          'Provide a value for ' + prop + '.',
        )
      const next = value.match(/\s+[\w-]+\s*:/)
      if (next && value.slice(1, next.index).trim() && !value.includes('(')) {
        report(
          pos + next.index,
          pos + next.index,
          'Missing semicolon',
          'Separate the declarations with a semicolon.',
          ';',
        )
      }
    }
  }
}

function query(mask, report) {
  for (const [re, word] of [
    [/(?:^|;)\s*(SELEC|SELCT|SLECT|SELCET)\b/gi, 'SELECT'],
    [
      /\bSELECT\b[^;]*?\s(FORM|FRM)\s+(?!(?:FROM|AS|WHERE|ORDER|GROUP|LIMIT)\b)(?=[a-z_])/gi,
      'FROM',
    ],
    [/\bFROM\s+\w+\s+(WHRE|WHEER)\b/gi, 'WHERE'],
  ]) {
    for (const m of mask.matchAll(re)) {
      const pos = m.index + m[0].lastIndexOf(m[1])
      report(
        pos,
        pos + m[1].length,
        'Misspelled ' + word,
        'Use the SQL keyword ' + word + '.',
        word,
      )
    }
  }
  for (const m of mask.matchAll(/,(?=\s*FROM\b)/gi))
    report(
      m.index,
      m.index + 1,
      'Extra comma',
      'Remove the comma before FROM.',
      '',
    )
  for (const m of mask.matchAll(/\bSELECT\s+(?=FROM\b|;|$)/gi))
    report(
      m.index + 6,
      m.index + 6,
      'Missing select list',
      'Specify the columns to return.',
    )
  for (const m of mask.matchAll(
    /\b(?:FROM|WHERE|GROUP BY|ORDER BY|JOIN|SET)\s*(?=;|$)/gi,
  ))
    report(
      m.index,
      m.index + m[0].length,
      'Incomplete query',
      'Complete the ' + m[0].trim() + ' clause.',
    )
  for (const m of mask.matchAll(
    /\b(?:WHERE|AND|OR)\s+[\w.]+\s*(?:=|!=|<>)\s*NULL\b/gi,
  )) {
    const op = m[0].match(/(?:!=|<>|=)\s*NULL$/i)[0]
    const pos = m.index + m[0].length - op.length
    report(
      pos,
      pos + op.length,
      'NULL comparison',
      'Use IS NULL or IS NOT NULL to test for a missing value.',
      (mask[pos - 1] === ' ' ? '' : ' ') +
        (op[0] === '=' ? 'IS NULL' : 'IS NOT NULL'),
      'warning',
    )
  }
}

export function checkWeb({ doc, lang, tree, mask, unexpected, add, lineAt }) {
  const known = new Set()
  function report(from, to, title, message, insert, severity) {
    known.add(lineAt(from))
    add(from, to, title, 'Line {line}: ' + message, insert, severity)
  }
  const script = lang === 'js' || lang === 'ts'
  if (lang === 'html') markup(doc, tree, report)
  if (lang === 'css') stylesheet(mask, report)
  if (lang === 'sql') query(mask, report)
  if (script) {
    let brokenString = false
    tree.iterate({
      enter(node) {
        if (node.name !== 'String' || !node.node.lastChild?.type.isError) return
        const q = doc[node.from]
        if (q !== '"' && q !== "'") return
        const end =
          node.from +
          doc
            .slice(node.from, node.to)
            .trimEnd()
            .replace(/[);}\s]+$/, '').length
        report(end, end, 'Unclosed string', 'Add the missing closing quote.', q)
        brokenString = true
      },
    })
    if (brokenString) return
    if (lang === 'ts') {
      // Restrict live type advice to standalone primitive literals. The
      // in-worker compiler checks more complex expressions on Run.
      for (const m of mask.matchAll(
        /\b(?:const|let|var)\s+\w+\s*:\s*(number|boolean|string)\s*=\s*(~+|true|false|-?\d+(?:\.\d+)?)(?=\s*(?:;|$))/g,
      )) {
        const [, expected, value] = m
        const actual = value.startsWith('~')
          ? 'string'
          : /^(?:true|false)$/.test(value)
            ? 'boolean'
            : 'number'
        if (expected === actual) continue
        const to = m.index + m[0].length,
          from = to - value.length
        const raw = doc.slice(from, to)
        const inner = raw.slice(1, -1)
        const edit =
          expected === 'string'
            ? JSON.stringify(raw)
            : actual === 'string' &&
                (expected === 'number'
                  ? /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/
                  : /^(?:true|false)$/
                ).test(inner)
              ? inner
              : undefined
        report(
          from,
          to,
          'Type mismatch',
          'This ' +
            actual +
            ' literal does not match the declared ' +
            expected +
            ' type.' +
            (edit !== undefined
              ? ' If you meant a ' + expected + ', use ' + edit + '.'
              : ''),
          edit,
        )
      }
      for (const m of mask.matchAll(
        /\b(?:const|let|var)\s+\w+\s*:\s*(Number|Boolean|String)\b/g,
      )) {
        const from = m.index + m[0].length - m[1].length
        report(
          from,
          from + m[1].length,
          'Boxed primitive type',
          'Use the lowercase type for a primitive value.',
          m[1].toLowerCase(),
          'warning',
        )
      }
    }
    for (const m of mask.matchAll(
      /\bfor\s*\([^;]*;\s*(\w+)\s*(<=)\s*(\w+)\.length\s*;[^)]*\)\s*\{?\s*([^;{}\n]+)/g,
    )) {
      const [, idx, , arr, body] = m
      if (
        !/\bif\b|&&|\|\||\?/.test(body) &&
        new RegExp('\\b' + arr + '\\s*\\[\\s*' + idx + '\\s*\\]').test(body)
      ) {
        const pos = m.index + m[0].indexOf('<=')
        report(
          pos,
          pos + 2,
          'Off-by-one error',
          'Stop before the array length.',
          '<',
          'warning',
        )
      }
    }
    for (const m of mask.matchAll(/(?:\/|%)\s*0(?![\w.])/g)) {
      const p = m.index + m[0].length - 1
      report(
        p,
        p + 1,
        'Division by zero',
        'Check for zero before dividing. The result may be Infinity or NaN.',
        undefined,
        'warning',
      )
    }
  }
  if (lang !== 'html' && unexpected.length) {
    const stack = [],
      pairs = { '(': ')', '[': ']', '{': '}' }
    for (let i = 0; i < mask.length; i++) {
      const ch = mask[i]
      if (pairs[ch]) stack.push(pairs[ch])
      else if (')]}'.includes(ch)) {
        if (!stack.length)
          report(
            i,
            i + 1,
            'Extra ' + ch,
            'Remove the unmatched closing bracket.',
            '',
          )
        else if (stack.at(-1) === ch) stack.pop()
        else if (stack.at(-2) === ch) {
          const expected = stack.pop()
          report(
            i,
            i,
            'Missing ' + expected,
            'Close the nested expression with ' + expected + '.',
            expected,
          )
          stack.pop()
        } else {
          const expected = stack.pop()
          report(
            i,
            i + 1,
            'Mismatched bracket',
            'Replace ' + ch + ' with ' + expected + '.',
            expected,
          )
        }
      }
    }
    if (stack.length) {
      const expected = stack.reverse().join('')
      const pos =
        expected[0] === '}'
          ? doc.length
          : mask.trimEnd().replace(/;$/, '').length
      report(
        pos,
        pos,
        'Missing ' + expected,
        'Close the open block or expression with ' + expected + '.',
        expected,
      )
    }
  }
  for (const { from, to, context } of unexpected) {
    if (known.has(lineAt(from))) continue
    const left = mask.slice(Math.max(0, from - 128), from)
    if (
      script &&
      /ArgList|ArrayExpression|ObjectExpression|ParamList/.test(context) &&
      /[\w~\])]\s+$/.test(left) &&
      /^[\w~]/.test(mask.slice(from, from + 1))
    ) {
      const pos = from - left.length + left.trimEnd().length
      report(
        pos,
        pos,
        'Missing comma',
        'Separate the adjacent values with a comma.',
        ',',
      )
    } else if (script && /=\s*$/.test(left))
      report(
        from,
        to,
        'Missing value',
        'Add an expression after the assignment operator.',
      )
    else
      report(
        from,
        to,
        'Syntax error',
        lang === 'sql'
          ? 'Check the query here. Run it to see SQLite diagnostics.'
          : 'Check the punctuation and the preceding expression.',
      )
  }
}
