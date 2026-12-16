// Tokenize before parser recovery. A malformed stream can make the C++
// grammar consume a balanced quote as the start of a second string.
export function streamEdits(doc) {
  const tokens =
    /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|(?:u8|u|U|L)?R"([^()\s\\]{0,16})\([\s\S]*?\)\1"|(?:u8|u|U|L)?"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|[a-zA-Z_]\w*|\d[\w.]*|::|<<|>>|->|\S/g
  const edits = []
  const locals = new Set(
    Array.from(
      doc.matchAll(
        /\b(?:int|char|double|long|float|auto|bool|short|unsigned|size_t)\s+(w?(?:cin|cout|cerr|clog))\b/g,
      ),
      (m) => m[1],
    ),
  )
  let stream, last, before, operand, active
  for (const m of doc.matchAll(tokens)) {
    if (edits.length >= 100) break
    const t = m[0]
    if (t.startsWith('//') || t.startsWith('/*')) continue
    const literal = /^(?:(?:u8|u|U|L)?R?["']|\d)/.test(t)
    const name = /^[a-zA-Z_]\w*$/.test(t)
    if (stream && !operand && /^(?:<<|>>|<|>)$/.test(t)) {
      const op = stream.endsWith('cin') ? '>>' : '<<'
      if (t !== op)
        edits.push({
          from: m.index,
          to: m.index + t.length,
          insert: op,
          op,
          title: 'Use ' + op,
          severity: 'error',
        })
    }
    if (
      stream &&
      operand &&
      (doc.slice(last.index + last[0].length, m.index).includes('\n') ||
        /^(?:return|if|while|for|else|break|continue|throw|new|delete|sizeof|unsigned|long|int|double|float|char|auto|bool)$/.test(
          t,
        ))
    )
      stream = null
    if (
      stream &&
      (literal || name) &&
      !/^(?:and|or|xor|not_eq|bitand|bitor|instanceof)$/.test(t)
    ) {
      const from = last.index + last[0].length
      const space = doc.slice(from, m.index)
      // Adjacent string literals concatenate legally. Leave suffixes alone.
      if (
        !operand ||
        (/\s/.test(space) && !(last[0].endsWith('"') && t.includes('"')))
      ) {
        const op = stream === 'cin' || stream === 'wcin' ? '>>' : '<<'
        const gap = /^[ \t]*$/.test(space)
        edits.push({
          from,
          to: gap ? m.index : from,
          insert: ' ' + op + (gap ? ' ' : ''),
          op,
          title: 'Missing ' + op,
          severity: 'error',
        })
      }
    }
    if (
      /^(?:w?(?:cin|cout|cerr|clog))$/.test(t) &&
      (!locals.has(t) || last?.[0] === '::') &&
      !['.', '->', 'using'].includes(last?.[0]) &&
      (!last ||
        /^(?:;|[{}():]|else|<<|>>)$/.test(last[0]) ||
        (last[0] === '::' && before === 'std') ||
        doc.slice(last.index, m.index).includes('\n'))
    ) {
      stream = t
      operand = false
    } else if (t === '<<' || t === '>>') {
      operand = false
      stream = null
    } else if (
      last &&
      /^(?:<<|>>)$/.test(last[0]) &&
      active &&
      (name || literal)
    ) {
      stream = active
      operand = true
    } else if (stream && !operand && (name || literal)) {
      operand = true
    } else stream = null
    if (stream) active = stream
    if (/[;{}]/.test(t)) active = null
    before = last?.[0]
    last = m
  }
  return edits
}

// Only infer lengths for simple local declarations and literal lists. Drop
// mutable facts on reassignment and calls that may resize or alias a list.
export function checkBounds(mask, lang, add) {
  const py = lang === 'py',
    js = lang === 'js' || lang === 'ts'
  if (lang === 'c' || lang === 'cpp') {
    // Only suggest & for a single, plainly declared local scalar. Pointers
    // and array names are already addresses.
    for (const m of mask.matchAll(/\bscanf\s*\(\s*~+\s*,\s*(\w+)\s*\)/g)) {
      const pos = m.index + m[0].lastIndexOf(m[1])
      const prefix = mask
        .slice(Math.max(0, m.index - 350), m.index)
        .split(/[{}]/)
        .at(-1)
      if (
        new RegExp(
          '(?:^|;)\\s*(?:int|float|double|char|short|long)\\s+' +
            m[1] +
            '\\s*(?:=[^;]*)?;',
        ).test(prefix)
      )
        add(
          pos,
          pos,
          'Missing address operator',
          'On line {line}, pass the address of ' +
            m[1] +
            ' so scanf can store the value.',
          '&',
          'warning',
        )
    }
  }
  const scopes = [new Map()]
  const find = (name) => scopes.findLast((scope) => scope.has(name))
  const tokens =
    /[{}]|\b(?:int|double|float|char|short|long|bool|unsigned|size_t)\s+(\w+)\s*\[\s*(\d*)\s*\](?:\s*=\s*\{([^{}]*)\})?|\b(?:std::)?vector\s*<\s*\w+\s*>\s*(\w+)\s*(?:\(\s*(\d+)\s*\)|\{([^{}]*)\})|\b(\w+)(?:\s*\[\s*\]|\s*:\s*[\w<>]+\s*(?:\[\])?)?\s*=\s*(?:new\s+[\w.]+\s*)?(\[|\{)([^\n;[\]{}]*)(?:\]|\})|\b(\w+)\s*(?:\[\s*(-?\d+|\w+\s*\.\s*length)\s*\]|\.at\(\s*(-?\d+)\s*\))|\b(\w+)\s*(?:=(?!=)|\+=|\.\s*(\w+)\s*\(|\.length\s*=)|\b(\w+)\b/g
  const count = (body) => {
    if (body == null || /[(){}[\]]|\.\.\.|[*]|\bfor\b/.test(body)) return
    const items = body.trim().replace(/,$/, '')
    return items ? items.split(',').length : 0
  }
  for (const m of mask.matchAll(tokens)) {
    const [
      token,
      array,
      size,
      init,
      vector,
      n,
      list,
      variable,
      open,
      values,
      access,
      sub,
      at,
      changed,
      method,
      word,
    ] = m
    const scope = scopes.at(-1)
    if (token === '{') {
      scopes.push(new Map())
      continue
    }
    if (token === '}') {
      if (scopes.length > 1) scopes.pop()
      continue
    }
    if (array && !js && !py) {
      scope.set(array, size ? +size : count(init))
    } else if (vector && lang === 'cpp') {
      scope.set(vector, n ? +n : count(list))
    } else if (variable) {
      const javaArray =
        lang === 'java' &&
        open === '[' &&
        /\bnew\b/.test(token) &&
        /^\s*\d+\s*$/.test(values)
      if (javaArray) scope.set(variable, Number(values))
      else if (
        (open === '[' && (js || py)) ||
        (open === '{' && lang === 'java')
      )
        scope.set(variable, count(values))
      else scope.set(variable, undefined)
    } else if (access) {
      const len = find(access)?.get(access)
      if (len == null) continue
      const expr = (sub ?? at).replace(/\s/g, '')
      const isLength = expr === access + '.length' && (js || lang === 'java')
      const index = isLength ? len : Number(expr)
      if (
        !Number.isInteger(index) ||
        (index < len && index >= (py || (js && at != null) ? -len : 0))
      )
        continue
      const end = m.index + token.length
      if (js && /^\s*=(?!=)/.test(mask.slice(end, end + 12))) {
        find(access).delete(access)
        continue
      }
      const from = m.index + token.lastIndexOf(sub ?? at)
      const range = len
        ? 'Valid nonnegative indices are 0 through ' + (len - 1) + '.'
        : 'The collection is empty.'
      // A one-past-end literal often means the final item. Keep this out of
      // bulk syntax fixes, since choosing an element changes program meaning.
      const last =
        len > 0 && index === len
          ? isLength
            ? expr + ' - 1'
            : String(len - 1)
          : undefined
      add(
        from,
        from + (sub ?? at).length,
        'Array index out of bounds',
        'On line {line}, ' +
          access +
          ' has length ' +
          len +
          ' and index ' +
          expr +
          ' is outside it. ' +
          range +
          (js ? ' A missing element reads as undefined.' : '') +
          (last ? ' If you meant the last element, use ' + last + '.' : ''),
        last,
        'warning',
      )
    } else if (
      changed &&
      !['at', 'size', 'empty', 'get', 'indexOf', 'includes', 'slice'].includes(
        method,
      )
    ) {
      find(changed)?.delete(changed)
    } else if (word && (py || js || lang === 'cpp')) {
      find(word)?.delete(word)
    }
  }
}
