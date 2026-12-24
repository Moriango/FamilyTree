export interface SaveResult {
  method: 'overwrite' | 'picker' | 'download' | 'cancelled'
  filename: string
  handle: FileSystemFileHandle | null
}

interface SavePickerOptions {
  suggestedName?: string
  id?: string
  types?: Array<{ description?: string; accept: Record<string, string[]> }>
}

type WritableHandle = FileSystemFileHandle & {
  requestPermission?: (descriptor: { mode: 'readwrite' }) => Promise<PermissionState>
}

declare global {
  interface Window {
    showSaveFilePicker?: (options?: SavePickerOptions) => Promise<FileSystemFileHandle>
  }
}

export async function saveFamilyFile(blob: Blob, filename: string, handle: FileSystemFileHandle | null, rememberedName: string): Promise<SaveResult> {
  if (handle && rememberedName === filename) {
    try {
      const writable = handle as WritableHandle
      const permission = writable.requestPermission ? await writable.requestPermission({ mode: 'readwrite' }) : 'granted'
      if (permission === 'granted') {
        await writeHandle(handle, blob)
        return { method: 'overwrite', filename: handle.name || filename, handle }
      }
    } catch {
      // Ask for a file again, or download if the picker is unavailable.
    }
  }

  const picker = window.showSaveFilePicker
  if (picker) {
    try {
      const next = await picker({
        suggestedName: filename,
        id: 'kin-family-export',
        types: [{ description: 'Family tree', accept: { 'application/json': ['.json'] } }],
      })
      await writeHandle(next, blob)
      return { method: 'picker', filename: next.name || filename, handle: next }
    } catch (reason) {
      if (isAbort(reason)) return { method: 'cancelled', filename, handle }
    }
  }

  download(blob, filename)
  return { method: 'download', filename, handle: null }
}

async function writeHandle(handle: FileSystemFileHandle, blob: Blob): Promise<void> {
  const writable = await handle.createWritable()
  await writable.write(blob)
  await writable.close()
}

function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function isAbort(reason: unknown): boolean {
  return typeof reason === 'object' && reason !== null && 'name' in reason && reason.name === 'AbortError'
}
