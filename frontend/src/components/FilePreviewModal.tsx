import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { downloadFile, formatBytes } from '../lib/files'
import { renderLightMarkdown } from '../lib/markdown'
import { parseCsv } from '../lib/spreadsheet'
import { MAX_TABLE_ROWS, MAX_TEXT_CHARS, decodeDataUrl, kindFor } from '../lib/filePreview'

type Loaded =
  | { kind: 'image' | 'pdf' | 'video' | 'audio'; url: string }
  | { kind: 'text' | 'markdown'; text: string; truncated: boolean }
  | { kind: 'csv'; rows: string[][]; truncated: boolean }
  | { kind: 'none' }

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 2v8M5 7l3 3 3-3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 13h10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}

/**
 * Shows an attachment in place: images, PDFs, video/audio, CSVs as a table,
 * Markdown rendered, and code/text files as plain text. Anything else gets a
 * download button instead. The file's contents are fetched when it opens
 * (attachment lists never include them).
 */
export function FilePreviewModal({
  title,
  fileName,
  sizeBytes,
  loadDataUrl,
  onClose,
}: {
  title: string
  fileName: string
  sizeBytes: number
  loadDataUrl: () => Promise<string>
  onClose: () => void
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)
  const dataUrlRef = useRef<string | null>(null)

  useEffect(() => {
    let cancelled = false
    let objectUrl: string | null = null
    loadDataUrl()
      .then((dataUrl) => {
        if (cancelled) return
        dataUrlRef.current = dataUrl
        const { mime: declared, bytes } = decodeDataUrl(dataUrl)
        const { kind, mime } = kindFor(fileName, declared)
        if (kind === 'image' || kind === 'pdf' || kind === 'video' || kind === 'audio') {
          objectUrl = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }))
          setLoaded({ kind, url: objectUrl })
        } else if (kind === 'text' || kind === 'markdown' || kind === 'csv') {
          const full = new TextDecoder('utf-8').decode(bytes).replace(/^﻿/, '')
          const truncated = full.length > MAX_TEXT_CHARS
          const text = truncated ? full.slice(0, MAX_TEXT_CHARS) : full
          if (kind === 'csv') {
            const rows = parseCsv(text)
            setLoaded({ kind, rows: rows.slice(0, MAX_TABLE_ROWS + 1), truncated: truncated || rows.length > MAX_TABLE_ROWS + 1 })
          } else {
            setLoaded({ kind, text, truncated })
          }
        } else {
          setLoaded({ kind: 'none' })
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load the file.')
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileName])

  // Esc closes just the preview — caught before it reaches whatever opened it
  // (e.g. the ticket view, which would otherwise close too).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const download = () => downloadFile(async () => dataUrlRef.current ?? (await loadDataUrl()), fileName)

  let body: ReactNode
  if (error) {
    body = <p className="m-auto text-sm text-destructive-text">{error}</p>
  } else if (!loaded) {
    body = (
      <div className="m-auto flex flex-col items-center gap-3 text-sm text-text-subtle" role="status">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-brand/20 border-t-brand" />
        Loading preview…
      </div>
    )
  } else if (loaded.kind === 'image') {
    body = (
      <div className="m-auto p-4">
        <img src={loaded.url} alt={title} className="max-h-[calc(85vh-5rem)] max-w-full rounded object-contain shadow-sm" />
      </div>
    )
  } else if (loaded.kind === 'pdf') {
    body = <iframe src={loaded.url} title={title} className="h-full w-full flex-1 bg-white" />
  } else if (loaded.kind === 'video') {
    body = (
      <div className="m-auto p-4">
        <video src={loaded.url} controls className="max-h-[calc(85vh-5rem)] max-w-full rounded bg-black" />
      </div>
    )
  } else if (loaded.kind === 'audio') {
    body = (
      <div className="m-auto p-6">
        <audio src={loaded.url} controls />
      </div>
    )
  } else if (loaded.kind === 'csv') {
    const [head = [], ...rows] = loaded.rows
    body = (
      <div className="flex-1 overflow-auto p-4">
        <table className="min-w-full border-collapse text-xs">
          <thead className="sticky top-0 bg-canvas-sunken">
            <tr>
              {head.map((h, i) => (
                <th key={i} className="border border-border-subtle px-2 py-1.5 text-left font-semibold text-text-primary whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className="odd:bg-canvas-surface even:bg-canvas-base/60">
                {head.map((_, c) => (
                  <td key={c} className="border border-border-subtle px-2 py-1 align-top text-text-primary">
                    {row[c] ?? ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {loaded.truncated && (
          <p className="mt-2 text-xs text-text-subtle italic">Showing the first {MAX_TABLE_ROWS} rows. Download the file to see all of it.</p>
        )}
      </div>
    )
  } else if (loaded.kind === 'markdown' || loaded.kind === 'text') {
    body = (
      <div className="flex-1 overflow-auto p-5">
        {loaded.kind === 'markdown' ? (
          <div className="text-sm text-text-primary break-words" dangerouslySetInnerHTML={{ __html: renderLightMarkdown(loaded.text) }} />
        ) : (
          <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-text-primary">{loaded.text}</pre>
        )}
        {loaded.truncated && (
          <p className="mt-3 text-xs text-text-subtle italic">This file is long, so only its beginning is shown. Download it to see all of it.</p>
        )}
      </div>
    )
  } else {
    body = (
      <div className="m-auto flex max-w-xs flex-col items-center gap-3 p-6 text-center">
        <p className="text-sm font-semibold text-text-primary">No preview for this file type</p>
        <p className="text-xs text-text-subtle">Download it to open it in the app it belongs to.</p>
        <button
          type="button"
          onClick={download}
          className="mt-1 flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-medium text-on-brand hover:bg-brand-hover"
        >
          <DownloadIcon />
          Download
        </button>
      </div>
    )
  }

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-overlay p-3 sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Preview of ${title}`}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-canvas-surface flyout-shadow"
      >
        <div className="flex items-center gap-3 border-b border-border-subtle px-4 py-2.5 shrink-0">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-text-primary">{title}</p>
            <p className="truncate text-[11px] text-text-subtle">
              {fileName !== title ? `${fileName} · ` : ''}
              {formatBytes(sizeBytes)}
            </p>
          </div>
          <button
            type="button"
            onClick={download}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-brand/40 px-3 text-xs font-medium text-brand hover:bg-brand/5"
          >
            <DownloadIcon />
            Download
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close (Esc)"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-text-secondary hover:bg-canvas-sunken"
          >
            <CloseIcon />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col bg-canvas-base">{body}</div>
      </div>
    </div>,
    document.body,
  )
}
