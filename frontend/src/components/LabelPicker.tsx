import { useState } from 'react'

export function LabelPicker({
  labels,
  suggestions,
  onChange,
}: {
  labels: string[]
  suggestions: string[]
  onChange: (labels: string[]) => void
}) {
  const [input, setInput] = useState('')
  const q = input.trim().toLowerCase()
  const matches = suggestions.filter((s) => !labels.includes(s) && s.toLowerCase().includes(q))
  const exactMatch = suggestions.some((s) => s.toLowerCase() === q) || labels.some((l) => l.toLowerCase() === q)

  function addLabel(label: string) {
    const trimmed = label.trim()
    if (!trimmed || labels.includes(trimmed)) return
    onChange([...labels, trimmed])
    setInput('')
  }

  function removeLabel(label: string) {
    onChange(labels.filter((l) => l !== label))
  }

  return (
    <div>
      {labels.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-1.5">
          {labels.map((l) => (
            <span
              key={l}
              className="flex items-center gap-1 rounded-full bg-canvas-sunken text-text-secondary text-xs px-2 py-0.5"
            >
              {l}
              <button onClick={() => removeLabel(l)} className="hover:text-destructive-text" title={`Remove ${l}`}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            addLabel(input)
          }
        }}
        onBlur={() => {
          if (input.trim()) addLabel(input)
        }}
        placeholder="Search or create a label…"
        className="w-full h-8 text-sm border border-border-subtle rounded px-2.5 focus:border-focus-ring focus:outline-none"
      />
      {q && (
        <div className="mt-1 border border-border-subtle rounded-md divide-y divide-border-subtle max-h-28 overflow-y-auto">
          {matches.map((s) => (
            <button
              key={s}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => addLabel(s)}
              className="w-full text-left px-2.5 py-1.5 text-sm text-text-primary hover:bg-canvas-base"
            >
              {s}
            </button>
          ))}
          {!exactMatch && (
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => addLabel(input)}
              className="w-full text-left px-2.5 py-1.5 text-sm text-brand hover:bg-canvas-base"
            >
              + Create "{input.trim()}"
            </button>
          )}
        </div>
      )}
    </div>
  )
}
