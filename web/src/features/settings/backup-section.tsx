import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Download, FileUp, X } from 'lucide-react'
import {
  exportBackupJson,
  importData,
} from '~/api/generated/pet'
import type { BackupFile } from '~/api/generated/model'
import { ApiError, NetworkError } from '~/api/mutator'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card'
import { Input } from '~/components/ui/input'
import { STRINGS } from '~/lib/strings'
import { useToast } from '~/components/toast'

const C = STRINGS.settings.backup

function errorText(error: unknown): string {
  if (error instanceof NetworkError) return STRINGS.errors.network
  if (error instanceof ApiError) return error.message
  return STRINGS.errors.unknown
}

function useDialogEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
}

function ConfirmDialog({
  title,
  description,
  onClose,
  children,
}: {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
}) {
  useDialogEscape(onClose)
  return (
    <div className="overlay-enter fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="panel-enter w-full max-w-md rounded-t-2xl bg-background p-4 shadow-lg md:rounded-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            {description ? (
              <p className="mt-1 text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
          <Button variant="ghost" size="icon" aria-label={STRINGS.common.close} onClick={onClose}>
            <X aria-hidden />
          </Button>
        </div>
        {children}
      </div>
    </div>
  )
}

function backupFileName(exportedAt: string | undefined): string {
  const stamp = (exportedAt ?? '').slice(0, 10).replaceAll('-', '')
  return stamp === '' ? 'backup.json' : `backup_${stamp}.json`
}

function saveBlob(data: BackupFile, fileName: string): void {
  const serialized = JSON.stringify(data, null, 2)
  const blob = new Blob([serialized], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export default function BackupSection() {
  const queryClient = useQueryClient()
  const { show } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [downloading, setDownloading] = useState(false)
  const [stagedFile, setStagedFile] = useState<BackupFile | null>(null)
  const [stagedCounts, setStagedCounts] = useState({ categories: 0, transactions: 0, budgets: 0, closings: 0 })
  const [importing, setImporting] = useState(false)

  const invalidateRelated = () => {
    void queryClient.invalidateQueries()
  }

  const handleDownload = async () => {
    try {
      setDownloading(true)
      const data = await exportBackupJson()
      saveBlob(data, backupFileName(data.exportedAt))
      show(C.downloadSaved, { variant: 'success' })
    } catch (error) {
      show(errorText(error) || C.downloadFail, { variant: 'error' })
    } finally {
      setDownloading(false)
    }
  }

  const handleSelectFile = async (file: File) => {
    let parsed: BackupFile
    try {
      parsed = JSON.parse(await file.text()) as BackupFile
    } catch {
      show(C.invalidFile, { variant: 'error' })
      return
    }
    if (!parsed || parsed.version !== 1) {
      show(C.invalidFile, { variant: 'error' })
      return
    }
    setStagedCounts({
      categories: (parsed.categories ?? []).length,
      transactions: (parsed.transactions ?? []).length,
      budgets: (parsed.budgets ?? []).length,
      closings: (parsed.closings ?? []).length,
    })
    setStagedFile(parsed)
  }

  const handleImport = async () => {
    if (stagedFile == null) {
      return
    }
    try {
      setImporting(true)
      await importData(stagedFile)
      show(C.imported, { variant: 'success' })
      invalidateRelated()
      setStagedFile(null)
    } catch (error) {
      show(errorText(error) || C.importFail, { variant: 'error' })
    } finally {
      setImporting(false)
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{C.title}</CardTitle>
          <CardDescription>{C.description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Button onClick={() => void handleDownload()} disabled={downloading}>
            <Download aria-hidden />
            {downloading ? C.downloading : C.download}
          </Button>
          <Input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            aria-label={C.importLabel}
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) {
                void handleSelectFile(file)
              }
            }}
          />
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
          >
            <FileUp aria-hidden />
            {importing ? C.importLoading : C.importCta}
          </Button>
        </CardContent>
      </Card>

      {stagedFile ? (
        <ConfirmDialog
          title={C.importTitle}
          description={C.importDescription}
          onClose={() => setStagedFile(null)}
        >
          <p className="mb-4 text-sm text-muted-foreground">
            {C.importStats(
              stagedCounts.categories,
              stagedCounts.transactions,
              stagedCounts.budgets,
              stagedCounts.closings,
            )}
          </p>
          <Button
            onClick={() => void handleImport()}
            disabled={importing}
            className="w-full"
          >
            {importing ? C.importLoading : C.importConfirm}
          </Button>
        </ConfirmDialog>
      ) : null}
    </>
  )
}
