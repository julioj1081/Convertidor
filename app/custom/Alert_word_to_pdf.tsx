"use client"

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { downloadBlob } from "@/lib/partition"
import { cn } from "@/lib/utils"
import { convertDocxToPdf, type WordPdfFile } from "@/lib/word-to-pdf"
import { Download, FileText, UploadCloud, X } from "lucide-react"
import { useState } from "react"

type PDFDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function SectionLabel({
  step,
  children,
}: {
  step: number
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex size-5 items-center justify-center rounded-full bg-primary font-mono text-[11px] font-medium text-primary-foreground">
        {step}
      </span>

      <span className="text-sm font-medium">
        {children}
      </span>
    </div>
  )
}

function onlyWord(list: FileList | null) {
  return Array.from(list ?? []).filter((file) =>
    /\.(docx|doc)$/i.test(file.name)
  )
}

export const Alert_word_to_pdf = ({ open = false, onOpenChange }: PDFDialogProps) => {
  const [files, setFiles] = useState<File[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [results, setResults] = useState<WordPdfFile[]>([])

  const canSubmit = files.length > 0 && !isProcessing

  function addFiles(incoming: File[]) {
    setError(null)
    setResults([])

    const legacy = incoming.filter((file) => file.name.toLowerCase().endsWith(".doc"))
    if (legacy.length > 0) {
      setError("Los archivos .doc antiguos no son compatibles; guárdalos como .docx.")
    }

    setFiles((current) => {
      const byName = new Map(current.map((file) => [file.name, file]))
      incoming
        .filter((file) => file.name.toLowerCase().endsWith(".docx"))
        .forEach((file) => byName.set(file.name, file))
      return Array.from(byName.values())
    })
  }

  function removeFile(index: number) {
    setError(null)
    setResults([])
    setFiles((current) => current.filter((_, i) => i !== index))
  }

  function clearFiles() {
    setError(null)
    setResults([])
    setFiles([])
  }

  function downloadResult(item: WordPdfFile) {
    downloadBlob(item.file, item.file.name)
  }

  function downloadAll() {
    results.forEach(downloadResult)
  }

  async function handleConvert() {
    if (!canSubmit) return

    setError(null)
    setIsProcessing(true)
    setResults([])

    try {
      const generated: WordPdfFile[] = []

      for (const file of files) {
        const converted = await convertDocxToPdf(file)
        generated.push(converted)
        downloadResult(converted)
      }

      setResults(generated)
    } catch (err) {
      console.error("Error al convertir Word a PDF:", err)
      setError(
        err instanceof Error
          ? err.message
          : "No se pudieron convertir los archivos. Inténtalo de nuevo."
      )
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="estilo_dialog flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-6 data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-xl">
        <AlertDialogHeader className="border-b pb-4">
          <AlertDialogMedia className="bg-primary text-primary-foreground">
            <FileText />
          </AlertDialogMedia>

          <AlertDialogTitle className="text-lg font-semibold tracking-tight">
            Convertir Word a PDF
          </AlertDialogTitle>

          <AlertDialogDescription>
            Sube uno o varios archivos Word (.docx) y descarga cada uno convertido a PDF.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto py-5">
          <section className="flex flex-col gap-3">
            <SectionLabel step={1}>
              Archivos .docx
            </SectionLabel>

            <label
              htmlFor="wordFiles"
              onDragOver={(event) => {
                event.preventDefault()
                setIsDragging(true)
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(event) => {
                event.preventDefault()
                setIsDragging(false)
                addFiles(onlyWord(event.dataTransfer.files))
              }}
              className={cn(
                "group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/40 px-4 py-6 text-center transition-colors hover:border-foreground/30 hover:bg-muted has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                isDragging && "border-primary bg-muted"
              )}
              style={{ height: "200px" }}
            >
              <div className="flex size-10 items-center justify-center rounded-full border bg-background shadow-xs">
                <UploadCloud className="size-5 text-muted-foreground" />
              </div>

              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">
                  Arrastra tus archivos o{" "}
                  <span className="underline underline-offset-4">
                    haz clic para buscar
                  </span>
                </span>

                <span className="text-xs text-muted-foreground">
                  Solo archivos .docx · Puedes seleccionar varios
                </span>
              </div>

              <input
                id="wordFiles"
                type="file"
                accept=".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword"
                multiple
                className="sr-only"
                onChange={(event) => {
                  addFiles(onlyWord(event.target.files))
                  event.target.value = ""
                }}
              />
            </label>

            {files.length > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  {files.length} {files.length === 1 ? "archivo" : "archivos"}
                </span>

                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={clearFiles}
                >
                  Vaciar lista
                </Button>
              </div>
            )}

            {files.length > 0 && (
              <ul className="flex max-h-32 flex-col divide-y overflow-y-auto rounded-lg border">
                {files.map((file, index) => (
                  <li
                    key={`${file.name}-${index}`}
                    className="flex items-center gap-3 px-3 py-2"
                  >
                    <FileText className="size-4 shrink-0 text-muted-foreground" />

                    <span className="min-w-0 flex-1 truncate text-sm">
                      {file.name}
                    </span>

                    <Badge variant="secondary" className="font-mono">
                      {formatBytes(file.size)}
                    </Badge>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={(event) => {
                        event.stopPropagation()
                        removeFile(index)
                      }}
                      aria-label={`Quitar ${file.name}`}
                    >
                      <X data-icon="inline-start" />
                      Quitar
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {results.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionLabel step={2}>
                PDF generados
              </SectionLabel>

              <ul className="flex flex-col gap-2">
                {results.map((item) => (
                  <li
                    key={item.file.name}
                    className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3"
                  >
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-medium">
                        {item.file.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.pages} {item.pages === 1 ? "página" : "páginas"} · {formatBytes(item.file.size)} · Desde {item.sourceName}
                      </span>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="btn-run"
                      onClick={() => downloadResult(item)}
                    >
                      <Download data-icon="inline-start" />
                      Descargar
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <AlertDialogFooter className="mx-0 mb-0 mt-5 items-center bg-transparent p-0 pt-4 sm:justify-between">
          <span
            role={error ? "alert" : undefined}
            aria-live="polite"
            className={cn(
              "text-xs text-muted-foreground",
              error && "text-destructive"
            )}
          >
            {error ??
              (results.length > 0
                ? `${results.length} ${results.length === 1 ? "PDF generado" : "PDF generados"}`
                : files.length === 0
                  ? "Ningún archivo seleccionado"
                  : `${files.length} ${files.length === 1 ? "archivo listo" : "archivos listos"} · Se generarán archivos PDF`
              )
            }
          </span>

          <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
            <AlertDialogCancel>
              Cancelar
            </AlertDialogCancel>

            <Button
              className="btn-run"
              onClick={results.length > 0 ? downloadAll : handleConvert}
              disabled={!canSubmit && results.length === 0}
            >
              <Download data-icon="inline-start" />

              {isProcessing
                ? "Procesando..."
                : results.length > 0
                  ? "Descargar todos"
                  : "Convertir y descargar"
              }
            </Button>
          </div>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
