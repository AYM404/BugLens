import { parser as cpp } from '@lezer/cpp'
import { parser as java } from '@lezer/java'
import { parser as python } from '@lezer/python'

import { webParsers, checkWeb } from './web-checks.js'
import { checkBounds, streamEdits } from './source-checks.js'

export const languages = {
  cpp: 'C++',
  c: 'C',
  java: 'Java',
  py: 'Python',
  js: 'JavaScript',
  ts: 'TypeScript',
  html: 'HTML',
  css: 'CSS',
  sql: 'SQL',
}
export const sourceExtensions = Object.keys(languages)
  .map((k) => '.' + k)
  .join(',')
export function sourceLanguage(name) {
  const ext = name?.toLowerCase().split('.').at(-1)
  return name?.includes('.') && Object.hasOwn(languages, ext) ? ext : null
}
export function pasteLanguage(text) {
  if (!text || text.length > maxLength) return null
  const s = text.trim()
  if (/^<\w+>\s*\([^)]*\)\s*=>/.test(s)) return 'ts'
  if (/^<(?:!doctype\s+html|[a-z][\w-]*(?:\s[^>]*)?\/?>)/i.test(s))
    return 'html'
  if (
    /^(?:[.#][\w-]+|[a-z][\w-]*)[^{}=;()]*\{\s*[\w-]+\s*:/i.test(s) &&
    !/^(?:class|function|interface)\s/.test(s)
  )
    return 'css'
  const code = s.replace(
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\x60[^\x60]*\x60/g,
    ' ',
  )
  if (
    /^\s*(?:select\s+\S|insert\s+into|create\s+(?:table|view)|update\s+\w+\s+set|delete\s+from|with\s+\w+\s+as\s*\()/im.test(
      code,
    )
  )
    return 'sql'
  const cpp =
    /^\s*(?:#\s*include\s*<(?:iostream|vector|bits\/stdc\+\+\.h|cstdio|string|algorithm|map|set|array|queue)\s*>|using namespace std\b)|\bstd::|\b(?:cout\s*<<|cin\s*>>)/m.test(
      code,
    )
  const c =
    !cpp &&
    ((/\b(?:scanf|printf)\s*\(/.test(code) && /\bint\s+main\s*\(/.test(code)) ||
      /^\s*#\s*include\s*<(?:stdio|stdlib|string|math)\.h>/m.test(code))
  const java =
    /^\s*(?:package\s+\w+|import\s+java\.|public\s+(?:(?:final|abstract)\s+)?(?:class|interface|enum|record)\s+)|\b(?:System\.(?:out|in|err)\b|static\s+void\s+main\s*\()/m.test(
      code,
    )
  const ts =
    /^\s*(?:interface\s+\w+\s*\{\s*\w+\??\s*:|type\s+\w+\s*=|(?:const|let|var)\s+\w+\s*:)|(?:[(,]\s*\w+\??|\))\s*:\s*(?:number|string|boolean|unknown|void|any)\b/m.test(
      code,
    )
  const js =
    !ts &&
    /^\s*(?:console\.|(?:let|const|var)\s+\w+\s*=|(?:async\s+)?function\s+\w+\s*\()|=>\s*\{/m.test(
      code,
    )
  const py =
    /^[ \t]*[\w, \t]+=[ \t]*(?:map\([^;\n]*|[\w.]*\()?\s*input\s*\(/m.test(
      code,
    ) ||
    /^\s*(?:(?:async )?def\s+\w+|print\s*\(|from\s+\w+\s+import\b|import\s+\w+\s*$|(?:for|if|while)\s+.+:\s*$|(?:\w+\s*=\s*)?(?:(?:int|float|str)\s*\(\s*)?input\s*\()|sys\.(stdin|stdout)\./m.test(
      code,
    )
  const matches = Object.entries({ cpp, c, java, ts, js, py }).filter(
    ([, match]) => match,
  )
  return matches.length === 1 ? matches[0][0] : null
}

export function javaNames(text) {
  const root = java.parse(text).topNode
  const name = (node) => node && text.slice(node.from, node.to)
  const types = [
    'ClassDeclaration',
    'InterfaceDeclaration',
    'RecordDeclaration',
    'EnumDeclaration',
    'AnnotationTypeDeclaration',
  ].flatMap((type) => root.getChildren(type))
  const published = types.filter((n) =>
    n.getChild('Modifiers')?.getChild('public'),
  )
  const launch = types.filter((n) =>
    (
      n.getChild('ClassBody') ||
      n.getChild('InterfaceBody') ||
      n.getChild('RecordBody') ||
      n.getChild('EnumBody')
    )
      ?.getChildren('MethodDeclaration')
      .some((method) => {
        const mods = method.getChild('Modifiers')
        const args = name(method.getChild('FormalParameters'))
        return (
          mods?.getChild('static') &&
          mods.getChild('public') &&
          method.getChild('void') &&
          name(method.getChild('Definition')) === 'main' &&
          /^\(\s*(?:final\s+)?(?:java\.lang\.)?String\s*(?:(?:\[\s*\]|\.\.\.)\s*[\w$]+|[\w$]+\s*\[\s*\])\s*\)$/.test(
            args,
          )
        )
      }),
  )
  const main = name(launch[0]?.getChild('Definition'))
  const file = name(
    (published[0] || launch[0] || types[0])?.getChild('Definition'),
  )
  const pkg = name(root.getChild('PackageDeclaration'))?.match(
    /package\s+([\w.]+)/,
  )?.[1]
  const error =
    published.length > 1
      ? 'Use only one public class in a Java file.'
      : launch.length > 1
        ? 'Multiple main methods. Keep one entry class for this run.'
        : !main
          ? 'Add a public static void main(String[] args) method to run this file.'
          : null
  return {
    sourceFile: file && published.length < 2 ? file + '.java' : null,
    mainClass: pkg ? pkg + '.' + main : main,
    error,
  }
}

export function compilerAdvice(text, lang, stderr = '') {
  let insert = ''
  if (
    lang === 'cpp' &&
    /(undeclared identifier|no member named|unknown type name)/i.test(stderr)
  ) {
    const items = ['cin', 'cout', 'cerr', 'clog', 'endl'].filter((x) =>
      new RegExp('\\b' + x + '\\b').test(stderr),
    )
    if (items.length) {
      if (!/#\s*include\s*<(?:iostream|bits\/stdc\+\+\.h)>/.test(text))
        insert += '#include <iostream>\n'
      if (!/using\s+namespace\s+std\b/.test(text))
        for (const item of items) {
          if (
            new RegExp('(?<![:\\w])' + item + '\\b').test(text) &&
            !text.includes('using std::' + item)
          )
            insert += 'using std::' + item + ';\n'
        }
    }
  } else if (
    lang === 'c' &&
    /(?:printf|scanf|puts|getchar)/.test(stderr) &&
    /undeclared|implicit declaration/i.test(stderr) &&
    !/#\s*include\s*<stdio\.h>/.test(text)
  ) {
    insert = '#include <stdio.h>\n'
  } else if (
    lang === 'java' &&
    /Scanner/.test(stderr) &&
    /resolve|symbol|not found/i.test(stderr) &&
    !/\bpackage\b|import\s+java\.util\.(?:Scanner|\*)/.test(text)
  ) {
    insert = 'import java.util.Scanner;\n'
  }
  return insert
    ? {
        from: 0,
        to: 0,
        insert,
        title: 'Missing declaration',
        severity: 'warning',
      }
    : null
}

export const batchable = (x) =>
  x.severity === 'error' &&
  x.insert !== undefined &&
  ![
    'Type mismatch',
    'Duplicate attribute',
    'Unexpected closing tag',
    'Missing indentation',
    'Missing comparison',
  ].includes(x.title)
export function batchFix(text, lang) {
  for (let i = 0; i < 4; i++) {
    const next = patchText(text, analyze(text, lang).filter(batchable))
    if (next === text || next.length > maxLength) break
    text = next
  }
  return text
}

export function detectLanguage(name = '', source = '') {
  const s = name.toLowerCase().trim()
  if (Object.hasOwn(languages, s)) return s
  if (sourceLanguage(s)) return sourceLanguage(s)
  if (/typescript/.test(s)) return 'ts'
  if (/javascript|node\.?js/.test(s)) return 'js'
  if (/python|pypy/.test(s)) return 'py'
  if (s.includes('java')) return 'java'
  if (/^gnu c\d+$/.test(s)) return 'c'
  if (s.includes('c++')) return 'cpp'
  if (
    s.includes('sql') ||
    /^\s*(?:select|insert into|create table|update \w+ set)\b/i.test(source)
  )
    return 'sql'
  if (/^\s*<(?:!doctype|[a-z][\w-]*[\s>])/i.test(source)) return 'html'
  if (/^\s*[.#]?[\w-]+\s*{\s*[\w-]+\s*:/.test(source)) return 'css'
  if (/^\s*(?:interface\s+\w+|(?:const|let|var)\s+\w+\s*:)/m.test(source))
    return 'ts'
  if (
    /^\s*(?:console\.|(?:let|const|var)\s+\w+\s*=|function\s+\w+\()/m.test(
      source,
    )
  )
    return 'js'
  if (/^\s*(?:def |print\(|from \w+ import )/m.test(source)) return 'py'
  if (/System\.out\./.test(source)) return 'java'
  if (/#include\s*<stdio.h>/.test(source)) return 'c'
  return 'cpp'
}
const parsers = { cpp, c: cpp, py: python, java }
const pairs = { '(': ')', '[': ']', '{': '}' }
export const maxLength = 120000
function unclosedQuote(row, py) {
  let q
  for (let i = 0; i < row.length; i++) {
    if (q) {
      if (row[i] === '\\') i++
      else if (row[i] === q) q = undefined
    } else if (py ? row[i] === '#' : row.startsWith('//', i)) break
    else if (row[i] === '"' || row[i] === "'") q = row[i]
  }
  return q
}
export function analyze(doc, lang = 'cpp', streams = true) {
  if (!doc.trim()) return []
  if (doc.length > maxLength)
    return [
      {
        line: 1,
        column: 1,
        from: 0,
        to: 0,
        severity: 'warning',
        title: 'File too large',
        message:
          'Live checks support up to 120,000 characters. Review a smaller section.',
      },
    ]
  const py = lang === 'py'
  const rows = doc.split('\n'),
    starts = []
  let at = 0
  for (const row of rows) {
    starts.push(at)
    at += row.length + 1
  }
  function lineAt(pos) {
    let l = 0,
      h = starts.length
    while (l + 1 < h) {
      let m = (l + h) >> 1
      if (starts[m] > pos) h = m
      else l = m
    }
    return l
  }
  // Stream errors can corrupt the parser's string and bracket recovery.
  // Reparse once with operators in place and map the remaining offsets back.
  if (lang === 'cpp' && streams) {
    const edits = streamEdits(doc)
    if (edits.length) {
      for (const e of edits) {
        const i = lineAt(e.from)
        e.line = i + 1
        e.column = e.from - starts[i] + 1
        e.message =
          'On line ' +
          e.line +
          ', use ' +
          e.op +
          ' between the stream and the next value.'
      }
      const original = (pos) => {
        for (const e of edits) {
          if (pos <= e.from) break
          pos = Math.max(e.from, pos - e.insert.length + e.to - e.from)
        }
        return pos
      }
      const rest = analyze(patchText(doc, edits), lang, false).map((x) => {
        const from = original(x.from)
        return {
          ...x,
          from,
          to: original(x.to),
          column: from - starts[x.line - 1] + 1,
        }
      })
      return [...edits, ...rest].sort((a, b) => a.from - b.from).slice(0, 100)
    }
  }
  const tree = (webParsers[lang] || parsers[lang] || cpp).parse(doc)
  const unexpected = [],
    issues = [],
    syntaxLines = new Set(),
    skip = new Map()
  const chars = doc.split('')
  tree.iterate({
    enter(n) {
      if (n.name === 'UserDefinedLiteral' && lineAt(n.from) !== lineAt(n.to))
        syntaxLines.add(lineAt(n.from))
      if (n.type.isError) {
        let parent = n.node.parent,
          context = []
        for (let j = 0; parent && j < 6; j++, parent = parent.parent)
          context.push(parent.name)
        unexpected.push({ from: n.from, to: n.to, context: context.join(' ') })
        return
      }
      if (
        /Comment|^(?:String|RegExp|TemplateString|AttributeValue|QuotedIdentifier|StringLiteral|CharacterLiteral|CharLiteral|RawString|SystemLibString)$/.test(
          n.name,
        )
      ) {
        const comment = n.name.includes('Comment')
        skip.set(n.from, n.to)

        for (let i = n.from; i < n.to; i++)
          if (chars[i] !== '\n') chars[i] = comment ? ' ' : '~'
      }
    },
  })
  const mask = chars.join(''),
    lines = mask.split('\n')
  function add(from, to, title, description, insert, severity = 'error') {
    if (issues.length >= 100) return
    const i = lineAt(from)
    if (issues.some((x) => x.from === from && x.title === title)) return
    issues.push({
      title,
      message: description.replaceAll('{line}', String(i + 1)),
      from,
      to,
      line: i + 1,
      column: from - starts[i] + 1,
      insert,
      severity,
    })
  }
  if (lang === 'py') {
    for (const m of mask.matchAll(/(?<![\w.])input\(\s*\)(?=\s*[+-]\s*\d+\b)/g))
      add(
        m.index,
        m.index + m[0].length,
        'Numeric input',
        'input() returns text. Convert it to an integer if the input is a whole number.',
        'int(' + m[0] + ')',
        'warning',
      )
  }
  if (lang === 'java') {
    for (const m of mask.matchAll(/\bsystem(?=\.(?:out|err|in)\b)/g))
      add(
        m.index,
        m.index + 6,
        'Java capitalization',
        'Use System for the standard Java streams.',
        'System',
        'warning',
      )
    for (const m of mask.matchAll(
      /\bstatic\s+void\s+Main(?=\s*\(\s*(?:final\s+)?String\b)/g,
    )) {
      const pos = m.index + m[0].length - 4
      add(
        pos,
        pos + 4,
        'Java entry point',
        'The launcher looks for a method named main, with a lowercase m.',
        'main',
        'warning',
      )
    }
  }
  const spelling = {
    java: [
      /\bSystem\.(?:out|err)\.print(?:In|Ln|lnn)(?=\s*\()/g,
      'System.out.println',
    ],
    js: [/\bconsole\.(?:Log|logg)(?=\s*\()/g, 'console.log'],
    ts: [/\bconsole\.(?:Log|logg)(?=\s*\()/g, 'console.log'],
    py: [/(?<![\w.])(?:pritn|prnit)(?=\s*\()/g, 'print'],
    c: [/\b(?:prinf|printff)(?=\s*\()/g, 'printf'],
    cpp: [/\b(?:prinf|printff)(?=\s*\()/g, 'printf'],
  }[lang]
  if (spelling)
    for (const m of mask.matchAll(spelling[0])) {
      const fix = m[0].includes('.err.') ? 'System.err.println' : spelling[1]
      add(
        m.index,
        m.index + m[0].length,
        'Check output function',
        'Did you mean ' + fix + ' on line {line}?',
        fix,
        'warning',
      )
    }
  if (webParsers[lang]) {
    checkWeb({ doc, lang, tree, mask, unexpected, add, lineAt })
    if (lang === 'js' || lang === 'ts') checkBounds(mask, lang, add)
    return issues.sort((a, b) => a.from - b.from)
  }
  checkBounds(mask, lang, add)
  const stack = []
  for (let pos = 0; pos < mask.length; pos++) {
    if (skip.has(pos) && skip.get(pos) > pos) {
      pos = skip.get(pos) - 1
      continue
    }
    const c = mask[pos]
    if (pairs[c]) stack.push({ c, pos })
    if (')]}'.includes(c)) {
      let last = stack.at(-1)
      if (last && pairs[last.c] === c) {
        stack.pop()
        continue
      }
      if (last && stack.length > 1 && pairs[stack.at(-2).c] === c) {
        const expected = pairs[last.c],
          idx = mask.slice(0, pos).trimEnd().length
        const p = mask[idx - 1] === ';' ? idx - 1 : idx
        add(
          p,
          p,
          'Missing ' + expected,
          'You opened “' +
            last.c +
            '” on line ' +
            (lineAt(last.pos) + 1) +
            '. Close it with “' +
            expected +
            '” on line {line}.',
          expected,
        )
        stack.pop()
        stack.pop()
      } else if (last) {
        add(
          pos,
          pos + 1,
          'Mismatched bracket',
          'Use “' +
            pairs[last.c] +
            '” on line {line} to close “' +
            last.c +
            '”.',
          pairs[last.c],
        )
        stack.pop()
      } else
        add(
          pos,
          pos + 1,
          'Extra ' + c,
          'The “' +
            c +
            '” on line {line} has no matching opening bracket. Remove it.',
          '',
        )
    }
  }
  const stringErrors = unexpected.filter((x) =>
    /String|CharLiteral/.test(x.context),
  )
  for (const { from } of stringErrors) {
    const i = lineAt(from),
      row = rows[i],
      q = unclosedQuote(row, py)
    if (!q) continue
    let end = starts[i] + row.trimEnd().replace(/[);}\s]+$/, '').length
    add(
      end,
      end,
      'Unclosed string',
      'You missed a closing quote on line {line}. Close the text with ' +
        q +
        '.',
      q,
    )
  }
  if (!stringErrors.length && stack.length) {
    const last = stack.at(-1),
      expected = pairs[last.c]
    const i = lineAt(last.pos),
      trim = lines[i].trimEnd()
    let p =
      last.c === '{' ? doc.length : starts[i] + trim.replace(/[;:]$/, '').length
    const insertion =
      last.c === '{' ? (doc.endsWith('\n') ? '' : '\n') + '}' : expected
    add(
      p,
      p,
      'Missing ' + expected,
      'The “' +
        last.c +
        '” on line ' +
        (i + 1) +
        ' is still open. Add “' +
        expected +
        '” on line {line}.',
      insertion,
    )
  }
  for (const x of unexpected) {
    const i = lineAt(x.from)
    syntaxLines.add(i)
    syntaxLines.add(i - 1)
  }
  // Restrict bounds checks to a direct, unconditional first statement.
  if (py) {
    const loops =
      /^([ \t]*)for\s+(\w+)\s+in\s+range\(\s*(?:0\s*,\s*)?len\(\s*(\w+)\s*\)\s*(\+\s*1)?\s*\)\s*:[ \t]*(?:\n\1[ \t]+)?([^\n;]+)/gm
    for (const m of mask.matchAll(loops)) {
      const [, , index, seq, extra, body] = m
      if (/\b(?:if|and|or|for|while|lambda)\b/.test(body)) continue
      const access = new RegExp(
        '\\b' +
          seq +
          '\\s*\\[\\s*' +
          index +
          '\\s*' +
          (extra ? '' : '\\+\\s*1') +
          '\\s*\\]',
      )
      if (access.test(body))
        add(
          extra
            ? m.index + m[0].slice(0, m[0].indexOf(extra)).trimEnd().length
            : m.index + m[0].lastIndexOf(')', m[0].indexOf(':')),
          m.index + m[0].lastIndexOf(')', m[0].indexOf(':')),
          'Index out of range',
          'Line {line} reaches the sequence length. Stop one step earlier or check the index.',
          extra ? '' : ' - 1',
          'warning',
        )
    }
  } else if (lang === 'cpp' || lang === 'c') {
    // A single pass over masked statements. Forget inferred sizes on mutation.
    const scopes = [new Map()]
    const lookup = (name) =>
      scopes.findLast((scope) => scope.has(name))?.get(name)
    const tokens =
      /[{}]|\bfor\s*\(\s*(?:int|size_t|auto)?\s*(\w+)\s*=\s*0\s*;\s*\1\s*<=\s*(\w+(?:\.size\(\))?)\s*;\s*(?:\+\+\1|\1\+\+)\s*\)|\b(?:std::)?vector\s*<\s*\w+\s*>\s*[&]?\s*(\w+)\s*(?:\(\s*(\w+)\s*\))?|\b(long\s+long|int|double|float|short|char|long|auto)\s+(\w+)(?:\s*\[\s*(\w+)\s*\])?|\b(\w+)\s*(\+=|-=|=(?!=)|\+\+|--|\.resize|\.push_back|\.pop_back|\.clear|\.assign)|\b(\w+)\b/g
    for (const m of mask.matchAll(tokens)) {
      if (issues.length >= 100) break
      const [
        token,
        index,
        bound,
        vector,
        size,
        type,
        name,
        length,
        target,
        op,
        word,
      ] = m
      const pos = m.index,
        end = pos + token.length
      const scope = scopes.at(-1)
      if (token === '{') {
        scopes.push(new Map())
        continue
      }
      if (token === '}') {
        if (scopes.length > 1) scopes.pop()
        else scope.clear()
        continue
      }
      if (index) {
        const first =
          mask.slice(end, end + 240).match(/^\s*\{?\s*([^;{}]+)/)?.[1] || ''
        if (
          /\b(?:if|while|for|break|return|continue)\b|[?]|&&|\|\|/.test(first)
        )
          continue
        const array = first.match(
          new RegExp('\\b(\\w+)\\s*\\[\\s*' + index + '\\s*\\]'),
        )?.[1]
        const item = lookup(array)
        if (
          item &&
          ((item.vector && bound === array + '.size()') ||
            (item.size === bound &&
              !/^\d+$/.test(bound) &&
              !lookup(bound)?.changed))
        ) {
          const p = pos + token.indexOf('<=')
          add(
            p,
            p + 2,
            'Off-by-one error',
            'Line {line} includes the length of ' +
              array +
              ' as an index. Use < to stop before the end.',
            '<',
            'warning',
          )
        }
      } else if (vector) scope.set(vector, { vector: true, size })
      else if (name) {
        const prefix = mask.slice(Math.max(0, pos - 50), pos)
        const bare =
          scopes.length > 1 &&
          /(?:^|[;{}])\s*$/.test(prefix) &&
          /^\s*;/.test(mask.slice(end, end + 30))
        scope.set(name, { type: type.replace(/\s+/g, ' '), size: length, bare })
      } else {
        const info = lookup(target || word)
        if (!info) continue
        if (op === '+=' || op === '-=') {
          if (info.bare)
            add(
              pos,
              end,
              'Uninitialized accumulator',
              'Line {line} reads ' +
                target +
                ' before its first assignment. Initialize it before accumulating.',
              undefined,
              'warning',
            )
          const product = mask
            .slice(end, end + 180)
            .match(/^\s*(\w+)\s*\*\s*(\w+)\s*;/)
          if (
            info.type === 'long long' &&
            product &&
            product.slice(1).every((x) => lookup(x)?.type === 'int')
          )
            add(
              end,
              end,
              'Possible integer overflow',
              'On line {line}, the int product is evaluated before addition. Widen an operand first.',
              ' 1LL *',
              'warning',
            )
        }
        info.bare = false
        if (op) {
          info.size = null
          info.changed = true
        }
      }
    }
  }
  const arrays = new Map()
  for (let i = 0; i < lines.length; i++) {
    const code = lines[i].trimEnd(),
      base = starts[i],
      end = base + code.length
    if (
      !code.trim() ||
      issues.length >= 100 ||
      issues.some((x) => x.line === i + 1 && x.title === 'Unclosed string')
    )
      continue
    const first = code.search(/\S/)
    const next = lines[i + 1]?.trim() || ''
    if (lang === 'cpp' && syntaxLines.has(i)) {
      for (const m of code.matchAll(
        /\b(?:cout|cerr|clog|cin)\s*(?:<<|>>)[^;{}]*?(?=\s*(?:}|\breturn\b))/g,
      )) {
        const p = base + m.index + m[0].trimEnd().length
        if (!/[<>]$/.test(m[0].trimEnd()))
          add(
            p,
            p,
            'Missing semicolon',
            'End the stream statement on line {line} with ;.',
            ';',
          )
      }
    }
    if (!py && syntaxLines.has(i)) {
      for (const part of code.matchAll(
        /(?:\b(?:return\s+[^;{}]+|(?:int|double|long|float|char|auto|String)\s+\w+\s*=\s*[^;{}]+)|[.\w:]+\([^;{}]*?\))(?=\s*(?:\}|\breturn\b))/g,
      )) {
        const p = base + part.index + part[0].trimEnd().length
        if (
          !/^\s*(?:if|while|for|switch)\b/.test(part[0]) &&
          part[0].trim().split('(').length === part[0].trim().split(')').length
        ) {
          add(
            p,
            p,
            'Missing semicolon',
            'You missed a semicolon on line {line}. Add ; after the statement.',
            ';',
          )
        }
      }
    }
    if (py) {
      if (
        /^\s*(?:async\s+)?(?:if|elif|else|for|while|def|class|try|except|finally|with|match|case)\b/.test(
          code,
        ) &&
        !code.includes(':') &&
        !/[\\([,]+$/.test(code) &&
        syntaxLines.has(i)
      ) {
        add(
          end,
          end,
          'Missing colon',
          'You missed a colon at the end of line {line}. Python needs it before the indented block.',
          ':',
        )
      }
      if (
        /:\s*$/.test(code) &&
        next &&
        lines[i + 1].search(/\S/) <= first &&
        unexpected.some(
          (x) => lineAt(x.from) === i + 1 && x.context.includes('Body'),
        )
      ) {
        const p = starts[i + 1]
        add(
          p,
          p,
          'Missing indentation',
          'Indent line {line} so Python knows it belongs to the block above.',
          code.slice(0, first) + '    ',
        )
      }
      const f = code.match(/^\s*(?:if|elif|while)\s+[\w.]+\s*(=(?!=))/)
      if (f) {
        const p = base + f[0].length - 1
        add(
          p,
          p + 1,
          'Missing comparison',
          'Use == on line {line} to compare the values. A single = assigns a value.',
          '==',
        )
      }
    } else {
      if (
        !/^\s*#/.test(code) &&
        !/[;{}:,=+*\-\\/|&<>]$/.test(code) &&
        !/^\s*(?:if|while|for|switch|catch|else|try|do)\b/.test(code) &&
        !/^(?:[.{,;:+*<>&|]|throws\b)/.test(next) &&
        syntaxLines.has(i)
      ) {
        const statement =
          /(?:^|[;{}])\s*(?:return\b|(?:const |static |final |unsigned )*(?:int|char|long|float|double|bool|boolean|auto|String|short)\b[^()]*?(?:=|\w$)|(?:std::)?(?:cin|cout|cerr)\s*[<>]|(?:[\w.:]+)\s*(?:\(|=|\+\+|--))/.test(
            code,
          )
        if (
          statement &&
          !/\b(?:int|void|float|double|long|String|char|bool)\s+\w+\([^;{}]*\)$/.test(
            code,
          )
        ) {
          add(
            end,
            end,
            'Missing semicolon',
            'You missed a semicolon at the end of line {line}. Add ; to finish the statement.',
            ';',
          )
        }
      }
      const assign = code.match(/\b(?:if|while)\s*\(\s*\w+\s*=(?!=)/)
      if (assign) {
        const p = base + assign.index + assign[0].length - 1
        add(
          p,
          p + 1,
          'Possible assignment in condition',
          'Line {line} changes the value. If you meant to compare it, use == instead.',
          '==',
          'warning',
        )
      }
      const wide = code.match(
        /\b(?:long long|long|int64_t)\s+\w+\s*=\s*(\w+)\s*\*\s*(\w+)\s*;/,
      )
      if (wide && !/^(?:1LL|1L)$/i.test(wide[1])) {
        const p = base + wide.index + wide[0].indexOf('=') + 1
        add(
          p,
          p,
          'Possible integer overflow',
          'On line {line}, two integers may overflow before the result reaches the wider variable. Widen the first operand before multiplying.',
          lang === 'java' ? ' 1L *' : ' 1LL *',
          'warning',
        )
      }
      const decl =
        code.match(/\b(?:int|char|float|double|long)\s+(\w+)\[(\d+)\]/) ||
        code.match(/(\w+)\s*=\s*new\s+\w+\[(\d+)\]/)
      if (decl) arrays.set(decl[1], Number(decl[2]))
      const cond = code.match(
        /\bfor\s*\([^;]*;\s*(\w+)\s*<=\s*(\d+|\w+\.length)\s*;/,
      )
      if (cond) {
        const tail = lines.slice(i, i + 5).join(' ')
        for (const [arr, len] of arrays) {
          if (
            (Number(cond[2]) === len || cond[2] === arr + '.length') &&
            tail.includes(arr + '[' + cond[1] + ']')
          ) {
            const p = base + cond.index + cond[0].indexOf('<=')
            add(
              p,
              p + 2,
              'Off-by-one error',
              'Line {line} lets the index reach ' +
                len +
                ', but the last index of ' +
                arr +
                ' is ' +
                (len - 1) +
                '. Use < instead of <=.',
              '<',
              'warning',
            )
            break
          }
        }
      }
    }
    for (const match of code.matchAll(
      /(?:\b(?:printf|scanf|fprintf|fscanf|print|println|input)\s*\()\s*~+\s+(?=[a-zA-Z_0-9&~])/g,
    )) {
      const p = base + match.index + match[0].trimEnd().length
      if (lang === 'java') continue
      const following = code.slice(p - base).trimStart()
      if (
        !following.startsWith('~') &&
        !/^and\b|^or\b|^if\b/.test(following) &&
        (!py || syntaxLines.has(i))
      )
        add(
          p,
          p,
          'Missing comma',
          'You missed a comma on line {line}. Separate the text from the next argument.',
          ',',
        )
    }
    for (const m of code.matchAll(/(?:\/\/?|%)\s*0(?![\w.])/g)) {
      if (lang !== 'py' && m[0].startsWith('//')) continue
      const p = base + m.index + m[0].length - 1
      add(
        p,
        p + 1,
        'Division by zero',
        'Line {line} uses zero as the divisor. Check the denominator and handle zero before dividing.',
        undefined,
        'warning',
      )
    }
    const empty = code.match(/(?<![=!<>])=\s*(?=;|$)/)
    if (empty && syntaxLines.has(i)) {
      const p = base + empty.index + empty[0].length
      add(
        p,
        p,
        'Missing value',
        'You started an assignment on line {line}. Add a value or expression after =.',
      )
    }
  }
  for (const { from, context } of unexpected) {
    const left = mask.slice(Math.max(0, from - 140), from),
      right = mask.slice(from, from + 50)
    if (
      /ArgList|ArgumentList|ArrayExpression|InitializerList|ArrayInitializer|ParameterList|ParamList|FormalParameters|TupleExpression|ListExpression/.test(
        context,
      ) &&
      /[\w~\])][ \t]+$/.test(left) &&
      /^[\w~]/.test(right)
    ) {
      if (
        lang === 'java' &&
        /\bSystem\.(?:out|err)\.print(?:ln)?\([^()]*$/.test(left)
      ) {
        if (/~\s+$/.test(left) || right.startsWith('~')) {
          const start = from - (left.length - left.trimEnd().length)
          add(
            start,
            from,
            'Missing +',
            'Join the text and value on line {line} with +.',
            ' + ',
          )
        }
        continue
      }
      const p = from - (left.length - left.trimEnd().length)
      add(
        p,
        p,
        'Missing comma',
        'You missed a comma on line {line}. Insert it between these two values.',
        ',',
      )
    }
  }
  const known = issues.filter((x) => x.severity === 'error')
  for (const { from, to, context } of unexpected) {
    if (issues.length >= 100) break
    const i = lineAt(from)
    if (
      known.some(
        (x) =>
          x.line === i + 1 ||
          (x.line === i &&
            (from <= starts[i] + lines[i].search(/\S/) + 1 ||
              (x.title === 'Missing semicolon' &&
                /^\s*return\b/.test(lines[i])))),
      ) ||
      issues.some((x) => x.line === i + 1 && x.title === 'Syntax error')
    )
      continue
    if (stringErrors.length || (stack.length && from === doc.length)) continue
    const token = doc.slice(from, to).trim().slice(0, 24)
    const label = token ? '“' + token + '”' : 'column ' + (from - starts[i] + 1)
    const description = /ArgList|ArgumentList|Parameter/.test(context)
      ? 'Check the arguments, commas and closing parenthesis.'
      : py
        ? 'Check the indentation, punctuation and the statement above.'
        : 'Check for a missing operator, semicolon or closing bracket nearby.'
    add(
      from,
      to,
      'Syntax error',
      'The parser stopped at ' + label + ' on line {line}. ' + description,
    )
  }
  return issues.sort((a, b) => a.from - b.from)
}
export function patchText(doc, issues) {
  let boundary = doc.length + 1
  for (const x of [...issues].sort((a, b) => b.from - a.from)) {
    if (x.insert === undefined || x.to > boundary || x.from === boundary)
      continue
    doc = doc.slice(0, x.from) + x.insert + doc.slice(x.to)
    boundary = x.from
  }
  return doc
}
export function explainAttempt(row) {
  const messages = [
    'Check the first and last values the loop visits. It may skip a valid element or go past the end.',
    'The implementation may be using the wrong index or carrying a value over from a previous test.',
    'A condition your solution relies on may fail for a different input. Try changing the input order.',
    'The result may be too large for the integer type. Use a wider type before computing the result.',
    row.verdict === 'MLE'
      ? 'The program used more memory than allowed. Check how large the stored arrays become.'
      : 'The program took too long. Check whether nested loops repeat work for every pair of values.',
    'The verdict alone cannot identify the cause. Add the accepted code or a note about the failing test.',
  ]
  if (row.source && row.fixed) {
    const before = row.source.split('\n'),
      after = row.fixed.split('\n')
    const diff = before.findIndex((s, i) => s.trim() !== after[i]?.trim())
    if (diff >= 0) {
      const line = diff + 1
      if (row.type === 3 && row.reason?.includes('wider arithmetic'))
        return (
          'On line ' +
          line +
          ', the original calculation can overflow. ' +
          (/\b1LL?\s*\*/i.test(after[diff])
            ? 'The accepted version widens the operands before multiplying.'
            : 'The accepted version uses a wider integer to store the result.')
        )
      if (row.type === 0 && row.reason?.includes('comparison bounds'))
        return (
          'Check the loop bound on line ' +
          line +
          '. ' +
          (/<\s*\w+\s*-\s*1/.test(before[diff])
            ? 'The loop stopped one element early, so it missed the last value.'
            : 'The accepted version changes which endpoint is included.')
        )
    }
  }
  if (row.source) {
    const issue = analyze(
      row.source,
      detectLanguage(row.language, row.source),
    )[0]
    if (issue) return issue.message
  }
  return row.notes || messages[row.type] || row.reason
}
