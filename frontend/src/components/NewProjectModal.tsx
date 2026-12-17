import { useRef, useState } from 'react'
import { useAppStore } from '../store/AppStore'
import { Avatar } from './Avatar'
import { MarkdownEditor } from './MarkdownEditor'
import { formatBytes, readFileAsDataUrl } from '../lib/files'
import type { Project, User } from '../types'

function RequiredMark() {
  return <span className="text-destructive-text">*</span>
}

function FieldError({ show, message }: { show: boolean; message: string }) {
  if (!show) return null
  return <p className="text-xs text-destructive-text mt-1">{message}</p>
}

interface StagedAttachment {
  localId: string
  file: File
  title: string
  comment: string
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

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 12 12"
      fill="none"
      className={`shrink-0 text-text-subtle transition-transform ${open ? 'rotate-180' : ''}`}
    >
      <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function PersonIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" className="shrink-0">
      <circle cx="8" cy="5.2" r="2.7" stroke="currentColor" strokeWidth="1.2" />
      <path d="M3 13.5c0-2.8 2.2-4.5 5-4.5s5 1.7 5 4.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

function BullseyeIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" className="shrink-0">
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="8" cy="8" r="3.8" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="8" cy="8" r="1.2" fill="currentColor" />
    </svg>
  )
}

function NotepadIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" className="shrink-0">
      <rect x="3" y="2.5" width="10" height="12" rx="1.3" stroke="currentColor" strokeWidth="1.2" />
      <path d="M6 1.5v2M10 1.5v2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M5.3 7h5.4M5.3 9.3h5.4M5.3 11.6h3.4" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  )
}

function slugifyKey(name: string) {
  const letters = name.replace(/[^a-zA-Z ]/g, '').split(/\s+/).filter(Boolean)
  if (letters.length === 0) return ''
  if (letters.length === 1) return letters[0].slice(0, 4).toUpperCase()
  return letters
    .map((w) => w[0])
    .join('')
    .slice(0, 5)
    .toUpperCase()
}

export function NewProjectModal({ onClose, onCreated }: { onClose: () => void; onCreated: (project: Project) => void }) {
  const { addProject, addProjectAttachment, users, currentUser } = useAppStore()
  const [name, setName] = useState('')
  const [key, setKey] = useState('')
  const [keyTouched, setKeyTouched] = useState(false)
  const [purpose, setPurpose] = useState('')
  const [description, setDescription] = useState('')
  const [memberIds, setMemberIds] = useState<string[]>([])
  const [teammateSearch, setTeammateSearch] = useState('')
  const [teammatePickerOpen, setTeammatePickerOpen] = useState(false)
  const teammateInputRef = useRef<HTMLInputElement>(null)
  const [stagedAttachments, setStagedAttachments] = useState<StagedAttachment[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [touched, setTouched] = useState({ name: false, key: false })
  const [submitting, setSubmitting] = useState(false)

  // Whoever creates the project is always in it, so only other people are offered.
  const others = users.filter((u) => u.id !== currentUser.id)
  const teammateCandidates = others.filter((u) => u.name.toLowerCase().includes(teammateSearch.trim().toLowerCase()))

  function toggleTeammate(id: string) {
    setMemberIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const effectiveKey = key || slugifyKey(name)
  // The same rules the server applies.
  const nameValid = name.trim().length >= 2
  const keyValid = /^[A-Z][A-Z0-9]{1,9}$/.test(effectiveKey)

  function handleFilesSelected(fileList: FileList | null) {
    if (!fileList) return
    const additions = Array.from(fileList).map((file) => ({
      localId: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
      file,
      title: file.name,
      comment: '',
    }))
    setStagedAttachments((prev) => [...prev, ...additions])
  }

  function updateStagedAttachment(localId: string, patch: Partial<Pick<StagedAttachment, 'title' | 'comment'>>) {
    setStagedAttachments((prev) => prev.map((a) => (a.localId === localId ? { ...a, ...patch } : a)))
  }

  function removeStagedAttachment(localId: string) {
    setStagedAttachments((prev) => prev.filter((a) => a.localId !== localId))
  }

  const submit = async () => {
    setTouched({ name: true, key: true })
    if (!nameValid || !keyValid || submitting) return
    setSubmitting(true)
    try {
      const project = await addProject({
        name: name.trim(),
        key: effectiveKey,
        purpose: purpose.trim(),
        description: description.trim(),
        memberIds,
      })

      if (stagedAttachments.length > 0) {
        const results = await Promise.allSettled(
          stagedAttachments.map(async (a) => {
            const dataUrl = await readFileAsDataUrl(a.file)
            await addProjectAttachment(project.id, {
              title: a.title.trim() || a.file.name,
              comment: a.comment.trim(),
              fileName: a.file.name,
              sizeBytes: a.file.size,
              dataUrl,
            })
          }),
        )
        const failed = results.filter((r) => r.status === 'rejected').length
        if (failed > 0) {
          alert(`Project created, but ${failed} attachment${failed === 1 ? '' : 's'} failed to upload. You can add them again from the project's details page.`)
        }
      }

      onCreated(project)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to create project.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-overlay px-4">
      <div className="w-full max-w-lg bg-canvas-surface rounded-md flyout-shadow flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-5 py-3 border-b border-border-subtle shrink-0">
          <h3 className="text-base font-semibold text-text-primary">Create project</h3>
          <button onClick={onClose} className="w-8 h-8 grid place-items-center rounded hover:bg-canvas-sunken text-text-secondary">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="px-5 py-4 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-1 block">
                Project name <RequiredMark />
              </label>
              <input
                autoFocus
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  if (!keyTouched) setKey(slugifyKey(e.target.value))
                }}
                onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                placeholder="e.g. Portfolio site"
                className="w-full h-9 text-sm border border-border-subtle rounded-full px-4 focus:border-focus-ring focus:outline-none"
              />
              <FieldError show={touched.name && !nameValid} message="Give it a name of at least 2 characters." />
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-1 block">
                Key <RequiredMark />
              </label>
              <input
                value={effectiveKey}
                onChange={(e) => {
                  setKeyTouched(true)
                  setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))
                }}
                onBlur={() => setTouched((t) => ({ ...t, key: true }))}
                placeholder="KEY"
                className="w-full h-9 text-sm border border-border-subtle rounded-full px-4 uppercase focus:border-focus-ring focus:outline-none"
              />
              <FieldError show={touched.key && !keyValid} message="2 to 10 letters or digits, starting with a letter." />
            </div>
          </div>
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-1">
              <BullseyeIcon />
              Purpose
            </label>
            <input
              value={purpose}
              onChange={(e) => setPurpose(e.target.value.slice(0, 300))}
              placeholder="One sentence on why this project exists"
              className="w-full h-9 text-sm border border-border-subtle rounded-full px-4 focus:border-focus-ring focus:outline-none"
            />
          </div>
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-text-subtle mb-1">
              <NotepadIcon />
              Description
            </label>
            <MarkdownEditor value={description} onChange={setDescription} rows={3} placeholder="Add a description…" />
          </div>
          {others.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-text-subtle">
                  <PersonIcon />
                  Add teammates
                </label>
                {memberIds.map((id) => {
                  const u = others.find((o) => o.id === id)
                  if (!u) return null
                  return <SelectedChip key={id} user={u} onRemove={() => toggleTeammate(id)} />
                })}
              </div>
              <div className="relative">
                <input
                  ref={teammateInputRef}
                  value={teammateSearch}
                  onFocus={() => setTeammatePickerOpen(true)}
                  onChange={(e) => {
                    setTeammateSearch(e.target.value)
                    setTeammatePickerOpen(true)
                  }}
                  placeholder="Search people…"
                  className="w-full h-9 text-sm border border-border-subtle rounded-full pl-4 pr-9 focus:border-focus-ring focus:outline-none"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    setTeammatePickerOpen((o) => {
                      if (!o) teammateInputRef.current?.focus()
                      return !o
                    })
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-subtle hover:text-text-primary"
                >
                  <ChevronIcon open={teammatePickerOpen} />
                </button>
              </div>
              {teammatePickerOpen && (
                <div className="mt-1.5 border border-border-subtle rounded-md divide-y divide-border-subtle max-h-32 overflow-y-auto">
                  {teammateCandidates.length === 0 && (
                    <p className="px-2.5 py-2 text-sm text-text-subtle italic">No matching people.</p>
                  )}
                  {teammateCandidates.map((u) => (
                    <label key={u.id} className="flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-canvas-base cursor-pointer">
                      <input
                        type="checkbox"
                        checked={memberIds.includes(u.id)}
                        onChange={() => toggleTeammate(u.id)}
                        className="accent-brand"
                      />
                      <Avatar user={u} size={20} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-text-primary">{u.name}</span>
                        <span className="block text-[11px] text-text-subtle truncate">{u.email}</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wide text-text-subtle">Attachments</label>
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
            {stagedAttachments.length === 0 ? (
              <p className="flex items-center gap-1.5 text-sm text-text-subtle italic">
                <CloudIcon />
                No files attached.
              </p>
            ) : (
              <div className="border border-border-subtle rounded-md divide-y divide-border-subtle">
                {stagedAttachments.map((a) => (
                  <div key={a.localId} className="flex items-start gap-2.5 px-2.5 py-2.5">
                    <span className="w-8 h-8 rounded-full bg-canvas-sunken grid place-items-center shrink-0 text-text-subtle mt-0.5">
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                        <path d="M4 2.5h5l3 3V13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.2" />
                        <path d="M9 2.5V6h3" stroke="currentColor" strokeWidth="1.2" />
                      </svg>
                    </span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <input
                          value={a.title}
                          onChange={(e) => updateStagedAttachment(a.localId, { title: e.target.value })}
                          placeholder="Title"
                          className="flex-1 h-8 text-sm border border-border-subtle rounded-full px-3.5 focus:border-focus-ring focus:outline-none"
                        />
                        <span className="text-[11px] text-text-subtle shrink-0">{formatBytes(a.file.size)}</span>
                      </div>
                      <input
                        value={a.comment}
                        onChange={(e) => updateStagedAttachment(a.localId, { comment: e.target.value })}
                        placeholder="Comment (optional)"
                        className="w-full h-8 text-sm border border-border-subtle rounded-full px-3.5 focus:border-focus-ring focus:outline-none"
                      />
                      <p className="text-[11px] text-text-subtle truncate px-0.5" title={a.file.name}>
                        {a.file.name}
                      </p>
                    </div>
                    <button
                      onClick={() => removeStagedAttachment(a.localId)}
                      className="w-7 h-7 rounded-full grid place-items-center text-destructive-text hover:bg-destructive-bg shrink-0"
                      title="Remove"
                    >
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                        <path d="M3 4h10M6.5 4V3a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v1M6 7v5M10 7v5M4.5 4l.6 8.5a1 1 0 0 0 1 .93h3.8a1 1 0 0 0 1-.93L11.5 4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-border-subtle shrink-0">
          <button
            onClick={onClose}
            className="text-sm font-medium text-destructive-text border-2 border-destructive-text rounded-full px-4 py-1 hover:bg-destructive-bg transition-colors"
          >
            Cancel
          </button>
          <button
            disabled={!nameValid || !keyValid || submitting}
            onClick={submit}
            className="text-sm font-medium bg-brand text-on-brand border-2 border-transparent rounded-full px-4 py-1 disabled:opacity-40 hover:bg-brand-hover"
          >
            {submitting ? 'Creating…' : 'Create project'}
          </button>
        </div>
      </div>
    </div>
  )
}

function SelectedChip({ user, onRemove }: { user: User; onRemove: () => void }) {
  return (
    <span className="flex items-center gap-1 rounded-full border border-brand bg-brand/10 text-brand text-xs font-medium pl-1 pr-2 py-0.5">
      <Avatar user={user} size={16} />
      {user.name}
      <button onClick={onRemove} className="hover:text-brand-hover" title={`Remove ${user.name}`}>
        ×
      </button>
    </span>
  )
}
