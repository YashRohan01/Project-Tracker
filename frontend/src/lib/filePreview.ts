// Which attachments can be shown in place, and how (see FilePreviewModal).

export type PreviewKind = 'image' | 'pdf' | 'video' | 'audio' | 'csv' | 'markdown' | 'text' | 'none'

// What the browser renders natively. The blob it's shown from always gets the
// type picked here, never the uploader's claim — so e.g. an HTML file can only
// ever be shown as text, and a "PDF" only ever opens in the PDF viewer.
const MEDIA_TYPES: Record<string, { kind: PreviewKind; mime: string }> = {
  png: { kind: 'image', mime: 'image/png' },
  jpg: { kind: 'image', mime: 'image/jpeg' },
  jpeg: { kind: 'image', mime: 'image/jpeg' },
  gif: { kind: 'image', mime: 'image/gif' },
  webp: { kind: 'image', mime: 'image/webp' },
  bmp: { kind: 'image', mime: 'image/bmp' },
  avif: { kind: 'image', mime: 'image/avif' },
  ico: { kind: 'image', mime: 'image/x-icon' },
  // Shown through <img>, where an SVG's scripts never run.
  svg: { kind: 'image', mime: 'image/svg+xml' },
  pdf: { kind: 'pdf', mime: 'application/pdf' },
  mp4: { kind: 'video', mime: 'video/mp4' },
  webm: { kind: 'video', mime: 'video/webm' },
  ogv: { kind: 'video', mime: 'video/ogg' },
  mov: { kind: 'video', mime: 'video/mp4' },
  mp3: { kind: 'audio', mime: 'audio/mpeg' },
  wav: { kind: 'audio', mime: 'audio/wav' },
  ogg: { kind: 'audio', mime: 'audio/ogg' },
  m4a: { kind: 'audio', mime: 'audio/mp4' },
  aac: { kind: 'audio', mime: 'audio/aac' },
  flac: { kind: 'audio', mime: 'audio/flac' },
}

const TEXT_EXTENSIONS = new Set(
  (
    'txt log json jsonl xml yaml yml ini cfg conf toml env properties js jsx mjs cjs ts tsx py java kt c h cpp hpp cs go rb rs php ' +
    'swift sh bash zsh ps1 bat cmd sql html htm css scss less vue svelte graphql gql tf gradle diff patch ' +
    'dockerfile makefile readme license gitignore'
  ).split(' '),
)

export const MAX_TEXT_CHARS = 200_000
export const MAX_TABLE_ROWS = 500

function extensionOf(fileName: string) {
  const base = fileName.trim().toLowerCase().split(/[\\/]/).pop() ?? ''
  const dot = base.lastIndexOf('.')
  return dot === -1 ? base : base.slice(dot + 1)
}

export function kindFor(fileName: string, declaredMime = ''): { kind: PreviewKind; mime: string } {
  const ext = extensionOf(fileName)
  if (MEDIA_TYPES[ext]) return MEDIA_TYPES[ext]
  if (ext === 'csv' || ext === 'tsv') return { kind: 'csv', mime: 'text/plain' }
  if (ext === 'md' || ext === 'markdown') return { kind: 'markdown', mime: 'text/plain' }
  if (TEXT_EXTENSIONS.has(ext)) return { kind: 'text', mime: 'text/plain' }
  // No telling extension: fall back to what the upload said it was, for the safe kinds only.
  if (/^text\/(plain|csv|markdown)$/.test(declaredMime) || declaredMime === 'application/json') {
    return { kind: declaredMime === 'text/csv' ? 'csv' : 'text', mime: 'text/plain' }
  }
  return { kind: 'none', mime: 'application/octet-stream' }
}

/** Whether a file of this name can be shown in the preview, judged from its extension alone. */
export function canPreviewFile(fileName: string) {
  return kindFor(fileName).kind !== 'none'
}

export function decodeDataUrl(dataUrl: string): { mime: string; bytes: Uint8Array } {
  const comma = dataUrl.indexOf(',')
  if (!dataUrl.startsWith('data:') || comma === -1) throw new Error('This file could not be read.')
  const header = dataUrl.slice(5, comma)
  const mime = header.split(';')[0].toLowerCase()
  const payload = dataUrl.slice(comma + 1)
  if (!/;base64$/i.test(header)) return { mime, bytes: new TextEncoder().encode(decodeURIComponent(payload)) }
  const binary = atob(payload)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return { mime, bytes }
}
