"use client"

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Download, FileCode, FileText, Scissors, UploadCloud, X } from "lucide-react"
import { useState } from "react"
import { cn } from "@/lib/utils"

type CombinedResult = {
  files: File[]
}

type TxtCVSDialogProps = {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onCombined?: (result: CombinedResult) => void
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

function onlyTxt(list: FileList | null) {
  return Array.from(list ?? []).filter((file) =>
    file.name.toLowerCase().endsWith(".txt")
  )
}

export const Alert_txt_union_cvs = ({open = false, onOpenChange}: TxtCVSDialogProps) => {
    const [files, setFiles] = useState<File[]>([]);
    const [isProcessing, setIsProcessing] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const canSubmit = files.length > 0 && !isProcessing;

    // ------------------------------------------------
    // FILE MANAGEMENT
    // ------------------------------------------------

    function addFiles(incoming: File[]) {
        setError(null)
        setFiles((current) => {
        const byName = new Map(
            current.map((file) => [file.name, file])
        )

        incoming.forEach((file) => {
            byName.set(file.name, file)
        })
        return Array.from(byName.values())
        })
    }

    function removeFile(name: string) {
        setFiles((current) =>
        current.filter((file) => file.name !== name)
        )
    }

    function handleConvertFileCVS() {
        if (!canSubmit) return
    }


    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent
                className="estilo_dialog flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-6 data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-xl"
            >


            <AlertDialogHeader className="border-b pb-4">
                <AlertDialogMedia className="bg-primary text-primary-foreground">
                    <FileCode />
                </AlertDialogMedia>

                <AlertDialogTitle className="text-lg font-semibold tracking-tight">
                    Unir varios TXT aun CVS
                </AlertDialogTitle>

                <AlertDialogDescription>
                    Sube tus archivos TXT y une tus archivos a un CVS, todos deben de tener las mismas columnas.
                </AlertDialogDescription>
            </AlertDialogHeader>

            {/* CONTENT */}
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto py-5">
                {/* STEP 1: FILES */}
                <section className="flex flex-col gap-3">
                    <SectionLabel step={1}>
                    Archivos .txt
                    </SectionLabel>
                    <label
                    htmlFor="txtFiles"
                    onDragOver={(event) => {
                        event.preventDefault()
                        setIsDragging(true)
                        }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={(event) => {
                            event.preventDefault()
                            setIsDragging(false)
                            
                            addFiles(
                                onlyTxt(event.dataTransfer.files)
                            )
                        }}
                        className={cn(
                            "group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/40 px-4 py-6 text-center transition-colors hover:border-foreground/30 hover:bg-muted has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                            isDragging && "border-primary bg-muted"
                        )}
                        style={{ height: '200px' }}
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
                        Solo archivos .txt · Puedes seleccionar varios
                        </span>

                    </div>

                    <input
                        id="txtFiles"
                        type="file"
                        accept=".txt,text/plain"
                        multiple
                        className="sr-only"
                        onChange={(event) => {
                            addFiles(onlyTxt(event.target.files))
                            event.target.value = ""
                        }}
                        />

                    </label>
                    {files.length > 0 && (
                        <ul className="flex max-h-32 flex-col divide-y overflow-y-auto rounded-lg border">
                            {
                                files.map((file) => (
                            
                            <li
                            key={file.name}
                            className="flex items-center gap-3 px-3 py-2"
                            >

                            <FileText className="size-4 shrink-0 text-muted-foreground" />

                            <span className="min-w-0 flex-1 truncate text-sm">
                            {file.name}
                            </span>

                            <Badge
                            variant="secondary"
                            className="font-mono"
                            >
                            {formatBytes(file.size)}
                            </Badge>

                            <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => removeFile(file.name)}
                            aria-label={`Quitar ${file.name}`}
                            >
                            <X />
                            </Button>

                        </li>

                                ))
                            }
                    </ul>
                    )}
                </section>
            </div>

            <AlertDialogFooter className="mx-0 mb-0 items-center bg-transparent p-0 pt-4 sm:justify-between">
                 <span
            role={error ? "alert" : undefined}
            aria-live="polite"
            className={cn(
              "text-xs text-muted-foreground",
              error && "text-destructive"
            )}
          >
            {error ??
              (files.length === 0
                ? "Ningún archivo seleccionado"
                : `${files.length} ${files.length === 1 ? "archivo listo" : "archivos listos"} · Se generarán archivos TXT`
              )
            }
          </span>

          <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">

            <AlertDialogCancel>
              Cancelar
            </AlertDialogCancel>

            <Button
              onClick={handleConvertFileCVS}
              disabled={!canSubmit}
            >

              <Download data-icon="inline-start" />

              {isProcessing
                ? "Procesando..."
                : "Convertir y descargar"
              }

            </Button>

          </div>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    );
}