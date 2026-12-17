import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { APP_NAME, BrandMark } from '../components/BrandLogo'
import { GitHubIcon } from '../components/GitHubIcon'
import { ThemeToggle } from '../components/ThemeToggle'
import { authApi, type OAuthProvider, type SignInOptions } from '../lib/api'
import { useAppStore } from '../store/AppStore'

const MIN_PASSWORD_LENGTH = 10

const PROVIDER_LABELS: Record<OAuthProvider, string> = { google: 'Google', github: 'GitHub' }

// The codes the server adds to /login?error= when a Google or GitHub sign-in doesn't work out.
const OAUTH_ERRORS: Record<string, string> = {
  oauth_cancelled: 'Sign-in was cancelled.',
  oauth_expired: 'That sign-in took too long. Please try again.',
  not_invited: "That account's email isn't on the list of people allowed in here.",
  email_unverified: 'That account has no verified email address. Verify one with the provider, then try again.',
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3A12 12 0 1 1 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.6A20 20 0 1 0 44 24c0-1.3-.1-2.7-.4-3.9Z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8A12 12 0 0 1 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.6A20 20 0 0 0 6.3 14.7Z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 12.7 28l-6.5 5A20 20 0 0 0 24 44Z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.7-.4-3.9Z" />
    </svg>
  )
}

function TextField({
  label,
  hint,
  ...input
}: { label: string; hint?: ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-text-primary">{label}</span>
      <input
        required
        className="h-11 w-full rounded-lg border border-border-bold bg-canvas-surface px-3.5 text-base text-text-primary focus:border-focus-ring focus:outline-2 focus:outline-focus-ring/30"
        {...input}
      />
      {hint && <span className="mt-1.5 block text-xs text-text-subtle">{hint}</span>}
    </label>
  )
}

export function LoginPage() {
  const { isAuthenticated, signIn } = useAppStore()
  const [searchParams, setSearchParams] = useSearchParams()
  const [options, setOptions] = useState<SignInOptions | null>(null)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signupCode, setSignupCode] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // Kept in state because the code is dropped from the address right after.
  const [error, setError] = useState<string | null>(() => {
    const code = searchParams.get('error')
    return code && (OAUTH_ERRORS[code] ?? "That sign-in didn't work. Please try again.")
  })

  useEffect(() => {
    if (searchParams.has('error')) setSearchParams({}, { replace: true })
  }, [searchParams, setSearchParams])

  useEffect(() => {
    // Without the options the email form still works; only the extra buttons are missing.
    authApi.options().then(setOptions, () => {})
  }, [])

  if (isAuthenticated) return <Navigate to="/" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const { accessToken } = creating
        ? await authApi.register({ name: name.trim(), email: email.trim(), password, signupCode: signupCode.trim() })
        : await authApi.login(email.trim(), password)
      signIn(accessToken)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setSubmitting(false)
    }
  }

  const providers = options?.providers ?? []

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-canvas-base">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <div className="flex items-center gap-2.5 text-lg font-semibold text-text-primary">
          <BrandMark className="h-8 w-8" />
          {APP_NAME}
        </div>
        <ThemeToggle />
      </header>

      <main className="m-auto w-full max-w-md px-4 py-8">
        <div className="rounded-2xl border border-border-subtle bg-canvas-surface p-6 card-shadow sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">{creating ? 'Create your account' : 'Log in'}</h1>
          <p className="mt-1.5 text-sm text-text-secondary">
            {creating ? 'Use an email address that has been allowed in.' : 'Pick up your projects where you left them.'}
          </p>

          {error && (
            <p role="alert" className="mt-5 rounded-lg bg-destructive-bg px-3.5 py-2.5 text-sm text-destructive-text">
              {error}
            </p>
          )}

          {providers.length > 0 && (
            <>
              <div className="mt-6 space-y-2.5">
                {providers.map((provider) => (
                  <a
                    key={provider}
                    href={authApi.oauthUrl(provider)}
                    className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-border-bold text-sm font-semibold text-text-primary transition-colors hover:bg-canvas-sunken"
                  >
                    {provider === 'google' ? <GoogleIcon /> : <GitHubIcon size={16} />}
                    Continue with {PROVIDER_LABELS[provider]}
                  </a>
                ))}
              </div>
              <div className="my-6 flex items-center gap-3 text-xs text-text-subtle">
                <span className="h-px flex-1 bg-border-subtle" />
                or use your email
                <span className="h-px flex-1 bg-border-subtle" />
              </div>
            </>
          )}

          <form onSubmit={submit} className={`space-y-4 ${providers.length > 0 ? '' : 'mt-6'}`}>
            {creating && (
              <TextField label="Name" name="name" autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
            )}
            <TextField
              label="Email"
              name="email"
              type="email"
              autoComplete="username"
              maxLength={255}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextField
              label="Password"
              name="password"
              type="password"
              autoComplete={creating ? 'new-password' : 'current-password'}
              minLength={creating ? MIN_PASSWORD_LENGTH : undefined}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              hint={creating ? `At least ${MIN_PASSWORD_LENGTH} characters.` : undefined}
            />
            {creating && options?.signupCodeRequired && (
              <TextField
                label="Sign-up code"
                name="signup-code"
                autoComplete="off"
                maxLength={200}
                value={signupCode}
                onChange={(e) => setSignupCode(e.target.value)}
                hint="The SIGNUP_CODE from the server's settings."
              />
            )}
            <button
              type="submit"
              disabled={submitting}
              className="h-11 w-full rounded-lg bg-brand text-sm font-semibold text-on-brand transition-colors hover:bg-brand-hover disabled:opacity-60"
            >
              {creating ? (submitting ? 'Creating account…' : 'Create account') : submitting ? 'Logging in…' : 'Log in'}
            </button>
          </form>

          {!creating && providers.length > 0 && (
            <p className="mt-4 text-xs text-text-subtle">
              Forgot your password? Continue with {providers.map((p) => PROVIDER_LABELS[p]).join(' or ')}, then set a new one in
              Settings.
            </p>
          )}
        </div>

        {(creating || options?.passwordSignup) && (
          <p className="mt-5 text-center text-sm text-text-secondary">
            {creating ? 'Already have an account?' : 'New here?'}{' '}
            <button
              type="button"
              onClick={() => {
                setCreating((v) => !v)
                setError(null)
              }}
              className="font-semibold text-brand hover:underline"
            >
              {creating ? 'Log in' : 'Create an account'}
            </button>
          </p>
        )}
      </main>
    </div>
  )
}
