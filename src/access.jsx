import {
  authClient,
  authenticator,
  verifyAuthenticator,
  requestCode,
  authMessage,
  prepareAuth,
  workspaceUrl,
  savedEmail,
  rememberEmail,
  endSession,
} from './auth'
import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Mail,
  User,
  X,
  KeyRound,
} from 'lucide-react'
import { Brand } from './art'
import { Policy } from './privacy'

export function Access({ leave, signedIn }) {
  const [step, setStep] = useState('login')
  const [visible, reveal] = useState(false)
  const [error, warn] = useState('')
  const [policy, read] = useState('')
  const [note, notice] = useState('')
  const panel = useRef(null),
    title = useRef(null)
  const inputs = useRef([])
  const login = step === 'login',
    code = step === 'code',
    success = step === 'done'
  const [configured, setConfigured] = useState(null)
  const [online, setOnline] = useState(navigator.onLine)
  const [busy, setBusy] = useState(false)
  const [address, setAddress] = useState(savedEmail)
  const [remember, setRemember] = useState(Boolean(address))
  const [creating, setCreating] = useState(false)
  const [challenge, setChallenge] = useState(null)
  const [factor, setFactor] = useState(null)
  const codeLength = factor ? 6 : 8
  const recovery = challenge?.purpose === 'recover'
  const credentials = creating ? 'signup' : 'password'
  const label = creating ? 'Sign up' : 'Sign in'
  const [accepted, accept] = useState(false)
  const [remaining, setRemaining] = useState(0)
  const op = useRef(null),
    client = useRef(null),
    hold = useRef(false),
    cool = useRef(0)
  const available = !!configured && online
  useEffect(() => {
    let active = true
    if (online)
      prepareAuth()
        .then((ok) => {
          if (active) setConfigured(ok)
        })
        .catch(() => {
          if (active) setConfigured(false)
        })
    return () => {
      active = false
    }
  }, [online])
  useEffect(() => {
    function network() {
      setOnline(navigator.onLine)
    }
    window.addEventListener('online', network)
    window.addEventListener('offline', network)
    return () => {
      window.removeEventListener('online', network)
      window.removeEventListener('offline', network)
      if (!hold.current) {
        op.current?.abort()
        client.current?.dispose()
      }
    }
  }, [])
  useEffect(() => {
    if (!remaining) return
    const tick = setTimeout(
      () =>
        setRemaining(
          Math.max(0, Math.ceil((cool.current - Date.now()) / 1000)),
        ),
      1000,
    )
    return () => clearTimeout(tick)
  }, [remaining])
  function back() {
    if (step === 'change' || step === 'code') {
      if (factor || step === 'change') void endSession(client.current)
      else client.current?.dispose()
      client.current = null
    }
    setFactor(null)
    setChallenge(null)
    next('login')
  }
  async function submit(action) {
    if (busy || !available || hold.current) return
    const sending = action !== 'check' && action !== 'change'
    if (sending && remaining) {
      warn('Wait before requesting another code.')
      return
    }
    const email = address.trim()
    const selectors = window.bugLensAuth?.SEL
    const field = panel.current.querySelector(
      selectors?.email ?? '#access-email',
    )
    const secret = panel.current.querySelector(
      selectors?.password ?? '#access-secret',
    )
    const nickname = panel.current.querySelector(
      selectors?.displayName ?? '#access-name',
    )
    if (login) {
      if (creating && !nickname.value.trim()) {
        warn('Enter a display name.')
        nickname.focus()
        return
      }
      if (!email || !field.validity.valid) {
        warn('Enter a valid email address.')
        field.focus()
        return
      }
      if (!accepted) {
        warn('Accept the Privacy Policy and Terms of Service to continue.')
        panel.current
          .querySelector(selectors?.agreement ?? '#agreement')
          .focus()
        return
      }
      if (
        creating &&
        !panel.current.querySelector(selectors?.permission ?? '#permission')
          .checked
      ) {
        warn('Confirm permission before signing up, or continue as a guest.')
        panel.current
          .querySelector(selectors?.permission ?? '#permission')
          .focus()
        return
      }
    }
    if ((action === credentials || action === 'change') && !secret.value) {
      warn('Enter your password.')
      secret.focus()
      return
    }
    let token
    if (action === 'check') {
      const fields = inputs.current.slice(0, codeLength)
      const empty = fields.find((x) => !x.value)
      if (empty) {
        warn(`Fill all ${codeLength} boxes.`)
        empty.focus()
        return
      }
      token = fields.map((x) => x.value).join('')
    }
    const password =
      action === credentials || action === 'change' ? secret.value : undefined
    if (secret) secret.value = ''
    setBusy(true)
    warn('')
    notice('')
    reveal(false)
    const controller = (op.current ??= new AbortController())
    try {
      const api = (client.current ??= await authClient(controller.signal))
      if (sending) {
        const result = await requestCode(
          api,
          action,
          email,
          password,
          nickname?.value.trim(),
        )
        if (controller.signal.aborted) return
        if (result.error) throw result.error
        if (code) clear()
        else
          setChallenge({
            purpose: result.purpose || action,
            userId: result.userId,
          })
        cool.current = Date.now() + 60000
        setRemaining(60)
        next('code')
        return
      }
      const { data, error } =
        action === 'change'
          ? await api.updateUser({ password })
          : factor
            ? await verifyAuthenticator(api, factor.id, token)
            : await api.verifyOtp({
                email,
                token,
                type: recovery ? 'recovery' : 'email',
              })
      if (controller.signal.aborted) return
      if (error) throw error
      if (action === 'change') {
        if (!data?.user) throw Error()
        await endSession(api)
        client.current = null
        back()
        setRemaining(0)
        notice('Password updated. Sign in with your new password.')
        return
      }
      if (
        !data?.user?.email ||
        !data?.session?.access_token ||
        !data.session.expires_at
      )
        throw Error()
      if (
        data.user.email.toLowerCase() !== email.toLowerCase() ||
        (challenge.userId && data.user.id !== challenge.userId)
      ) {
        await api.signOut({ scope: 'local' })
        throw Error()
      }
      if (!factor) {
        const mfa = await authenticator(api)
        if (controller.signal.aborted) return
        clear()
        setFactor(mfa)
        setChallenge({ ...challenge, userId: data.user.id })
        return
      }
      setFactor(null)
      if (recovery) {
        next('change')
        return
      }
      workspaceUrl()
      hold.current = true
      const saved = rememberEmail(remember ? data.user.email : '')
      const displayName = data.user.user_metadata?.display_name
      signedIn(
        {
          client: api,
          email: data.user.email,
          displayName:
            typeof displayName === 'string'
              ? displayName.trim().slice(0, 40)
              : '',
          expires: data.session.expires_at * 1000,
        },
        saved,
      )
      next('done')
    } catch (e) {
      if (controller.signal.aborted) return
      if (sending && login) {
        client.current?.dispose()
        client.current = null
      }
      if (action === 'check') {
        clear()
        requestAnimationFrame(() => inputs.current[0]?.focus())
      }
      warn(authMessage(e, action))
    } finally {
      setBusy(false)
    }
  }

  const heading =
    policy ||
    (login
      ? label
      : code
        ? factor
          ? factor.qr
            ? 'Set up authenticator'
            : 'Authenticator code'
          : 'Enter your code'
        : success
          ? 'Opening your workspace'
          : 'Set a new password')
  useEffect(() => {
    title.current?.focus()
    panel.current?.closest('dialog')?.scrollTo(0, 0)
    if (success) {
      const id = setTimeout(leave, 750)
      return () => clearTimeout(id)
    }
    const expiry = setTimeout(leave, 600000)
    return () => clearTimeout(expiry)
  }, [step, policy, creating, factor])
  function next(name) {
    warn('')
    notice('')
    reveal(false)
    setStep(name)
  }
  function put(i, text) {
    const digits = text.replace(/\D/g, '').slice(0, codeLength - i)
    if (!digits) return
    warn('')
    notice('')
    for (let k = 0; k < digits.length; k++)
      inputs.current[i + k].value = digits[k]
    inputs.current[Math.min(codeLength - 1, i + digits.length)].focus()
  }
  function clear() {
    inputs.current.forEach((x) => {
      if (x) x.value = ''
    })
    inputs.current[0].focus()
  }
  return (
    <section
      ref={panel}
      className="access"
      onPointerMove={(e) => {
        if (
          e.pointerType !== 'mouse' ||
          !matchMedia('(prefers-reduced-motion:no-preference)').matches
        )
          return
        const el = e.currentTarget,
          r = el.getBoundingClientRect()
        el.style.setProperty('--x', e.clientX - r.left + 'px')
        el.style.setProperty('--y', e.clientY - r.top + 'px')
      }}
      onPointerLeave={(e) => e.currentTarget.style.removeProperty('--x')}
    >
      <div className="spread accessbrand">
        <Brand />
        <button className="icon" aria-label="Close" onClick={leave}>
          <X size={19} />
        </button>
      </div>
      <div className="accessheading">
        <h2 id="access-title" ref={title} tabIndex={-1}>
          {heading}
        </h2>
        {!policy && !success && !available && <small>Guest mode</small>}
        {login && !policy && (
          <button
            className="textbutton"
            disabled={busy || !available}
            onClick={() => {
              setCreating(!creating)
              accept(false)
              next('login')
            }}
          >
            {creating ? 'Sign in' : 'Sign up'}
          </button>
        )}
      </div>
      {policy && (
        <>
          <Policy name={policy} />
          <button className="btn" onClick={() => read('')}>
            <ArrowLeft />
            Back
          </button>
        </>
      )}
      {login && (
        <div
          className="entry"
          hidden={!!policy}
          onInput={() => warn('')}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              e.target.matches('input:not([type=checkbox])')
            ) {
              e.preventDefault()
              submit(credentials)
            }
          }}
        >
          <p>
            {online && configured === null
              ? 'Loading sign-in…'
              : online && !configured
                ? 'Sign-in is not configured. Continue as a guest to use the full workspace.'
                : !online
                  ? 'You are offline. Continue as a guest or reconnect to sign in.'
                  : creating
                    ? 'Choose a nickname. You’ll need email and an authenticator app.'
                    : 'Use your password, email code and authenticator app. Students need prior guardian permission.'}
          </p>
          {creating && (
            <label>
              Display name
              <span className="entryfield">
                <User />
                <input
                  id="access-name"
                  placeholder="Your nickname"
                  autoComplete="nickname"
                  maxLength={40}
                  disabled={!available || busy}
                />
              </span>
            </label>
          )}
          <label>
            Email
            <span className="entryfield">
              <Mail />
              <input
                id="access-email"
                type="email"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                disabled={!available || busy}
                autoComplete="off"
                placeholder="you@example.com"
                maxLength={254}
                spellCheck={false}
              />
            </span>
          </label>
          <label htmlFor="access-secret">Password</label>
          <div className="entryfield secret">
            <KeyRound />
            <input
              key={credentials}
              id="access-secret"
              type={visible ? 'text' : 'password'}
              maxLength={128}
              placeholder="Your password"
              autoComplete={creating ? 'new-password' : 'current-password'}
              disabled={!available || busy}
              spellCheck={false}
            />
            <button
              className="icon"
              disabled={!available || busy}
              aria-label={visible ? 'Hide password' : 'Show password'}
              onClick={() => reveal(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
          <div className="spread options">
            <label>
              <input
                type="checkbox"
                checked={remember}
                disabled={!available || busy}
                onChange={(e) => {
                  setRemember(e.target.checked)
                  if (!e.target.checked) rememberEmail('')
                }}
              />
              Remember me
            </label>
            {!creating && (
              <button
                className="textbutton"
                disabled={!available || busy || !!remaining}
                onClick={() => submit('recover')}
              >
                Forgot your password?
              </button>
            )}
          </div>
          <small className="remember-note">
            Remember me saves only your email for 30 days.
          </small>
          {creating && (
            <label className="agreement">
              <input
                type="checkbox"
                id="permission"
                disabled={busy || !available}
              />
              I am an adult or my school has verified guardian permission.
            </label>
          )}
          <div className="agreement">
            <input
              type="checkbox"
              id="agreement"
              checked={accepted}
              disabled={!available || busy}
              onChange={(e) => accept(e.target.checked)}
              aria-labelledby="agree-text"
            />
            <span id="agree-text">
              <label htmlFor="agreement">I accept the </label>
              <button
                className="textbutton"
                disabled={busy}
                onClick={() => {
                  reveal(false)
                  read('Privacy Policy')
                }}
              >
                Privacy Policy
              </button>{' '}
              and{' '}
              <button
                className="textbutton"
                disabled={busy}
                onClick={() => {
                  reveal(false)
                  read('Terms of Service')
                }}
              >
                Terms of Service
              </button>
              .
            </span>
          </div>
          <div role="status">
            {note ||
              (busy
                ? 'Contacting Supabase…'
                : remaining
                  ? 'Try again in ' + remaining + 's.'
                  : '')}
          </div>
          <div role="alert">{error}</div>
          <button
            className="btn primary"
            disabled={!available || busy || !!remaining}
            onClick={() => submit(credentials)}
          >
            {label} <ArrowRight />
          </button>
        </div>
      )}
      {code && (
        <>
          <p>
            {!online
              ? 'Reconnect to verify your code.'
              : factor
                ? factor.qr
                  ? 'Scan this private QR code with your authenticator app. Enter the six digits it shows.'
                  : 'Enter the six-digit code from your authenticator app.'
                : recovery
                  ? 'If your account exists, enter the eight-digit reset code from your email.'
                  : creating
                    ? 'Enter the eight-digit code from your email to confirm your account. If you already have an account, go back and sign in.'
                    : 'Enter the eight-digit sign-in code from your email.'}
          </p>
          {factor?.qr && (
            <>
              <img
                className="factor-qr"
                alt="Scan with your authenticator app"
                src={factor.qr}
              />
              <details>
                <summary>Enter a setup key instead</summary>
                <code style={{ overflowWrap: 'anywhere' }}>
                  {factor.secret}
                </code>
              </details>
            </>
          )}
          <fieldset className="digits">
            <legend>{factor ? 'Authenticator code' : 'Email code'}</legend>
            {Array.from({ length: codeLength }, (_, i) => (
              <input
                key={i}
                aria-label={'Digit ' + (i + 1)}
                inputMode="numeric"
                disabled={!available || busy}
                autoComplete="off"
                maxLength={1}
                ref={(node) => {
                  inputs.current[i] = node
                }}
                onFocus={(e) => e.target.select()}
                onPaste={(e) => {
                  e.preventDefault()
                  const v = e.clipboardData.getData('text')
                  put(v.replace(/\D/g, '').length >= codeLength ? 0 : i, v)
                }}
                onChange={(e) => {
                  const v = e.target.value
                  warn('')
                  notice('')
                  if (!/^\d$/.test(v)) e.target.value = ''
                  else put(i, v)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submit('check')
                  if (
                    (e.key === 'Backspace' && !e.target.value) ||
                    e.key === 'ArrowLeft'
                  ) {
                    e.preventDefault()
                    inputs.current[i - 1]?.focus()
                  }
                  if (e.key === 'ArrowRight') {
                    e.preventDefault()
                    inputs.current[i + 1]?.focus()
                  }
                }}
              />
            ))}
          </fieldset>
          <div role="alert">{error}</div>
          <div role="status">{note}</div>
          <button
            className="btn primary"
            disabled={!available || busy}
            onClick={() => submit('check')}
          >
            Continue <ArrowRight />
          </button>
          {!factor && (
            <button
              className="textbutton"
              disabled={busy || !available || !!remaining}
              onClick={() =>
                submit(
                  recovery
                    ? 'recover'
                    : challenge.purpose === 'signup'
                      ? 'resendSignup'
                      : 'send',
                )
              }
            >
              Resend code{remaining ? ' in ' + remaining + 's' : ''}
            </button>
          )}
        </>
      )}
      {step === 'change' && (
        <>
          <label>
            New password
            <input
              id="access-secret"
              disabled={busy || !available}
              type="password"
              autoComplete="new-password"
              onKeyDown={(e) => {
                if (e.key === 'Enter') submit('change')
              }}
            />
          </label>
          <div role="alert">
            {error || (!online ? 'Reconnect to change your password.' : '')}
          </div>
          <button
            className="btn primary"
            disabled={busy || !available}
            onClick={() => submit('change')}
          >
            Update password
          </button>
        </>
      )}
      {success && (
        <p role="status" className="flex">
          <Check size={18} />
          Signed in. Your work stays on this device.
        </p>
      )}
      {!login && !success && (
        <button className="textbutton flex" disabled={busy} onClick={back}>
          <ArrowLeft size={16} />
          Back
        </button>
      )}
      {!success && (
        <button className="guestlink" onClick={leave}>
          Continue without an account <ArrowRight size={16} />
        </button>
      )}
    </section>
  )
}
