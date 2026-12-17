import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'
import { GitHubIcon } from './GitHubIcon'
import { RadioList } from './RadioList'
import { Skeleton, SkeletonRegion } from './Skeleton'
import { ApiError, githubApi, type GitHubRepo } from '../lib/api'
import type { Project } from '../types'

export function LinkGithubRepoModal({ project, onClose }: { project: Project; onClose: () => void }) {
  const { linkProjectGithub } = useAppStore()
  const [repos, setRepos] = useState<GitHubRepo[] | null>(null)
  const [needsToken, setNeedsToken] = useState(false)
  const [repo, setRepo] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    githubApi
      .listRepos()
      .then((list) => {
        if (!cancelled) setRepos(list)
      })
      .catch((err) => {
        if (cancelled) return
        if (err instanceof ApiError && err.status === 409) setNeedsToken(true)
        else setError(err instanceof Error ? err.message : "Your repositories couldn't be loaded.")
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function submit() {
    setSubmitting(true)
    setError(null)
    try {
      await linkProjectGithub(project.id, repo)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : "That repository couldn't be linked.")
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-overlay px-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Link a GitHub repository"
        className="w-full max-w-md bg-canvas-surface rounded-md flyout-shadow flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="flex items-center gap-2 px-5 py-4 border-b border-border-subtle text-base font-semibold text-text-primary">
          <GitHubIcon size={16} />
          Link a GitHub repository
        </h3>

        <div className="px-5 py-4 overflow-y-auto space-y-3">
          {needsToken ? (
            <p className="text-sm text-text-secondary">
              Connect your GitHub account first, then come back here to pick a repository. It takes one read-only token, which you
              add in{' '}
              <Link to="/settings" className="font-medium text-brand hover:underline">
                Settings
              </Link>
              .
            </p>
          ) : repos ? (
            <>
              <RadioList
                name="githubRepo"
                searchable
                searchPlaceholder="Search repositories…"
                placeholder="Select a repository…"
                emptyMessage="No repositories found."
                maxHeightClass="max-h-[200px]"
                value={repo}
                onChange={setRepo}
                options={repos.map((r) => ({
                  value: r.fullName,
                  label: r.fullName,
                  content: (
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="text-text-primary truncate">{r.fullName}</span>
                      {r.private && <span className="text-[11px] text-text-subtle shrink-0">Private</span>}
                    </span>
                  ),
                }))}
              />
              <p className="text-xs text-text-subtle">
                Commits that mention a ticket key, like <span className="font-mono">{project.key}-12</span>, show on that ticket, and
                open pull requests show on the project page. Everyone in this project can see both.
              </p>
            </>
          ) : (
            !error && (
              <SkeletonRegion label="Loading repositories">
                <Skeleton className="h-9 w-full rounded-full" />
              </SkeletonRegion>
            )
          )}
          {error && <p className="text-sm text-destructive-text">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 px-5 py-3 border-t border-border-subtle shrink-0">
          <button
            onClick={onClose}
            className="text-sm font-medium text-text-secondary border border-border-subtle rounded-full px-4 py-1.5 hover:bg-canvas-sunken"
          >
            {needsToken ? 'Close' : 'Cancel'}
          </button>
          {!needsToken && (
            <button
              onClick={submit}
              disabled={!repo || submitting}
              className="text-sm font-medium text-on-brand bg-brand hover:bg-brand-hover rounded-full px-4 py-1.5 disabled:opacity-40"
            >
              {submitting ? 'Linking…' : 'Link repository'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
