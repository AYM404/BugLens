import React, { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { endSession } from './auth'
import { save } from './views'

export function Policy({ name }) {
  return (
    <div className="policy">
      {name === 'Privacy Policy' ? (
        <>
          <h3>What stays here</h3>
          <p>
            Guest work stays in this browser. Looking up a public handle sends
            it to Codeforces through the BugLens API or directly if unavailable.
            No tracking cookies or advertising. Reloading clears unsaved editor
            text, inputs and temporary observations. On the web, signing in or
            restoring a session requests the Supabase library from jsDelivr,
            which receives ordinary connection details. When you sign up, sign
            in or reset your password, Supabase Auth processes your email,
            password or code and connection details for account access and abuse
            prevention. Supabase stores your display name with your account. You
            can use a nickname. Keep your authenticator setup key private.
            Practice history is never synced. After verification, this tab
            stores session tokens to restore your account on reload. Sign out
            before leaving a shared device. Signing out or reaching session
            expiry clears the saved session. Remember me optionally stores the
            email for 30 days, cleared on sign-out or at the first launch after
            expiry.
          </p>
          <h3>Saved work</h3>
          <p>
            Your browser keeps local profiles, imported records, saved attempts
            including any code and notes, goals and review edits for your
            practice history. An older installation may also hold backup records
            or a problem catalog. Anyone using this browser profile can access
            them.
          </p>
          <h3>Access, retention and deletion</h3>
          <p>
            In Settings, open Privacy &amp; data to download saved data,
            schedule automatic deletion or erase it immediately. By default
            saved work stays until removed. Scheduled erasure runs on the first
            launch after the selected date. Close other tabs first. Copies you
            downloaded must be deleted separately.
          </p>
          <h3>Students and families</h3>
          <p>
            Use sample data or an alias. Keep identifying student details out of
            files and notes. Ask a parent or guardian before saving student
            work. Students must stay in guest mode until their school or
            operator has obtained any required verified guardian consent.
            Accepting these terms does not establish parental consent.
          </p>
        </>
      ) : (
        <>
          <h3>Using BugLens</h3>
          <p>
            Use the workspace for learning. Only import or run material you have
            permission to use. Keep your own backups. Never include passwords,
            personal identifiers or confidential information in practice files.
          </p>
          <h3>Review the results</h3>
          <p>
            Run only trusted programs. Suggestions can be wrong and code may
            exhaust browser resources. Check corrections and outputs
            independently. Follow your course and contest rules.
          </p>
          <h3>Optional sign-in</h3>
          <p>
            Use only an account you are authorized to access. Signing in does
            not restrict access to local guest profiles. Choose a display name
            that respects others. Practice history stays in this browser. Links
            you choose to open outside BugLens are governed by those sites’
            terms.
          </p>
          <h3>Rights</h3>
          <p>
            You retain your rights to your code. BugLens and its bundled
            libraries are subject to their respective licenses. See the included
            notices before redistributing.
          </p>
        </>
      )}
    </div>
  )
}

export function CookieNotice({ open }) {
  const [closed, dismiss] = useState(false)
  return (
    !closed && (
      <aside className="cookie" aria-label="Cookie notice">
        <ShieldCheck size={17} />
        <span>No cookies or trackers. Saved work stays in this browser.</span>
        <button className="textbutton" onClick={open}>
          Privacy &amp; data
        </button>
        <button className="btn small" onClick={() => dismiss(true)}>
          Dismiss
        </button>
      </aside>
    )
  )
}

export function Privacy({ account, store, show, leave, restored }) {
  const [backup, setBackup] = useState(null)
  const [result, setResult] = useState('')
  const [retention, setRetention] = useState(false)
  const [error, warn] = useState('')
  const [until, setUntil] = useState(store?.expires)
  const [days, choose] = useState('')
  const [confirm, ask] = useState(false)
  const [busy, pending] = useState(false)
  async function act(task) {
    pending(true)
    warn('')
    try {
      await task()
    } catch {
      warn(
        'Could not complete the request. Check browser permissions or clear site data in your browser.',
      )
    } finally {
      pending(false)
    }
  }
  return (
    <div className="stack privacydata">
      <p>
        Guest mode uses local storage without tracking cookies. Deleting local
        data does not delete a Supabase account. Use these controls for all
        BugLens profiles in this browser, including older backups.
      </p>
      <div className="flex">
        <button
          className="textbutton"
          onClick={() => show({ kind: 'policy', name: 'Privacy Policy' })}
        >
          Privacy Policy
        </button>
        <button
          className="textbutton"
          onClick={() => show({ kind: 'policy', name: 'Terms of Service' })}
        >
          Terms of Service
        </button>
      </div>
      <div>
        <h3>Account data requests</h3>
        <p>
          Request a copy or deletion of your account by contacting{' '}
          {import.meta.env.VITE_PRIVACY_EMAIL ||
            'the administrator who provided your account'}{' '}
          from your registered email. Never send a password or code. The local
          export covers browser data only.
        </p>
      </div>
      {account &&
        ['access', 'deletion'].map((kind) => (
          <button
            key={kind}
            className="btn"
            onClick={() =>
              save(
                'I use BugLens with the account ' +
                  account.email +
                  '.\n' +
                  (kind === 'access'
                    ? 'Please provide a copy of my account data.'
                    : 'Please delete my account and associated account data.') +
                  '\nPlease confirm receipt and let me know how to verify my identity.',
                'BugLens-' + kind + '-request.txt',
                'text/plain',
              )
            }
          >
            Download {kind} request
          </button>
        ))}
      {!store ? (
        <p role="alert">
          Storage unavailable. Use browser settings to inspect or clear local
          site data.
        </p>
      ) : (
        <>
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              act(async () =>
                save(
                  JSON.stringify(await store.exportAll(), null, 2),
                  'BugLens-data.json',
                  'application/json',
                ),
              )
            }
          >
            Download all saved data
          </button>
          <label>
            Restore BugLens backup
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={(event) => {
                setBackup(event.target.files[0])
                setResult('')
                warn('')
              }}
            />
          </label>
          {backup && (
            <>
              <p>
                Use your own BugLens-data.json. Existing profiles stay intact.
                Changed copies are added separately. Account sessions and
                unsaved editor tabs stay on the original site.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={retention}
                  onChange={(e) => setRetention(e.target.checked)}
                />{' '}
                Copy a future automatic deletion date only into an empty
                workspace
              </label>
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    setResult('')
                    try {
                      if (backup.size > 128 * 1024 * 1024) throw Error()
                      const { added, activate } = await store.restore(
                        JSON.parse(await backup.text()),
                        retention,
                      )
                      setUntil(store.expires)
                      setResult(
                        added
                          ? 'Profiles added: ' +
                              added +
                              '. Open Settings to switch profiles.'
                          : 'No new profiles to restore.',
                      )
                      await restored(activate)
                    } catch {
                      warn(
                        'Could not restore. Check the backup format, available space and 128 MB limit. Keep the original file.',
                      )
                    }
                  })
                }
              >
                Restore saved profiles
              </button>
            </>
          )}
          {result && <p role="status">{result}</p>}
          <div>
            <h3>Automatic deletion</h3>
            <p role="status">
              {until
                ? 'Delete all saved data on the first launch after ' +
                  new Date(until).toLocaleString() +
                  '.'
                : 'Saved work is kept until you delete it.'}
            </p>
          </div>
          <label>
            Delete all profiles and history
            <select value={days} onChange={(e) => choose(e.target.value)}>
              <option value="">Choose a retention period</option>
              <option value="30">After 30 days</option>
              <option value="90">After 90 days</option>
              <option value="365">After 365 days</option>
              <option value="0">Keep until I delete it</option>
            </select>
          </label>
          <button
            className="btn"
            disabled={!days || busy}
            onClick={() =>
              act(async () => {
                setUntil(await store.retain(Number(days)))
                choose('')
              })
            }
          >
            Save retention period
          </button>
          <p>
            This includes every saved profile, history, goals, local backups and
            cached catalog. Downloaded copies stay on your device. Close other
            tabs first.
          </p>
          {confirm ? (
            <>
              <p role="alert">
                Delete all local data now? Unsaved editor tabs will close. This
                cannot be undone.
              </p>
              <button
                className="btn primary"
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await store.erase()
                    if (account) await endSession(account.client)
                    location.reload()
                  })
                }
              >
                Permanently delete all data
              </button>
              <button className="btn" onClick={() => ask(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button className="btn" onClick={() => ask(true)}>
              Delete all local data
            </button>
          )}
        </>
      )}
      <div role="alert">{error}</div>
      <button className="textbutton" onClick={leave}>
        Return to workspace
      </button>
    </div>
  )
}
