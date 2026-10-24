import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Camera, CheckCircle2, LoaderCircle, PencilLine, RefreshCw, Upload } from 'lucide-react'
import {
  scan as scanReceiptApi,
  upsert as upsertTransaction,
  getTodayQueryKey,
  getList2QueryKey,
} from '~/api/generated/pet'
import type { Transaction, UpsertTransactionRequest } from '~/api/generated/model'
import { ApiError, NetworkError } from '~/api/mutator'
import { PageShell } from '~/components/layout/page'
import { Button } from '~/components/ui/button'
import { Card } from '~/components/ui/card'
import { IconCircle } from '~/components/ui/icon-circle'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { EmptyState } from '~/components/ui/states'
import TransactionForm from '~/features/transactions/transaction-form'
import { useToast } from '~/components/toast'
import { formatRupiah } from '~/lib/format'
import { normalizePhoto } from '~/lib/normalize-photo'
import { parseAmount } from '~/lib/parse-amount'
import { STRINGS } from '~/lib/strings'
import { uuidV7 } from '~/lib/uuid-v7'

const AUTO_CONFIDENCE = 60
const MAX_BYTES = 10 * 1024 * 1024

type Phase = 'pick' | 'scanning' | 'confirm' | 'saved' | 'error'

interface Scanned {
  amount: number | null
  date: string | null
  description: string | null
  confidence: number
}

function localTodayISO(): string {
  const now = new Date()
  const offset = now.getTimezoneOffset()
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

export default function ScanPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { show } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const objectUrlRef = useRef<string | null>(null)
  const fileRef = useRef<File | null>(null)

  const [phase, setPhase] = useState<Phase>('pick')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [canRetry, setCanRetry] = useState(false)
  const [scanned, setScanned] = useState<Scanned | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [savedTx, setSavedTx] = useState<Transaction | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  const [amountInput, setAmountInput] = useState('')
  const [dateInput, setDateInput] = useState(localTodayISO())
  const [descInput, setDescInput] = useState('')

  useEffect(
    () => () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
    },
    [],
  )

  const invalidateLists = () => {
    void queryClient.invalidateQueries({ queryKey: getTodayQueryKey() })
    void queryClient.invalidateQueries({ queryKey: getList2QueryKey() })
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/summary'] })
  }

  const saveMutation = useMutation({
    mutationFn: (body: UpsertTransactionRequest) => upsertTransaction(uuidV7(), body),
    onSuccess: (saved) => {
      invalidateLists()
      setSavedTx(saved)
      setPhase('saved')
      show(STRINGS.receipt.saved, { variant: 'success' })
    },
    onError: (error) => {
      setErrorMsg(error instanceof NetworkError ? STRINGS.receipt.networkFail : errorText(error))
      setPhase('error')
    },
  })

  const runScan = async (file: Blob) => {
    setPhase('scanning')
    setErrorMsg('')
    try {
      const normalized = await normalizePhoto(file)
      const result = await scanReceiptApi({ file: normalized })
      const scanned: Scanned = {
        amount: result.amount ?? null,
        date: result.date ?? null,
        description: result.description ?? null,
        confidence: result.confidence ?? 0,
      }
      setScanned(scanned)
      if (scanned.amount != null && scanned.confidence >= AUTO_CONFIDENCE) {
        saveMutation.mutate({
          date: scanned.date ?? localTodayISO(),
          type: 'EXPENSE',
          description: scanned.description ?? '',
          amount: scanned.amount,
        })
        return
      }
      setAmountInput(scanned.amount != null ? String(scanned.amount) : '')
      setDateInput(scanned.date ?? localTodayISO())
      setDescInput(scanned.description ?? '')
      setPhase('confirm')
    } catch (error) {
      setScanned(null)
      setErrorMsg(
        error instanceof NetworkError
          ? STRINGS.receipt.networkFail
          : error instanceof ApiError && error.code === 'RECEIPT_UNREADABLE'
            ? STRINGS.receipt.scanFail
            : errorText(error),
      )
      setPhase('error')
    }
  }

  const handleFile = (file: File | null | undefined) => {
    if (!file) return
    if (file.size > MAX_BYTES) {
      setErrorMsg(STRINGS.receipt.imageTooBig)
      setPhase('error')
      return
    }
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
    const url = URL.createObjectURL(file)
    objectUrlRef.current = url
    fileRef.current = file
    setCanRetry(true)
    setPreviewUrl(url)
    void runScan(file)
  }

  const reset = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = null
    }
    setPreviewUrl(null)
    setScanned(null)
    setSavedTx(null)
    setErrorMsg('')
    setAmountInput('')
    setDescInput('')
    setDateInput(localTodayISO())
    setPhase('pick')
    fileRef.current = null
    setCanRetry(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  const parsedAmount = parseAmount(amountInput)
  const confirmValid = parsedAmount != null && parsedAmount >= 1 && parsedAmount <= 999_999_999_999 && !!dateInput

  return (
    <PageShell title={STRINGS.receipt.title} description={STRINGS.receipt.subtitle}>
      <input
        ref={inputRef}
        data-qa="scan-pick"
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        aria-label={STRINGS.receipt.pick}
        onChange={(event) => handleFile(event.target.files?.[0])}
      />

      {phase === 'pick' ? (
        <Card radius="xl" shadow="card" className="p-6">
          <button
            type="button"
            data-qa="scan-dropzone"
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center gap-4 rounded-[var(--r-lg)] border-2 border-dashed border-input bg-bg-muted px-6 py-12 transition duration-100 active:scale-[.98] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <IconCircle size={52} tone="blue" icon={Camera} />
            <span className="text-section font-medium text-text-strong">{STRINGS.receipt.pick}</span>
            <span className="max-w-xs text-center text-body-muted text-text-muted">
              {STRINGS.receipt.pickHint}
            </span>
          </button>
        </Card>
      ) : null}

      {previewUrl && phase !== 'pick' ? (
        <Card radius="xl" shadow="card" className="overflow-hidden p-0">
          <img
            src={previewUrl}
            alt={STRINGS.receipt.title}
            data-qa="scan-preview"
            className="aspect-[3/4] w-full bg-bg-muted object-cover"
          />
        </Card>
      ) : null}

      {phase === 'scanning' ? (
        <div
          data-qa="scan-status"
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2 text-body-muted text-text-muted"
        >
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          {STRINGS.receipt.scanning}
        </div>
      ) : null}

      {phase === 'confirm' && scanned ? (
        <Card radius="xl" shadow="card" className="flex flex-col gap-4 p-4">
          <div className="flex items-center gap-2">
            <IconCircle size={36} tone="blue" icon={Upload} />
            <span className="text-row-title font-medium text-text-strong">
              {STRINGS.receipt.detected}
            </span>
            <span className="ml-auto text-caption tabular-nums text-text-muted">
              {STRINGS.receipt.confidence(scanned.confidence)}
            </span>
          </div>
          <fieldset className="flex flex-col gap-1">
            <Label htmlFor="scan-amount">{STRINGS.receipt.amountLabel}</Label>
            <Input
              id="scan-amount"
              data-qa="scan-confirm-amount"
              value={amountInput}
              onChange={(event) => setAmountInput(event.target.value)}
              inputMode="numeric"
              autoComplete="off"
              placeholder="45000"
              aria-invalid={amountInput.trim() !== '' && parsedAmount == null}
            />
            {parsedAmount != null ? (
              <p className="text-xs text-text-muted tabular-nums">= {formatRupiah(parsedAmount)}</p>
            ) : null}
          </fieldset>
          <div className="flex gap-3">
            <fieldset className="flex-1 flex flex-col gap-1">
              <Label htmlFor="scan-date">{STRINGS.receipt.dateLabel}</Label>
              <Input
                id="scan-date"
                type="date"
                value={dateInput}
                onChange={(event) => setDateInput(event.target.value)}
              />
            </fieldset>
          </div>
          <fieldset className="flex flex-col gap-1">
            <Label htmlFor="scan-desc">{STRINGS.receipt.descLabel}</Label>
            <Input
              id="scan-desc"
              value={descInput}
              onChange={(event) => setDescInput(event.target.value)}
              placeholder={STRINGS.receipt.descPlaceholder}
              maxLength={200}
            />
          </fieldset>
          <div className="flex items-center gap-3">
            <Button type="button" variant="outline" size="inline" onClick={reset}>
              {STRINGS.receipt.change}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="inline"
              data-qa="scan-save"
              className="flex-1"
              disabled={!confirmValid || saveMutation.isPending}
              onClick={() => {
                if (parsedAmount == null) return
                saveMutation.mutate({
                  date: dateInput,
                  type: 'EXPENSE',
                  description: descInput.trim(),
                  amount: parsedAmount,
                })
              }}
            >
              {saveMutation.isPending ? STRINGS.receipt.saving : STRINGS.receipt.save}
            </Button>
          </div>
        </Card>
      ) : null}

      {phase === 'saved' && savedTx ? (
        <Card radius="xl" shadow="card" data-qa="scan-saved" className="flex flex-col items-center gap-3 p-6 text-center">
          <IconCircle size={52} tone="mint" icon={CheckCircle2} />
          <p className="text-value-xl font-bold tabular-nums text-text-strong">
            {formatRupiah(savedTx.amount ?? 0)}
          </p>
          {savedTx.description ? (
            <p className="max-w-full truncate text-row-title font-medium text-text-strong">
              {savedTx.description}
            </p>
          ) : null}
          <p className="text-caption text-text-muted">
            {scanned && scanned.confidence >= AUTO_CONFIDENCE
              ? `${STRINGS.receipt.savedAuto} · ${STRINGS.receipt.confidence(scanned.confidence)}`
              : STRINGS.receipt.saved}
          </p>
          <div className="mt-2 flex w-full flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              size="inline"
              className="flex-1"
              onClick={() => setFormOpen(true)}
            >
              <PencilLine aria-hidden />
              {STRINGS.receipt.edit}
            </Button>
            <Button type="button" variant="primary" size="inline" className="flex-1" onClick={() => void navigate('/')}>
              {STRINGS.receipt.done}
            </Button>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={reset}>
            <RefreshCw aria-hidden />
            {STRINGS.receipt.scanAgain}
          </Button>
        </Card>
      ) : null}

      {phase === 'error' ? (
        <Card radius="xl" shadow="card" data-qa="scan-error" className="p-6">
          <EmptyState message={errorMsg || STRINGS.receipt.scanFail} />
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            {canRetry ? (
              <Button
                type="button"
                variant="primary"
                size="inline"
                className="flex-1"
                onClick={() => {
                  const file = fileRef.current
                  if (file) void runScan(file)
                }}
              >
                <RefreshCw aria-hidden />
                {STRINGS.receipt.retry}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="inline"
              className="flex-1"
              onClick={() => void navigate('/transaksi?add=1')}
            >
              {STRINGS.receipt.manual}
            </Button>
          </div>
        </Card>
      ) : null}

      {formOpen && savedTx ? (
        <TransactionForm
          key={savedTx.id ?? 'scan-edit'}
          editing={savedTx}
          onClose={() => setFormOpen(false)}
          onSaved={() => {
            invalidateLists()
            setFormOpen(false)
          }}
        />
      ) : null}
    </PageShell>
  )
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return STRINGS.errors.unknown
}
