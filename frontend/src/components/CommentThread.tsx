import { useState, type ReactNode } from 'react'
import { useAppStore } from '../store/AppStore'
import { Avatar } from './Avatar'
import { MarkdownEditor } from './MarkdownEditor'
import { renderLightMarkdown } from '../lib/markdown'
import type { Comment, User } from '../types'

/** How many reply levels get their own indent; deeper replies line up with the last one. */
const MAX_INDENT_DEPTH = 5

/** The quick reactions; the backend accepts exactly these. */
const REACTION_EMOJIS = ['👍', '❤️', '😆', '😮']

const SUBMIT_SHORTCUT =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ + Enter' : 'Ctrl + Enter'

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function relativeTime(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.round(hrs / 24)
  if (days < 30) return `${days}d ago`
  return formatDate(iso)
}

function ReplyArrowIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M6.5 3.5 2.5 7.5l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2.5 7.5h6.5a4.5 4.5 0 0 1 4.5 4.5v.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function PencilIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M11.5 2.5a1.4 1.4 0 0 1 2 2L5 13l-3 1 1-3 8.5-8.5Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  )
}

/** A primary button that also says its keyboard shortcut when hovered. */
function SubmitButton({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
  return (
    // The hint hangs off this wrapper so it still shows while the button is disabled.
    <span className="group/submit relative inline-flex">
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-keyshortcuts="Control+Enter Meta+Enter"
        className="text-xs font-medium bg-brand text-on-brand rounded-full px-4 py-1.5 disabled:opacity-40 hover:bg-brand-hover"
      >
        {label}
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full right-0 z-20 mb-1.5 whitespace-nowrap rounded-md bg-tooltip px-2 py-1 text-[11px] font-medium text-on-tooltip opacity-0 shadow transition-opacity group-hover/submit:opacity-100"
      >
        {SUBMIT_SHORTCUT}
      </span>
    </span>
  )
}

function CommentBody({
  comment,
  onReply,
  mentionUsers,
  small,
}: {
  comment: Comment
  onReply: () => void
  mentionUsers: User[]
  small?: boolean
}) {
  const { currentUser, getUser, toggleReaction, editComment } = useAppStore()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const author = getUser(comment.authorId)
  const isAuthor = comment.authorId === currentUser.id
  // One reaction per person: once you've reacted, the picker stays away until you take it back.
  const myReaction = comment.reactions.find((r) => r.userIds.includes(currentUser.id))?.emoji ?? null
  const canReact = myReaction === null
  const showToolbar = !editing && (canReact || isAuthor)
  const names = (ids: string[]) =>
    ids.map((id) => (id === currentUser.id ? 'You' : getUser(id)?.name ?? 'Someone')).join(', ')

  function startEditing() {
    setDraft(comment.text)
    setError(null)
    setEditing(true)
  }

  async function save() {
    const text = draft.trim()
    if (!text || saving) return
    setSaving(true)
    setError(null)
    try {
      await editComment(comment.id, text)
      setEditing(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your changes.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex gap-2">
      <Avatar user={author} size={small ? 22 : 28} />
      <div className="min-w-0 flex-1">
        {editing ? (
          <div
            onKeyDown={(e) => {
              // Esc drops the edit, not the whole ticket.
              if (e.key === 'Escape') {
                e.stopPropagation()
                setEditing(false)
              }
            }}
          >
            <MarkdownEditor autoFocus value={draft} onChange={setDraft} rows={2} mentionUsers={mentionUsers} onSubmit={save} />
            <div className="flex items-center justify-end gap-1.5 mt-1.5">
              {error && <p className="mr-auto text-xs text-destructive-text">{error}</p>}
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="text-xs font-medium text-text-secondary px-3 py-1.5 hover:text-text-primary"
              >
                Cancel
              </button>
              <SubmitButton label={saving ? 'Saving…' : 'Save'} disabled={!draft.trim() || saving} onClick={save} />
            </div>
          </div>
        ) : (
          // Hovering (or focusing) the comment brings up its action bar, pinned to its top edge.
          <div tabIndex={0} className="group/comment relative rounded-md bg-canvas-base px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">
            <div className="flex items-baseline gap-2 mb-0.5 pr-2">
              <span className="text-sm font-medium text-text-primary">{author?.name ?? 'Unknown'}</span>
              <span className="text-[11px] text-text-subtle" title={new Date(comment.createdAt).toLocaleString()}>
                {relativeTime(comment.createdAt)}
              </span>
              {comment.editedAt && (
                <span className="text-[11px] text-text-subtle" title={`Edited ${new Date(comment.editedAt).toLocaleString()}`}>
                  · edited
                </span>
              )}
            </div>
            {comment.format === 'markdown' ? (
              <p
                className="text-sm text-text-primary break-words"
                dangerouslySetInnerHTML={{ __html: renderLightMarkdown(comment.text) }}
              />
            ) : (
              <p className="text-sm text-text-primary whitespace-pre-wrap break-words">{comment.text}</p>
            )}
            {showToolbar && (
              <div
                role="toolbar"
                aria-label="Comment actions"
                className="invisible absolute -top-4 right-2 z-10 flex items-center gap-0.5 rounded-full border border-border-subtle bg-canvas-surface px-1 py-0.5 opacity-0 shadow-md transition-opacity duration-100 group-hover/comment:visible group-hover/comment:opacity-100 group-focus-within/comment:visible group-focus-within/comment:opacity-100"
              >
                {canReact &&
                  REACTION_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => toggleReaction(comment.id, emoji)}
                      aria-label={`React with ${emoji}`}
                      className="grid h-7 w-7 place-items-center rounded-full text-[17px] leading-none transition-transform hover:scale-125 hover:bg-canvas-base"
                    >
                      {emoji}
                    </button>
                  ))}
                {canReact && isAuthor && <span className="mx-1 h-5 w-px bg-border-subtle" aria-hidden="true" />}
                {isAuthor && (
                  <button
                    type="button"
                    onClick={startEditing}
                    title="Edit comment"
                    aria-label="Edit comment"
                    className="grid h-7 w-7 place-items-center rounded-full text-text-secondary hover:bg-canvas-base hover:text-brand"
                  >
                    <PencilIcon />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {!editing && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {comment.reactions.map((r) => {
              const mine = r.emoji === myReaction
              const chip = (
                <>
                  <span className="text-sm leading-none">{r.emoji}</span>
                  {r.userIds.length}
                </>
              )
              const base = 'flex h-6 items-center gap-1 rounded-full border px-2 text-xs transition-colors'
              if (mine) {
                return (
                  <button
                    key={r.emoji}
                    type="button"
                    onClick={() => toggleReaction(comment.id, r.emoji)}
                    title={`${names(r.userIds)} reacted with ${r.emoji} · click to remove yours`}
                    aria-pressed
                    className={`${base} border-brand bg-brand/10 font-semibold text-brand hover:bg-brand/15`}
                  >
                    {chip}
                  </button>
                )
              }
              // Someone else's reaction: joining it counts as your one reaction.
              if (canReact && REACTION_EMOJIS.includes(r.emoji)) {
                return (
                  <button
                    key={r.emoji}
                    type="button"
                    onClick={() => toggleReaction(comment.id, r.emoji)}
                    title={`${names(r.userIds)} reacted with ${r.emoji}`}
                    aria-pressed={false}
                    className={`${base} border-border-subtle bg-canvas-surface text-text-secondary hover:border-brand/50`}
                  >
                    {chip}
                  </button>
                )
              }
              return (
                <span key={r.emoji} title={`${names(r.userIds)} reacted with ${r.emoji}`} className={`${base} border-border-subtle bg-canvas-surface text-text-secondary`}>
                  {chip}
                </span>
              )
            })}
            <button
              type="button"
              onClick={onReply}
              className="flex items-center gap-1 px-1 text-xs font-medium text-text-secondary hover:text-brand"
            >
              <ReplyArrowIcon />
              Reply
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/** A ticket's comments: a composer, then each comment (newest first) with its replies nested underneath (oldest first). */
export function CommentThread({
  ticketId,
  mentionUsers,
  rows = 2,
}: {
  ticketId: string
  mentionUsers: User[]
  rows?: number
}) {
  const { comments, currentUser, addComment } = useAppStore()
  const [text, setText] = useState('')
  const [replyingTo, setReplyingTo] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')

  const ticketComments = comments.filter((c) => c.ticketId === ticketId)
  const ids = new Set(ticketComments.map((c) => c.id))
  // A reply whose parent isn't loaded is shown as a comment of its own rather than lost.
  const topLevel = ticketComments
    .filter((c) => !c.parentId || !ids.has(c.parentId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const repliesTo = (parentId: string) =>
    ticketComments.filter((c) => c.parentId === parentId).sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  function post() {
    if (!text.trim()) return
    addComment(ticketId, text.trim(), 'markdown')
    setText('')
  }

  function startReply(commentId: string) {
    if (replyingTo !== commentId) setReplyText('')
    setReplyingTo(commentId)
  }

  function submitReply(parentId: string) {
    if (!replyText.trim()) return
    addComment(ticketId, replyText.trim(), 'markdown', parentId)
    setReplyText('')
    setReplyingTo(null)
  }

  // A comment, then its replies (and the reply box, if open) one step further
  // in — so a reply to a reply sits under the reply it answers.
  function renderThread(comment: Comment, depth: number): ReactNode {
    const replies = repliesTo(comment.id)
    const replying = replyingTo === comment.id
    // Past a few levels the indent stops growing, so deep threads stay readable in the side panel.
    const indent =
      depth < MAX_INDENT_DEPTH
        ? `${depth === 0 ? 'ml-[14px] pl-[22px]' : 'ml-[11px] pl-[19px]'} border-l-2 border-canvas-sunken`
        : ''
    return (
      <div key={comment.id}>
        <CommentBody comment={comment} small={depth > 0} mentionUsers={mentionUsers} onReply={() => startReply(comment.id)} />
        {(replies.length > 0 || replying) && (
          <div className={`mt-3 space-y-4 ${indent}`}>
            {replies.map((r) => renderThread(r, depth + 1))}
            {replying && (
              <div className="flex gap-2">
                <Avatar user={currentUser} size={22} />
                <div
                  className="flex-1 min-w-0"
                  onKeyDown={(e) => {
                    // Esc closes the reply box, not the whole ticket.
                    if (e.key === 'Escape') {
                      e.stopPropagation()
                      setReplyingTo(null)
                    }
                  }}
                >
                  <MarkdownEditor
                    autoFocus
                    value={replyText}
                    onChange={setReplyText}
                    placeholder="Write a reply… Type @ to mention someone"
                    rows={2}
                    mentionUsers={mentionUsers}
                    onSubmit={() => submitReply(comment.id)}
                  />
                  <div className="flex justify-end gap-1.5 mt-1.5">
                    <button
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      className="text-xs font-medium text-text-secondary px-3 py-1.5 hover:text-text-primary"
                    >
                      Cancel
                    </button>
                    <SubmitButton label="Reply" disabled={!replyText.trim()} onClick={() => submitReply(comment.id)} />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <div className="flex gap-2 mb-5">
        <Avatar user={currentUser} size={28} />
        <div className="flex-1 min-w-0">
          <MarkdownEditor
            value={text}
            onChange={setText}
            placeholder="Add a comment… Type @ to mention someone"
            rows={rows}
            mentionUsers={mentionUsers}
            onSubmit={post}
          />
          <div className="flex justify-end mt-1.5">
            <SubmitButton label="Comment" disabled={!text.trim()} onClick={post} />
          </div>
        </div>
      </div>
      <div className="space-y-5">{topLevel.map((c) => renderThread(c, 0))}</div>
    </>
  )
}
