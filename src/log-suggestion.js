// Category IDs follow the existing order in data.js. Keep diagnostics separate
// from manual overrides so the history can explain where a suggestion came from.
const boundary = 0,
  implementation = 1,
  overflow = 3,
  complexity = 4,
  unknown = 5

function categoryFor(message) {
  if (
    /IndexOutOfBounds|IndexError|out of (?:bounds|range)|off-by-one|invalid array length|negativearraysize/i.test(
      message,
    )
  )
    return boundary
  if (
    /integer (?:division )?overflow|signed overflow|32-bit overflow/i.test(
      message,
    )
  )
    return overflow
  if (
    /maximum call stack|StackOverflowError|RecursionError|out of memory|MemoryError/i.test(
      message,
    )
  )
    return complexity
  if (
    /division by zero|divide by zero|ZeroDivisionError|ArithmeticException|NullPointer|cannot read properties|(?:Type|Reference|Name|Value|Attribute|Key|Syntax)Error|segmentation fault/i.test(
      message,
    )
  )
    return implementation
  return unknown
}

function runFailure(result) {
  const message = result?.stderr?.trim() || ''
  switch (result?.status) {
    case 'Compilation error':
      return ['CE', implementation]
    case 'SQL error':
      return [
        /syntax error|incomplete input|unrecognized token/i.test(message)
          ? 'CE'
          : 'RE',
        implementation,
      ]
    case 'Time limit reached':
      return ['TLE', complexity]
    case 'Runtime error':
      if (/out of memory|MemoryError|OutOfMemoryError/i.test(message))
        return ['MLE', complexity]
      return ['RE', categoryFor(message)]
    default:
      return null
  }
}

export function logSuggestion(lang, issues, result) {
  const failure = runFailure(result)
  // A successful run cannot tell us if the judge would accept the output.
  // Likewise, a stopped worker or an unavailable runtime is not a verdict.
  const findings = issues.filter((issue) => issue.title !== 'File too large')
  const error = findings.find((x) => x.severity === 'error')
  const first = error || findings[0]
  const lines = []
  let verdict = '',
    category = ''
  if (failure) {
    verdict = failure[0]
    category = failure[1]
    const detail =
      result.stderr?.trim() ||
      (result.exitCode != null ? 'Exit code ' + result.exitCode : '')
    lines.push([result.status, detail].filter(Boolean).join('\n'))
  } else if (first) {
    if (error && result?.status !== 'Finished')
      verdict = ['css', 'html'].includes(lang) ? 'OTHER' : 'CE'
    const detected = categoryFor(first.title)
    category = detected === unknown ? implementation : detected
  }
  for (const issue of findings) {
    const kind = issue.severity === 'warning' ? 'Warning' : 'Error'
    lines.push(
      kind +
        ' · Line ' +
        issue.line +
        ', column ' +
        issue.column +
        ' · ' +
        issue.title,
    )
  }
  return {
    verdict,
    category,
    notes: lines.join('\n'),
    origin: failure ? 'the latest run' : first ? 'live checks' : '',
  }
}
