import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { readPageZoom } from '../lib/pageZoom'
import { createPortal } from 'react-dom'
import { MENTION_CLASS, mentionToken, renderLightMarkdown } from '../lib/markdown'
import { Avatar } from './Avatar'
import type { User } from '../types'

const MAX_MENTION_RESULTS = 8

interface MentionState {
  node: Text
  start: number
  end: number
  query: string
  top: number
  left: number
}

type Action = 'bold' | 'italic' | 'code' | 'bullet' | 'numbered' | 'link'

/** Reads the editor's DOM back into the small markdown subset the toolbar
 * can produce (bold, italic, code, links, bullet/numbered lists) — the
 * inverse of `renderLightMarkdown`. */
const BLOCK_TAGS = new Set(['UL', 'OL', 'DIV', 'P'])

/** Serializes siblings, making sure a block element (list, div, paragraph)
 * always starts on its own line even when the previous sibling is bare text -
 * the editor leaves the first line as a bare text node and wraps later lines
 * in <div>s, which would otherwise be glued together. */
function serializeChildren(nodes: ArrayLike<ChildNode>): string {
  let out = ''
  for (const node of Array.from(nodes)) {
    const isBlock = node.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.has((node as HTMLElement).tagName)
    if (isBlock && out && !out.endsWith('\n')) out += '\n'
    out += serializeNode(node)
  }
  return out
}

function serializeNode(node: ChildNode): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').replace(/\u00a0/g, ' ')
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as HTMLElement
  if (el.dataset.mentionId) return mentionToken((el.textContent ?? '').replace(/^@/, ''), el.dataset.mentionId)
  const inner = serializeChildren(el.childNodes)
  switch (el.tagName) {
    case 'STRONG':
    case 'B':
      return inner ? `**${inner}**` : ''
    case 'EM':
    case 'I':
      return inner ? `*${inner}*` : ''
    case 'CODE':
      return inner ? `\`${inner}\`` : ''
    case 'A':
      return `[${inner}](${el.getAttribute('href') ?? ''})`
    case 'LI':
      return `${el.parentElement?.tagName === 'OL' ? '1. ' : '- '}${inner}`
    case 'UL':
    case 'OL':
      return `${Array.from(el.children)
        .map((li) => serializeNode(li))
        .join('\n')}\n`
    case 'BR':
      return '\n'
    case 'DIV':
    case 'P':
      // One trailing newline (a lone <br>, or the end of a nested list) is
      // this block's own line terminator - don't double it.
      return `${inner.replace(/\n$/, '')}\n`
    default:
      return inner
  }
}

function htmlToMarkdown(root: HTMLElement): string {
  return serializeChildren(root.childNodes).replace(/\n+$/, '')
}

/** Returns a Range inside `el`, reusing the current selection if it's
 * already there, otherwise focusing `el` and collapsing to its end. */
function getEditorRange(el: HTMLElement): { sel: Selection; range: Range } | null {
  const sel = window.getSelection()
  if (sel && sel.rangeCount > 0) {
    const range = sel.getRangeAt(0)
    if (el.contains(range.commonAncestorContainer)) return { sel, range }
  }
  el.focus()
  const range = document.createRange()
  range.selectNodeContents(el)
  range.collapse(false)
  const sel2 = window.getSelection()
  if (!sel2) return null
  sel2.removeAllRanges()
  sel2.addRange(range)
  return { sel: sel2, range }
}

/** Wraps the current selection (or a placeholder, if the caret is just
 * sitting there with nothing selected) in `tagName`, and leaves the wrapped
 * content selected so typing immediately replaces a placeholder. */
function wrapSelection(
  sel: Selection,
  range: Range,
  tagName: string,
  className?: string,
  placeholder = 'text',
): HTMLElement {
  if (range.collapsed) {
    const textNode = document.createTextNode(placeholder)
    range.insertNode(textNode)
    range.setStart(textNode, 0)
    range.setEnd(textNode, textNode.length)
  }
  const wrapper = document.createElement(tagName)
  if (className) wrapper.className = className
  wrapper.appendChild(range.extractContents())
  range.insertNode(wrapper)
  const newRange = document.createRange()
  newRange.selectNodeContents(wrapper)
  sel.removeAllRanges()
  sel.addRange(newRange)
  return wrapper
}

/** Finds the formatting element (one of `tagNames`) the selection already sits
 * in or exactly covers, so clicking the same toolbar button again can undo it. */
function findFormattingAncestor(root: HTMLElement, range: Range, tagNames: string[]): HTMLElement | null {
  let node: Node | null = range.commonAncestorContainer
  while (node && node !== root) {
    if (node.nodeType === Node.ELEMENT_NODE && tagNames.includes((node as HTMLElement).tagName)) {
      return node as HTMLElement
    }
    node = node.parentNode
  }
  return null
}

/** Replaces `el` with its own children and re-selects them. */
function unwrapElement(sel: Selection, el: HTMLElement) {
  const parent = el.parentNode
  if (!parent) return
  const first = el.firstChild
  const last = el.lastChild
  while (el.firstChild) parent.insertBefore(el.firstChild, el)
  parent.removeChild(el)
  if (first && last) {
    const range = document.createRange()
    range.setStartBefore(first)
    range.setEndAfter(last)
    sel.removeAllRanges()
    sel.addRange(range)
  }
}

/** Inline format toggle: wraps the selection in `tagName`, or - if it's
 * already inside that format - removes it instead of nesting another layer. */
function toggleWrap(
  root: HTMLElement,
  sel: Selection,
  range: Range,
  tagName: string,
  className?: string,
  aliases: string[] = [],
) {
  const existing = findFormattingAncestor(root, range, [tagName.toUpperCase(), ...aliases])
  if (existing) unwrapElement(sel, existing)
  else wrapSelection(sel, range, tagName, className)
}

function ToolbarButton({ title, onClick, children }: { title: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      // Prevent the editor from losing focus/selection before the click handler runs.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="w-7 h-7 grid place-items-center rounded text-xs font-semibold text-text-secondary hover:bg-canvas-sunken hover:text-text-primary"
    >
      {children}
    </button>
  )
}

export function MarkdownEditor({
  value,
  onChange,
  placeholder,
  rows = 2,
  autoFocus,
  onBlur,
  mentionUsers,
  onSubmit,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  rows?: number
  autoFocus?: boolean
  onBlur?: () => void
  /** Enables @mentions: typing "@" suggests these people. */
  mentionUsers?: User[]
  /** Called on Ctrl+Enter (⌘+Enter on a Mac), e.g. to post a comment. */
  onSubmit?: () => void
}) {
  const editorRef = useRef<HTMLDivElement>(null)
  const [mention, setMention] = useState<MentionState | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const lastEmittedRef = useRef(value)
  const mountedRef = useRef(false)

  // Keep the editable DOM in sync with `value` when it changes from outside
  // (e.g. the parent resetting the field) — but never while we're the ones
  // who just produced that value, or every keystroke would reset the caret.
  useLayoutEffect(() => {
    const el = editorRef.current
    if (!el) return
    if (!mountedRef.current) {
      el.innerHTML = renderLightMarkdown(value)
      mountedRef.current = true
      lastEmittedRef.current = value
      if (autoFocus) {
        el.focus()
        // Start typing after what's already there, not before it.
        const range = document.createRange()
        range.selectNodeContents(el)
        range.collapse(false)
        const sel = window.getSelection()
        sel?.removeAllRanges()
        sel?.addRange(range)
      }
      return
    }
    if (value !== lastEmittedRef.current) {
      el.innerHTML = renderLightMarkdown(value)
      lastEmittedRef.current = value
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  function handleInput() {
    const el = editorRef.current
    if (!el) return
    const md = htmlToMarkdown(el)
    // A fully-cleared editor can be left with a stray <br/>, which breaks the
    // `:empty` placeholder — clear it out for real once nothing's left.
    if (md === '' && el.innerHTML !== '') el.innerHTML = ''
    lastEmittedRef.current = md
    onChange(md)
    detectMention()
  }

  function detectMention() {
    const el = editorRef.current
    const sel = window.getSelection()
    if (!mentionUsers || !el || !sel || sel.rangeCount === 0 || !sel.isCollapsed) return setMention(null)
    const range = sel.getRangeAt(0)
    const node = range.startContainer
    if (node.nodeType !== Node.TEXT_NODE || !el.contains(node)) return setMention(null)
    const before = (node.textContent ?? '').slice(0, range.startOffset)
    const match = /(?:^|[\s(])@([^\s@]*(?:[ \u00a0][^\s@]*)?)$/.exec(before)
    if (!match) return setMention(null)
    const query = match[1]
    const rect = range.getBoundingClientRect()
    const fallback = el.getBoundingClientRect()
    const hasRect = rect.top !== 0 || rect.left !== 0
    if (mention?.query !== query) setActiveIndex(0)
    setMention({
      node: node as Text,
      start: range.startOffset - query.length - 1,
      end: range.startOffset,
      query,
      top: (hasRect ? rect.bottom : fallback.top + 24) + 4,
      left: hasRect ? rect.left : fallback.left + 8,
    })
  }

  const mentionResults = (() => {
    if (!mention || !mentionUsers) return []
    const q = mention.query.replace(/\u00a0/g, ' ').trim().toLowerCase()
    return mentionUsers
      .filter((u) => {
        if (!q) return true
        const name = u.name.toLowerCase()
        return name.includes(q) || u.email.toLowerCase().includes(q) || name.split(/\s+/).some((w) => w.startsWith(q))
      })
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1
        const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1
        return aStarts - bStarts || a.name.localeCompare(b.name)
      })
      .slice(0, MAX_MENTION_RESULTS)
  })()
  const mentionOpen = !!mention && mentionResults.length > 0

  function insertMention(user: User) {
    if (!mention) return
    const range = document.createRange()
    range.setStart(mention.node, mention.start)
    range.setEnd(mention.node, mention.end)
    range.deleteContents()
    const chip = document.createElement('span')
    chip.dataset.mentionId = user.id
    chip.contentEditable = 'false'
    chip.className = MENTION_CLASS
    chip.textContent = `@${user.name}`
    range.insertNode(chip)
    const spacer = document.createTextNode('\u00a0')
    chip.after(spacer)
    const sel = window.getSelection()
    sel?.collapse(spacer, 1)
    setMention(null)
    handleInput()
  }

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (onSubmit && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      setMention(null)
      onSubmit()
      return
    }
    if (!mentionOpen) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const delta = e.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((i) => (i + delta + mentionResults.length) % mentionResults.length)
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault()
      e.stopPropagation()
      insertMention(mentionResults[Math.min(activeIndex, mentionResults.length - 1)])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      setMention(null)
    }
  }

  function apply(action: Action) {
    const el = editorRef.current
    if (!el) return
    const found = getEditorRange(el)
    if (!found) return
    const { sel, range } = found
    switch (action) {
      case 'bold':
        toggleWrap(el, sel, range, 'strong', undefined, ['B'])
        break
      case 'italic':
        toggleWrap(el, sel, range, 'em', undefined, ['I'])
        break
      case 'code':
        toggleWrap(el, sel, range, 'code', 'px-1 py-0.5 rounded bg-canvas-sunken font-mono text-[0.85em]')
        break
      case 'bullet':
        document.execCommand('insertUnorderedList')
        break
      case 'numbered':
        document.execCommand('insertOrderedList')
        break
      case 'link': {
        const url = window.prompt('Link URL', 'https://')
        if (url) {
          const a = wrapSelection(sel, range, 'a', 'text-brand underline', 'link text')
          a.setAttribute('href', url)
          a.setAttribute('target', '_blank')
          a.setAttribute('rel', 'noopener noreferrer')
        }
        break
      }
    }
    handleInput()
  }

  return (
    <div className="border border-border-subtle rounded-md focus-within:border-focus-ring overflow-hidden">
      <div className="flex items-center gap-0.5 px-1 py-1 border-b border-border-subtle bg-canvas-base">
        <ToolbarButton title="Bold" onClick={() => apply('bold')}>
          <span className="font-bold">B</span>
        </ToolbarButton>
        <ToolbarButton title="Italic" onClick={() => apply('italic')}>
          <span className="italic">I</span>
        </ToolbarButton>
        <ToolbarButton title="Code" onClick={() => apply('code')}>
          <span className="font-mono">{'</>'}</span>
        </ToolbarButton>
        <span className="w-px h-4 bg-border-subtle mx-0.5" />
        <ToolbarButton title="Bulleted list" onClick={() => apply('bullet')}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <circle cx="2.5" cy="4" r="1" fill="currentColor" />
            <circle cx="2.5" cy="8" r="1" fill="currentColor" />
            <circle cx="2.5" cy="12" r="1" fill="currentColor" />
            <path d="M5.5 4h8M5.5 8h8M5.5 12h8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        </ToolbarButton>
        <ToolbarButton title="Numbered list" onClick={() => apply('numbered')}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <text x="0.5" y="5.5" fontSize="4.5" fill="currentColor">1.</text>
            <text x="0.5" y="9.5" fontSize="4.5" fill="currentColor">2.</text>
            <text x="0.5" y="13.5" fontSize="4.5" fill="currentColor">3.</text>
            <path d="M5.5 4h8M5.5 8h8M5.5 12h8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        </ToolbarButton>
        <span className="w-px h-4 bg-border-subtle mx-0.5" />
        <ToolbarButton title="Link" onClick={() => apply('link')}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path
              d="M6.5 9.5a2.5 2.5 0 0 0 3.5.2l1.8-1.8a2.5 2.5 0 0 0-3.5-3.5L7.2 5.5"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
            <path
              d="M9.5 6.5a2.5 2.5 0 0 0-3.5-.2l-1.8 1.8a2.5 2.5 0 0 0 3.5 3.5l1.1-1.1"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </svg>
        </ToolbarButton>
      </div>
      {/* Tailwind's preflight strips list markers/indent from every ul/ol, so the
          lists the toolbar inserts need them put back (see the [&_ul]/[&_ol]
          classes below) to actually show bullets and numbers. */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onClick={detectMention}
        onBlur={() => {
          setMention(null)
          onBlur?.()
        }}
        data-placeholder={placeholder}
        style={{ minHeight: `${rows * 1.5}em` }}
        className="w-full text-sm px-2.5 py-1.5 focus:outline-none overflow-y-auto block empty:before:content-[attr(data-placeholder)] empty:before:text-text-subtle [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5 [&_ul]:my-1 [&_ol]:my-1"
      />
      {mentionOpen &&
        createPortal(
          <div
            className="fixed z-[70] w-72 max-w-[90vw] bg-canvas-surface border border-border-subtle rounded-md flyout-shadow py-1"
            // Measured in screen pixels; the page's `zoom` would otherwise shrink these offsets too.
            style={{ top: mention.top / readPageZoom(), left: Math.min(mention.left, window.innerWidth - 300) / readPageZoom() }}
          >
            <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-text-subtle">Suggested people</div>
            {mentionResults.map((u, i) => (
              <button
                key={u.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => insertMention(u)}
                className={`w-full flex items-center gap-2 px-3 py-1.5 text-left ${i === activeIndex ? 'bg-brand/10' : ''}`}
              >
                <Avatar user={u} size={24} />
                <span className="min-w-0">
                  <span className="block text-sm text-text-primary truncate">{u.name}</span>
                  <span className="block text-xs text-text-subtle truncate">{u.email}</span>
                </span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  )
}
