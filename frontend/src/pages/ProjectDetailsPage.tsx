import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'
import { AvatarStack } from '../components/Avatar'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { AddMemberModal } from '../components/AddMemberModal'
import { GitHubIcon } from '../components/GitHubIcon'
import { LinkGithubRepoModal } from '../components/LinkGithubRepoModal'
import { MarkdownEditor } from '../components/MarkdownEditor'
import { FilePreviewModal } from '../components/FilePreviewModal'
import { canPreviewFile } from '../lib/filePreview'
import { projectAttachmentsApi, projectsApi, type GitHubPullRequest } from '../lib/api'
import { downloadFile, formatBytes, readFileAsDataUrl } from '../lib/files'
import { renderLightMarkdown } from '../lib/markdown'
import { IconArchive, IconReopen } from '../components/ActionIcons'
import { Pagination } from '../components/Pagination'
import { KpiCard } from '../components/KpiCard'
import { ListSkeleton, Skeleton } from '../components/Skeleton'
import { usePagination } from '../hooks/usePagination'
import { buildFinalStageIds, completionPercent, isWorkItem } from '../lib/reports'
import type { ProjectAttachment } from '../types'

interface PendingAttachment {
  localId: string
  file: File
  title: string
  comment: string
}

function EditToggle({ editing, onClick }: { editing: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1 text-[11px] font-medium text-brand hover:underline shrink-0">
      {!editing && (
        <svg width="11" height="11" viewBox="0 0 16 16" fill="none">
          <path d="M11.5 2.5a1.4 1.4 0 0 1 2 2L5 13l-3 1 1-3 8.5-8.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      )}
      {editing ? 'Done' : 'Edit'}
    </button>
  )
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function daysBetween(from: number, to: number) {
  return Math.round((to - from) / 86400000)
}

function FileIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
      <path d="M4 2.5h5l3 3V13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.2" />
      <path d="M9 2.5V6h3" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  )
}

function CloudIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="shrink-0">
      <path
        d="M4.8 11.5a2.8 2.8 0 0 1-.3-5.58 3.4 3.4 0 0 1 6.53-1.37A2.6 2.6 0 0 1 11.8 9.7a2.6 2.6 0 0 1-.3 1.8H4.8Z"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function EyeIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <circle cx="8" cy="8" r="2" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
      <path d="M8 2v8M5 7l3 3 3-3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 13h10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

function DetailRow({ icon, label, children }: { icon: 'team' | 'status' | 'key' | 'github' | 'release'; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 py-2 border-b border-border-subtle last:border-b-0">
      <span className="w-6 h-6 rounded bg-canvas-sunken text-brand grid place-items-center shrink-0 mt-0.5">
        <DetailIconGlyph icon={icon} />
      </span>
      <div className="min-w-0 flex-1 flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs text-text-subtle shrink-0">{label}</span>
        <span className="text-sm text-text-primary font-medium min-w-0 flex items-center gap-1.5 flex-wrap justify-end">
          {children}
        </span>
      </div>
    </div>
  )
}

function DetailIconGlyph({ icon }: { icon: 'team' | 'status' | 'key' | 'github' | 'release' }) {
  if (icon === 'team') {
    return (
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
        <circle cx="6" cy="5.5" r="2.2" stroke="currentColor" strokeWidth="1.3" />
        <path d="M2 14c.4-2.2 1.9-3.5 4-3.5s3.6 1.3 4 3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="12" cy="6.2" r="1.7" stroke="currentColor" strokeWidth="1.2" />
      </svg>
    )
  }
  if (icon === 'status') {
    return (
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
        <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.3" />
        <path d="M8 5v3.5l2.2 1.3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    )
  }
  if (icon === 'key') {
    return (
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
        <circle cx="5.5" cy="10.5" r="2.7" stroke="currentColor" strokeWidth="1.3" />
        <path d="M7.5 8.5 13 3M11 5l1.5 1.5M9 7l1.3 1.3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (icon === 'github') return <GitHubIcon size={13} />
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
      <rect x="2.5" y="3.5" width="11" height="10" rx="1.3" stroke="currentColor" strokeWidth="1.2" />
      <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

export function ProjectDetailsPage() {
  const {
    getProjectBySlug,
    getProjectPath,
    users,
    tickets,
    stages,
    projectAttachments,
    getUser,
    updateProjectDetails,
    setProjectStatus,
    addProjectAttachment,
    removeProjectAttachment,
    addProjectMember,
    unlinkProjectGithub,
  } = useAppStore()
  const { projectSlug } = useParams()
  const navigate = useNavigate()

  const project = projectSlug ? getProjectBySlug(projectSlug) : undefined

  const [now] = useState(() => Date.now())
  const [editingPurpose, setEditingPurpose] = useState(false)
  const [purposeDraft, setPurposeDraft] = useState('')
  const [editingDesc, setEditingDesc] = useState(false)
  const [descDraft, setDescDraft] = useState('')
  const [pending, setPending] = useState<PendingAttachment[]>([])
  const [uploadingId, setUploadingId] = useState<string | null>(null)
  const [previewing, setPreviewing] = useState<ProjectAttachment | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [addingMember, setAddingMember] = useState(false)
  const [confirmAction, setConfirmAction] = useState<{
    title: string
    message?: string
    danger?: boolean
    confirmLabel: string
    onConfirm: () => void
  } | null>(null)
  const [openPrs, setOpenPrs] = useState<GitHubPullRequest[]>([])
  const [prsLoading, setPrsLoading] = useState(false)
  const [prsError, setPrsError] = useState<string | null>(null)
  const [linkingGithub, setLinkingGithub] = useState(false)

  const projectId = project?.id
  const githubRepo = project?.githubRepo ?? null

  useEffect(() => {
    if (!projectId || !githubRepo) {
      setOpenPrs([])
      setPrsError(null)
      return
    }
    let cancelled = false
    setPrsLoading(true)
    setPrsError(null)
    projectsApi
      .openPulls(projectId)
      .then((prs) => {
        if (!cancelled) setOpenPrs(prs)
      })
      .catch((err) => {
        if (!cancelled) setPrsError(err instanceof Error ? err.message : 'Failed to load pull requests.')
      })
      .finally(() => {
        if (!cancelled) setPrsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [projectId, githubRepo])

  const attachmentsForPaging = projectAttachments
    .filter((a) => a.projectId === projectId)
    .sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt))
  const attachmentsPage = usePagination(attachmentsForPaging)
  const openPrsPage = usePagination(openPrs)

  if (!project) {
    return (
      <div className="h-full grid place-items-center">
        <div className="text-center">
          <p className="text-text-secondary mb-3">Project not found or you don't have access.</p>
          <Link to="/" className="text-brand font-medium text-sm">
            Back to projects
          </Link>
        </div>
      </div>
    )
  }

  const members = users
    .filter((u) => project.memberIds.includes(u.id))
    .sort((a, b) => a.name.localeCompare(b.name))
  const attachments = attachmentsForPaging
  const memberCandidates = users.filter((u) => !project.memberIds.includes(u.id))

  const projectTickets = tickets.filter((t) => t.projectId === project.id)
  // "Done" is the last stage of a ticket's own board: tasks sit on their
  // story's board, so the project's own last stage alone would miss them.
  const finalStageIds = buildFinalStageIds(stages.filter((s) => s.projectId === project.id))
  const pendingTicketCount = projectTickets.filter((t) => isWorkItem(t) && !finalStageIds.has(t.stageId)).length
  const completionPct = completionPercent(projectTickets, finalStageIds)
  const nextRelease = projectTickets
    .filter((t) => t.type === 'release' && t.dueDate && new Date(t.dueDate).getTime() >= now)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))[0]
  const daysToNextRelease = nextRelease ? Math.max(0, daysBetween(now, new Date(nextRelease.dueDate!).getTime())) : null
  const repoUrl = githubRepo && `https://github.com/${githubRepo}`

  function confirmUnlink() {
    setConfirmAction({
      title: `Unlink ${githubRepo}?`,
      message: 'Its commits and pull requests stop showing here. Nothing changes on GitHub.',
      confirmLabel: 'Unlink',
      onConfirm: () => {
        setConfirmAction(null)
        unlinkProjectGithub(project!.id).catch((err) =>
          alert(err instanceof Error ? err.message : "The repository couldn't be unlinked."),
        )
      },
    })
  }

  function handleFilesSelected(fileList: FileList | null) {
    if (!fileList) return
    const additions = Array.from(fileList).map((file) => ({
      localId: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
      file,
      title: file.name,
      comment: '',
    }))
    setPending((prev) => [...prev, ...additions])
  }

  function updatePending(localId: string, patch: Partial<Pick<PendingAttachment, 'title' | 'comment'>>) {
    setPending((prev) => prev.map((p) => (p.localId === localId ? { ...p, ...patch } : p)))
  }

  async function uploadPending(item: PendingAttachment) {
    setUploadingId(item.localId)
    try {
      const dataUrl = await readFileAsDataUrl(item.file)
      await addProjectAttachment(project!.id, {
        title: item.title.trim() || item.file.name,
        comment: item.comment.trim(),
        fileName: item.file.name,
        sizeBytes: item.file.size,
        dataUrl,
      })
      setPending((prev) => prev.filter((p) => p.localId !== item.localId))
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to upload attachment.')
    } finally {
      setUploadingId(null)
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 py-4 sm:px-8 sm:py-5">
        <div className="relative overflow-hidden bg-canvas-surface border border-border-subtle rounded-md card-shadow p-5 sm:p-6 mb-5">
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex items-center gap-3">
              <button
                onClick={() => navigate(-1)}
                title="Back to Projects"
                className="w-8 h-8 shrink-0 grid place-items-center rounded text-text-secondary hover:text-brand hover:bg-canvas-sunken transition-colors"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M13 8H3M7 4L3 8l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <div className="w-14 h-14 rounded-md bg-brand/10 text-brand grid place-items-center shrink-0 font-bold text-xl">
                {project.key.slice(0, 2)}
              </div>
              <div className="min-w-0">
                {project.status === 'archived' ? (
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wide text-status-done-text bg-status-done-bg rounded-full px-2.5 py-1 mb-1">
                    Archived
                  </span>
                ) : (
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wide text-highlight bg-highlight/10 rounded-full px-2.5 py-1 mb-1">
                    Active
                  </span>
                )}
                <h1 className="text-2xl font-bold text-text-primary leading-tight">{project.name}</h1>
                <div className="flex items-center gap-2 flex-wrap mt-1 text-sm text-text-secondary">
                  <span className="font-mono text-xs text-text-subtle">{project.key}</span>
                  {repoUrl && (
                    <a
                      href={repoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                    >
                      <GitHubIcon size={12} />
                      Open on GitHub
                    </a>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  if (project.status === 'archived') {
                    setProjectStatus(project.id, 'active')
                  } else {
                    setConfirmAction({
                      title: `Archive ${project.name}?`,
                      message: 'It will move out of the active sidebar list.',
                      danger: true,
                      confirmLabel: 'Archive',
                      onConfirm: () => {
                        setProjectStatus(project.id, 'archived')
                        setConfirmAction(null)
                      },
                    })
                  }
                }}
                className={`flex items-center gap-1.5 text-sm font-medium border rounded-full px-4 py-2 bg-canvas-surface ${
                  project.status === 'archived'
                    ? 'text-text-secondary border-border-subtle hover:border-brand hover:text-brand'
                    : 'text-destructive-text border-border-subtle hover:border-destructive-text'
                }`}
              >
                {project.status === 'archived' ? <IconReopen /> : <IconArchive />}
                {project.status === 'archived' ? 'Reopen project' : 'Archive'}
              </button>
              <button
                onClick={() => navigate(getProjectPath(project.id, '/board'))}
                className="flex items-center gap-1.5 bg-brand hover:bg-brand-hover text-on-brand text-sm font-medium rounded-full px-4 py-2"
              >
                Go to board
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 mb-1">
          <KpiCard
            layout="inline"
            label="Members"
            value={members.length}
            icon="members"
            to={getProjectPath(project.id, '/members')}
            hint="See everyone on this project"
          />
          <KpiCard
            layout="inline"
            label="Pending tickets"
            value={pendingTicketCount}
            icon="ticket"
            to={getProjectPath(project.id, '/board?status=pending&type=all')}
            hint="See the tickets still to be finished"
          />
          <KpiCard
            layout="inline"
            label="Completion"
            value={`${completionPct}%`}
            icon="trend"
            progress={completionPct}
            to={getProjectPath(project.id, '/board?status=done&type=all')}
            hint="See every finished ticket"
          />
          <KpiCard
            layout="inline"
            label="Days to next release"
            value={daysToNextRelease ?? '—'}
            icon="calendar"
            tone="orange"
            to={nextRelease ? getProjectPath(project.id, `/board?release=${nextRelease.id}`) : undefined}
            hint={nextRelease ? `See the board for ${nextRelease.title}` : undefined}
          />
          {repoUrl && (
            <KpiCard
              layout="inline"
              label="Open pull requests"
              value={openPrs.length}
              loading={prsLoading}
              icon="github"
              href={`${repoUrl}/pulls`}
              hint="See pull requests on GitHub"
            />
          )}
        </div>

        {addingMember && (
          <AddMemberModal
            candidates={memberCandidates}
            onAdd={(userId) => addProjectMember(project.id, userId)}
            onClose={() => setAddingMember(false)}
          />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mt-5">
        <div className="lg:col-span-2 min-w-0">
        {repoUrl && (
          <div className="mb-6 max-w-2xl bg-canvas-surface border border-border-subtle rounded-md card-shadow p-4">
            <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-1.5">
              Open pull requests {prsLoading ? <Skeleton className="ml-1 inline-block h-3 w-5 align-middle" /> : `(${openPrs.length})`}
            </div>
            {prsLoading ? (
              <ListSkeleton rows={3} label="Loading pull requests" />
            ) : prsError ? (
              <p className="text-sm text-destructive-text">{prsError}</p>
            ) : openPrs.length === 0 ? (
              <p className="text-sm text-text-subtle italic">No open pull requests.</p>
            ) : (
              <div className="border border-border-subtle rounded-md divide-y divide-border-subtle">
                {openPrsPage.pageItems.map((pr) => (
                  <a
                    key={pr.number}
                    href={pr.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-start gap-2.5 px-2.5 py-2.5 hover:bg-canvas-base"
                  >
                    <span className="text-brand mt-0.5 shrink-0">
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
                        <path d="M7.177 3.073 9.573.677A.25.25 0 0 1 10 .854v4.792a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm-2.25.75a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25ZM11.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm1.5.75a2.25 2.25 0 1 1-3 2.122v5.256a2.251 2.251 0 1 1 1.5 0V5.372a2.25 2.25 0 0 1 1.5-2.122Z" />
                      </svg>
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-medium text-text-primary truncate">{pr.title}</span>
                        {pr.draft && (
                          <span className="text-[10px] font-bold uppercase tracking-wide text-text-subtle bg-canvas-sunken rounded px-1.5 py-0.5">
                            Draft
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-text-subtle mt-0.5">
                        #{pr.number}
                        {pr.author ? ` · ${pr.author}` : ''}
                        {pr.headRef && pr.baseRef ? ` · ${pr.headRef} → ${pr.baseRef}` : ''}
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            )}
            <Pagination page={openPrsPage.page} pageCount={openPrsPage.pageCount} onChange={openPrsPage.setPage} />
          </div>
        )}

        <div className="mb-6 bg-canvas-surface border border-border-subtle rounded-md card-shadow p-4">
          <div className="flex items-center justify-between mb-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle">Purpose</div>
            <EditToggle
              editing={editingPurpose}
              onClick={() => {
                if (!editingPurpose) setPurposeDraft(project.purpose ?? '')
                setEditingPurpose((v) => !v)
              }}
            />
          </div>
          {editingPurpose ? (
            <input
              autoFocus
              value={purposeDraft}
              onChange={(e) => setPurposeDraft(e.target.value.slice(0, 300))}
              onBlur={() => {
                setEditingPurpose(false)
                if (purposeDraft !== (project.purpose ?? '')) updateProjectDetails(project.id, { purpose: purposeDraft })
              }}
              className="w-full text-sm border border-focus-ring rounded px-2.5 py-2"
            />
          ) : (
            <p
              onClick={() => {
                setPurposeDraft(project.purpose ?? '')
                setEditingPurpose(true)
              }}
              className={`text-base font-medium border-l-2 border-brand pl-3 py-0.5 rounded-r cursor-text hover:bg-canvas-base ${project.purpose ? 'text-text-primary' : 'text-text-subtle italic font-normal'}`}
            >
              {project.purpose || 'Add a purpose…'}
            </p>
          )}
        </div>

        <div className="mb-6 bg-canvas-surface border border-border-subtle rounded-md card-shadow p-4">
          <div className="flex items-center justify-between mb-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle">Description</div>
            <EditToggle
              editing={editingDesc}
              onClick={() => {
                if (!editingDesc) setDescDraft(project.description ?? '')
                setEditingDesc((v) => !v)
              }}
            />
          </div>
          {editingDesc ? (
            <MarkdownEditor
              autoFocus
              rows={5}
              value={descDraft}
              onChange={setDescDraft}
              onBlur={() => {
                setEditingDesc(false)
                if (descDraft !== (project.description ?? '')) updateProjectDetails(project.id, { description: descDraft })
              }}
            />
          ) : project.description ? (
            <div
              onClick={() => {
                setDescDraft(project.description ?? '')
                setEditingDesc(true)
              }}
              className="text-sm text-text-primary rounded px-2 -mx-2 py-1 cursor-text hover:bg-canvas-base"
              dangerouslySetInnerHTML={{ __html: renderLightMarkdown(project.description) }}
            />
          ) : (
            <p
              onClick={() => {
                setDescDraft('')
                setEditingDesc(true)
              }}
              className="text-sm text-text-subtle italic rounded px-2 -mx-2 py-1 cursor-text hover:bg-canvas-base"
            >
              Add a description…
            </p>
          )}
        </div>

        <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow p-4">
          <div className="flex items-center justify-between mb-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle">
              Attachments ({attachments.length})
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="text-xs font-medium text-brand hover:underline"
            >
              + Add files
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFilesSelected(e.target.files)
                e.target.value = ''
              }}
            />
          </div>

          {attachments.length === 0 && pending.length === 0 && (
            <p className="flex items-center gap-1.5 text-sm text-text-subtle italic">
              <CloudIcon />
              No files attached.
            </p>
          )}

          {attachments.length > 0 && (
            <div className="border border-border-subtle rounded-md divide-y divide-border-subtle mb-2">
              {attachmentsPage.pageItems.map((a) => {
                const uploader = getUser(a.uploadedById)
                return (
                  <div key={a.id} className="flex items-start gap-2 px-2.5 py-2 text-sm">
                    <span className="w-7 h-7 rounded bg-canvas-sunken grid place-items-center shrink-0 text-text-subtle mt-0.5">
                      <FileIcon />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setPreviewing(a)}
                          className="font-medium text-text-primary truncate text-left hover:text-brand hover:underline"
                        >
                          {a.title}
                        </button>
                        <span className="text-xs text-text-subtle shrink-0">{formatBytes(a.sizeBytes)}</span>
                      </div>
                      {a.comment && <p className="text-xs text-text-secondary mt-0.5">{a.comment}</p>}
                      <p className="text-[11px] text-text-subtle mt-0.5">
                        {a.fileName} · {uploader?.name ?? 'Unknown'} · {formatDate(a.uploadedAt)}
                      </p>
                    </div>
                    {canPreviewFile(a.fileName) && (
                      <button
                        type="button"
                        onClick={() => setPreviewing(a)}
                        className="text-brand hover:text-brand-hover shrink-0 mt-0.5"
                        title={`Preview ${a.fileName}`}
                      >
                        <EyeIcon />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => downloadFile(async () => (await projectAttachmentsApi.get(a.id)).dataUrl, a.fileName)}
                      className="text-brand hover:text-brand-hover shrink-0 mt-0.5"
                      title={`Download ${a.fileName}`}
                    >
                      <DownloadIcon />
                    </button>
                    <button
                      onClick={() => removeProjectAttachment(a.id)}
                      className="text-destructive-text hover:text-destructive-text/70 shrink-0 mt-0.5"
                      title="Remove attachment"
                    >
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                        <path
                          d="M3 4h10M6.5 4V3a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v1M6 7v5M10 7v5M4.5 4l.6 8.5a1 1 0 0 0 1 .93h3.8a1 1 0 0 0 1-.93L11.5 4"
                          stroke="currentColor"
                          strokeWidth="1.2"
                          strokeLinecap="round"
                        />
                      </svg>
                    </button>
                  </div>
                )
              })}
            </div>
          )}
          {attachments.length > 0 && (
            <Pagination page={attachmentsPage.page} pageCount={attachmentsPage.pageCount} onChange={attachmentsPage.setPage} />
          )}

          {pending.length > 0 && (
            <div className="border border-dashed border-border-bold rounded-md divide-y divide-border-subtle">
              {pending.map((p) => (
                <div key={p.localId} className="flex items-start gap-2.5 px-2.5 py-2.5">
                  <span className="w-8 h-8 rounded-full bg-canvas-sunken grid place-items-center shrink-0 text-text-subtle mt-0.5">
                    <FileIcon />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <input
                        value={p.title}
                        onChange={(e) => updatePending(p.localId, { title: e.target.value })}
                        placeholder="Title"
                        className="flex-1 h-8 text-sm border border-border-subtle rounded-full px-3.5 focus:border-focus-ring focus:outline-none"
                      />
                      <span className="text-[11px] text-text-subtle shrink-0">{formatBytes(p.file.size)}</span>
                    </div>
                    <input
                      value={p.comment}
                      onChange={(e) => updatePending(p.localId, { comment: e.target.value })}
                      placeholder="Comment (optional)"
                      className="w-full h-8 text-sm border border-border-subtle rounded-full px-3.5 focus:border-focus-ring focus:outline-none"
                    />
                    <p className="text-[11px] text-text-subtle truncate px-0.5" title={p.file.name}>
                      {p.file.name}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <button
                      onClick={() => uploadPending(p)}
                      disabled={uploadingId === p.localId}
                      className="text-xs font-medium bg-brand text-on-brand rounded-full px-3 h-7 disabled:opacity-40"
                    >
                      {uploadingId === p.localId ? 'Uploading…' : 'Add'}
                    </button>
                    <button
                      onClick={() => setPending((prev) => prev.filter((x) => x.localId !== p.localId))}
                      className="text-[11px] text-text-subtle hover:text-destructive-text"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        </div>

        <aside className="space-y-5 min-w-0">
          <div className="bg-canvas-surface border border-border-subtle rounded-md card-shadow p-4">
            <div className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-1">Project Details</div>
            <DetailRow icon="team" label="Members">
              <AvatarStack userList={members} size={20} />
              <span className="text-xs text-text-subtle font-normal">{members.length}</span>
            </DetailRow>
            <DetailRow icon="status" label="Status">
              {project.status === 'archived' ? (
                <span className="text-[10px] font-bold uppercase tracking-wide text-status-done-text bg-status-done-bg rounded-full px-2.5 py-1">
                  Archived
                </span>
              ) : (
                <span className="text-[10px] font-bold uppercase tracking-wide text-highlight bg-highlight/10 rounded-full px-2.5 py-1">
                  Active
                </span>
              )}
            </DetailRow>
            <DetailRow icon="key" label="Project Key">
              <span className="font-mono text-xs">{project.key}</span>
            </DetailRow>
            <DetailRow icon="github" label="GitHub">
              {repoUrl ? (
                <>
                  <a href={repoUrl} target="_blank" rel="noreferrer" className="text-brand hover:underline break-all text-right">
                    {githubRepo}
                  </a>
                  <button onClick={confirmUnlink} className="text-xs text-text-subtle hover:text-destructive-text hover:underline">
                    Unlink
                  </button>
                </>
              ) : (
                <button onClick={() => setLinkingGithub(true)} className="text-xs text-brand hover:underline">
                  + Link repository
                </button>
              )}
            </DetailRow>
            <DetailRow icon="release" label="Next Release">
              {nextRelease ? `${nextRelease.title} · ${formatDate(nextRelease.dueDate!)}` : <span className="text-text-subtle font-normal">None scheduled</span>}
            </DetailRow>
            <button
              onClick={() => setAddingMember(true)}
              className="mt-3 w-full text-center text-xs font-medium text-brand border border-dashed border-border-bold hover:border-brand rounded-full py-1.5"
            >
              + Add member
            </button>
          </div>
        </aside>
        </div>
      </div>
      {previewing && (
        <FilePreviewModal
          title={previewing.title}
          fileName={previewing.fileName}
          sizeBytes={previewing.sizeBytes}
          loadDataUrl={async () => (await projectAttachmentsApi.get(previewing.id)).dataUrl}
          onClose={() => setPreviewing(null)}
        />
      )}
      {confirmAction && (
        <ConfirmDialog
          title={confirmAction.title}
          message={confirmAction.message}
          danger={confirmAction.danger}
          confirmLabel={confirmAction.confirmLabel}
          onConfirm={confirmAction.onConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}
      {linkingGithub && (
        <LinkGithubRepoModal project={project} onClose={() => setLinkingGithub(false)} />
      )}
    </div>
  )
}
