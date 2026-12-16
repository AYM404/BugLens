import React, { useState } from 'react'
import { languages } from './diagnostics'
import { types } from './data'
import { selectQuestions } from './exercises'

export function Tests({ ctx, seen }) {
  const questions = selectQuestions(ctx.history, seen)
  const [index, setIndex] = useState(0)
  const [choice, choose] = useState(null)
  const [answers, save] = useState([])
  const q = questions[index]
  function go(next) {
    choose(null)
    setIndex(next)
    if (!next) save([])
    document.querySelector('.quiz h1')?.focus()
  }
  const checked = answers.length > index
  return (
    <div className="stack quiz">
      <h1 tabIndex={-1}>Tests</h1>
      {!questions.length ? (
        <section className="panel stack">
          <h2>No mistakes to practice yet</h2>
          <p>
            Run code or apply a suggested fix in Code review, or log a failed
            attempt with a known cause. Your practice questions will appear
            here.
          </p>
          <div className="tools">
            <button className="btn primary" onClick={() => ctx.go(5)}>
              Code review
            </button>
            {!ctx.sample && (
              <button className="btn" onClick={ctx.trySample}>
                Load sample data
              </button>
            )}
          </div>
        </section>
      ) : !q ? (
        <section className="panel stack" role="status">
          <h2>
            {answers.filter(Boolean).length} of {questions.length} correct
          </h2>
          <div>
            <button className="btn primary" onClick={() => go(0)}>
              Try again
            </button>
          </div>
        </section>
      ) : (
        <div className="quizgrid">
          <section className="panel stack" key={index}>
            <div className="spread">
              <small>
                Question {index + 1} of {questions.length}
              </small>
              <small>
                {q.category === 1 ? languages[q.lang] : types[q.category].name}
              </small>
            </div>
            <h2 id="question">{q.prompt}</h2>
            <pre>{q.code}</pre>
            <fieldset aria-labelledby="question">
              {q.options.map((text, i) => (
                <label key={text}>
                  <input
                    type="radio"
                    name="answer"
                    checked={choice === i}
                    disabled={checked}
                    onChange={() => choose(i)}
                  />
                  <code>{text}</code>
                </label>
              ))}
            </fieldset>
            <div role="status">
              {checked && (
                <p>
                  <b>
                    {answers[index]
                      ? 'Correct.'
                      : 'Answer: ' + q.options[q.answer] + '.'}
                  </b>{' '}
                  {q.why}
                </p>
              )}
            </div>
            <div>
              <button
                className="btn primary"
                disabled={choice === null}
                onClick={() =>
                  checked
                    ? go(index + 1)
                    : save([...answers, choice === q.answer])
                }
              >
                {checked
                  ? index + 1 === questions.length
                    ? 'See results'
                    : 'Next question'
                  : 'Check answer'}
              </button>
            </div>
          </section>
          <section className="panel stack">
            <h2>Why this question?</h2>
            <p>
              {types[q.category].name} · {q.count}{' '}
              {q.count === 1 ? 'observation' : 'observations'}
              {q.recurring ? ' across multiple problems or files' : ''}
            </p>
            <p>
              {ctx.sample ? 'Sample data' : 'Your history'} and recent editor
              mistakes determine the topics. Temporary editor observations
              disappear when you reload.
            </p>
          </section>
        </div>
      )}
    </div>
  )
}
