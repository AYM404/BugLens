export function exampleInput(kind, size, limit, random = Math.random) {
  if (
    !Number.isInteger(size) ||
    size < 1 ||
    size > 20 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 1000
  )
    throw Error('Use size 1–20 and maximum 1–1000.')
  const n = 1 + Math.floor(random() * size)
  const values = Array.from({ length: n }, () =>
    Math.floor(random() * (limit + 1)),
  )
  if (kind === 'integer') return String(values[0])
  if (kind === 'string')
    return values.map((x) => String.fromCharCode(97 + (x % 3))).join('')
  return n + '\n' + values.join(' ')
}
export function smaller(kind, input) {
  if (kind === 'integer')
    return input === '0'
      ? []
      : [...new Set(['0', String(Math.floor(Number(input) / 2))])]
  if (kind === 'string')
    return input.length > 1 ? [input.slice(1), input.slice(0, -1)] : []
  const values = input.split(/\s+/).slice(1)
  const variants =
    values.length > 1 ? [values.slice(1), values.slice(0, -1)] : []
  values.forEach((x, i) => {
    if (x !== '0') variants.push(values.with(i, '0'))
  })
  return variants.map((a) => a.length + '\n' + a.join(' '))
}
export async function findMismatch(kind, inputs, compare) {
  let remaining = 80
  for (let input of inputs.slice(0, 30)) {
    let result = await compare(input)
    if (!result) continue
    for (let round = 0; round < 20; round++) {
      let changed = false
      for (const trial of smaller(kind, input)) {
        if (--remaining < 0) break
        const next = await compare(trial)
        if (next) {
          input = trial
          result = next
          changed = true
          break
        }
      }
      if (!changed) break
    }
    return { input, ...result }
  }
  return null
}
