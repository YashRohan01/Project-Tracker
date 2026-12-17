import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Skeleton } from '../components/Skeleton'
import { authApi, type Account } from '../lib/api'
import { useAppStore } from '../store/AppStore'
import { useTicketViewMode, type TicketViewMode } from '../lib/preferences'
import { setTheme, useTheme, type ThemeChoice } from '../lib/theme'

const THEME_OPTIONS: { value: ThemeChoice; label: string; description: string }[] = [
  { value: 'light', label: 'Light', description: 'Always light.' },
  { value: 'dark', label: 'Dark', description: 'Always dark.' },
  { value: 'system', label: 'Match device', description: 'Follows your system setting.' },
]

const TICKET_VIEW_OPTIONS: { value: TicketViewMode; label: string; description: string }[] = [
  {
    value: 'fullscreen',
    label: 'Full screen',
    description: 'Tickets open over the whole window, with room for description, details and comments.',
  },
  {
    value: 'side',
    label: 'Side panel',
    description: 'Tickets slide in from the right so the board stays visible behind them.',
  },
]

// Opens GitHub's form with the right permissions already picked.
const NEW_TOKEN_URL =
  'https://github.com/settings/personal-access-tokens/new?name=Lanework&description=Read-only+access+for+my+project+board&contents=read&pull_requests=read'

const inputClass =
  'h-10 w-full rounded-lg border border-border-bold bg-canvas-surface px-3 text-sm text-text-primary focus:border-focus-ring focus:outline-none'
const buttonClass =
  'h-10 shrink-0 rounded-full bg-brand px-5 text-sm font-medium text-on-brand hover:bg-brand-hover disabled:opacity-40'

const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.')

function Section({ title, description, children }: { title: string; description: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-md border border-border-subtle bg-canvas-surface p-5 card-shadow">
      <h2 className="text-base font-semibold text-text-primary">{title}</h2>
      <p className="mb-4 mt-0.5 text-sm text-text-secondary">{description}</p>
      {children}
    </section>
  )
}

function OptionCards<T extends string>({
  name,
  options,
  value,
  onChange,
  columns,
}: {
  name: string
  options: { value: T; label: string; description: string }[]
  value: T
  onChange: (value: T) => void
  columns: string
}) {
  return (
    <div className={`grid grid-cols-1 gap-3 ${columns}`}>
      {options.map((opt) => {
        const selected = value === opt.value
        return (
          <label
            key={opt.value}
            className={`flex cursor-pointer gap-3 rounded-md border p-3 transition-colors ${
              selected ? 'border-brand bg-brand/5' : 'border-border-subtle hover:bg-canvas-base'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={selected}
              onChange={() => onChange(opt.value)}
              className="mt-0.5 accent-brand"
            />
            <span>
              <span className="block text-sm font-medium text-text-primary">{opt.label}</span>
              <span className="mt-0.5 block text-xs text-text-secondary">{opt.description}</span>
            </span>
          </label>
        )
      })}
    </div>
  )
}

function Result({ result }: { result: { ok: boolean; text: string } | null }) {
  if (!result) return null
  return (
    <p role="status" className={`mt-3 text-sm ${result.ok ? 'text-status-done-text' : 'text-destructive-text'}`}>
      {result.text}
    </p>
  )
}

function PasswordForm({ account, onSaved }: { account: Account; onSaved: (account: Account) => void }) {
  const { currentUser } = useAppStore()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setResult(null)
    try {
      onSaved(await authApi.changePassword(current, next))
      setCurrent('')
      setNext('')
      setResult({ ok: true, text: 'Password saved. Every other browser has been signed out.' })
    } catch (err) {
      setResult({ ok: false, text: messageOf(err) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit}>
      {/* Lets password managers file the new password under the right account. */}
      <input type="text" name="username" autoComplete="username" value={currentUser.email} readOnly hidden />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        {account.needsCurrentPassword && (
          <label className="flex-1 text-sm font-medium text-text-primary">
            Current password
            <input
              type="password"
              required
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              className={`mt-1.5 ${inputClass}`}
            />
          </label>
        )}
        <label className="flex-1 text-sm font-medium text-text-primary">
          New password
          <input
            type="password"
            required
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
            placeholder="At least 10 characters"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            className={`mt-1.5 ${inputClass}`}
          />
        </label>
        <button type="submit" disabled={saving} className={buttonClass}>
          {saving ? 'Saving…' : account.hasPassword ? 'Change password' : 'Set password'}
        </button>
      </div>
      <Result result={result} />
    </form>
  )
}

function GithubTokenForm({ account, onSaved }: { account: Account; onSaved: (account: Account) => void }) {
  const [token, setToken] = useState('')
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)

  async function run(action: () => Promise<Account>, done: string) {
    setSaving(true)
    setResult(null)
    try {
      onSaved(await action())
      setToken('')
      setResult({ ok: true, text: done })
    } catch (err) {
      setResult({ ok: false, text: messageOf(err) })
    } finally {
      setSaving(false)
    }
  }

  if (account.githubLogin) {
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-text-primary">
            Connected as <span className="font-semibold">{account.githubLogin}</span>
          </p>
          <button
            type="button"
            disabled={saving}
            onClick={() => run(authApi.removeGithubToken, 'Disconnected. The saved token was deleted.')}
            className="h-9 rounded-full border border-border-bold px-4 text-sm font-medium text-text-secondary hover:border-destructive-text hover:text-destructive-text disabled:opacity-40"
          >
            Disconnect
          </button>
        </div>
        <p className="mt-2 text-xs text-text-subtle">
          Projects you linked stop showing commits and pull requests while you're disconnected.
        </p>
        <Result result={result} />
      </>
    )
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        run(() => authApi.saveGithubToken(token.trim()), 'Connected. Open a project to link its repository.')
      }}
    >
      <ol className="mb-4 list-decimal space-y-1.5 pl-5 text-sm text-text-secondary">
        <li>
          <a href={NEW_TOKEN_URL} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">
            Create a fine-grained token on GitHub
          </a>
          .
        </li>
        <li>Under repository access, pick the repositories you want to track.</li>
        <li>Check that Contents and Pull requests are set to read-only. Nothing else is needed.</li>
        <li>Paste the token here.</li>
      </ol>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="password"
          required
          minLength={20}
          maxLength={300}
          autoComplete="off"
          aria-label="GitHub token"
          placeholder="github_pat_…"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          className={`font-mono ${inputClass}`}
        />
        <button type="submit" disabled={saving} className={buttonClass}>
          {saving ? 'Checking…' : 'Connect'}
        </button>
      </div>
      <Result result={result} />
    </form>
  )
}

export function SettingsPage() {
  const [ticketView, setTicketView] = useTicketViewMode()
  const { choice } = useTheme()
  const [account, setAccount] = useState<Account | null>(null)
  const [accountError, setAccountError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    authApi.account().then(
      (data) => {
        if (!cancelled) setAccount(data)
      },
      (err) => {
        if (!cancelled) setAccountError(messageOf(err))
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  const accountPlaceholder = accountError ? (
    <p className="text-sm text-destructive-text">{accountError}</p>
  ) : (
    <Skeleton className="h-10 w-full" />
  )
  const providerNames = account?.providers.map((p) => (p === 'google' ? 'Google' : 'GitHub')).join(' and ')

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-3xl space-y-5 px-4 py-6 sm:px-8 sm:py-8">
        <h1 className="text-2xl font-bold text-text-primary">Settings</h1>

        <Section title="Theme" description="Saved in this browser.">
          <OptionCards name="theme" options={THEME_OPTIONS} value={choice} onChange={setTheme} columns="sm:grid-cols-3" />
        </Section>

        <Section title="Ticket view" description="Choose how a ticket opens when you click it.">
          <OptionCards
            name="ticket-view"
            options={TICKET_VIEW_OPTIONS}
            value={ticketView}
            onChange={setTicketView}
            columns="sm:grid-cols-2"
          />
        </Section>

        <Section
          title="GitHub"
          description="Shows commits on the tickets they mention and open pull requests on project pages. The token is stored encrypted and is never shown again."
        >
          {account ? <GithubTokenForm account={account} onSaved={setAccount} /> : accountPlaceholder}
        </Section>

        <Section
          title="Password"
          description={
            providerNames
              ? `You can also sign in with ${providerNames}.`
              : 'To be able to recover a forgotten password, sign in once with Google or GitHub using the same email.'
          }
        >
          {account ? <PasswordForm account={account} onSaved={setAccount} /> : accountPlaceholder}
        </Section>
      </div>
    </div>
  )
}
