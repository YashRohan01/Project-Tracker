export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

/** Fetches a file's contents (lists don't include them) and saves it. */
export async function downloadFile(fetchDataUrl: () => Promise<string>, fileName: string): Promise<void> {
  try {
    const link = document.createElement('a')
    link.href = await fetchDataUrl()
    link.download = fileName
    link.click()
  } catch (err) {
    alert(err instanceof Error ? err.message : 'Failed to download the file.')
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
