import { day } from './data.js'

export function practiceIndex(history) {
  const practice = new Map()
  for (const x of history)
    if (!x.contest && x.problemId) {
      if (!practice.has(x.problemId)) practice.set(x.problemId, [])
      practice.get(x.problemId).push(x)
    }
  return practice
}
export function strategy(round, history) {
  const practice = history instanceof Map ? history : practiceIndex(history)
  const items = round.problems
    .slice()
    .sort(
      (a, b) =>
        a.first.date.localeCompare(b.first.date) ||
        a.first.minute - b.first.minute ||
        a.first.problem.localeCompare(b.first.problem),
    )
    .map((p) => {
      const x = p.first
      const end =
        x.duration != null && x.minute != null
          ? Date.parse(x.date) + (x.duration - x.minute) * 60000
          : Date.parse(round.rows.at(-1).date)
      const later = (practice.get(x.problemId) || []).filter(
        (y) => Date.parse(y.date) > end,
      )
      const solved = later.find((y) => y.ok)
      const wrong = p.ac ? p.rows.indexOf(p.ac) : 0
      const share =
        p.ac?.elapsed != null && x.duration
          ? Math.round((p.ac.elapsed * 100) / x.duration)
          : null
      return {
        problem: x.problem,
        first: x.minute,
        wrong,
        penalty: 20 * wrong,
        share,
        estimated: p.ac?.estimated,
        upsolve: p.ac
          ? 'Contest AC'
          : !x.problemId
            ? 'Missing problem ID'
            : solved
              ? 'Upsolved in ' + (solved.day - day(end)) + ' days'
              : later.length
                ? 'Revisited, unsolved'
                : 'Never revisited',
        solvedLater: !!solved && !p.ac,
      }
    })
  const wins = round.problems.filter((p) => p.ac)
  const order = wins.map((p) => p.first.problem)
  return {
    items,
    penalty: items.reduce((n, x) => n + x.penalty, 0),
    order: wins
      .slice()
      .sort(
        (a, b) =>
          a.ac.date.localeCompare(b.ac.date) || a.ac.minute - b.ac.minute,
      )
      .map((p) => p.first.problem),
    difficulty:
      order.length && wins.every((p) => p.first.difficulty)
        ? wins
            .slice()
            .sort((a, b) => a.first.difficulty - b.first.difficulty)
            .map((p) => p.first.problem)
        : [],
  }
}
export function strategyInsight(rounds) {
  const items = rounds
    .flatMap((r) => strategy(r, []).items)
    .filter((x) => x.share != null)
  if (items.length < 3) return null
  const peak = items.reduce((a, b) => (a.share > b.share ? a : b))
  if (peak.share < 35) return null
  return {
    title: 'Largest solve interval',
    n: items.length,
    body:
      peak.problem +
      ' accounted for ' +
      peak.share +
      '% of its round in ' +
      (peak.estimated ? 'estimated' : 'recorded') +
      ' solve time.',
    evidence:
      'Largest of ' +
      items.length +
      ' timed contest solves. Intervals may include other problems.',
    action:
      'Set a switch point before each of your next 3 rounds and record when you change tasks.',
    page: 2,
  }
}
