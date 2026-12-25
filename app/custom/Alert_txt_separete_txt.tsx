
"use client"

import { useState } from "react"

import {
  AlignLeft,
  CornerDownLeft,
  Download,
  FileText,
  Margin,
  MarginTop,
  Minus,
  Plus,
  Scissors,
  UploadCloud,
  X,
} from "lucide-react"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { cn } from "@/lib/utils"

// --------------------------------------------------
// TYPES
// --------------------------------------------------

type SplitBy = "comma" | "newline"

type OutputFormat =
  | "single"
  | "double"
  | "parentheses"
  | "brackets"
  | "braces"
  | "plain"

type LineEnding = "comma" | "newline"

type PartitionResult = {
  files: File[]
}

type PartitionTxtDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPartitioned?: (result: PartitionResult) => void
}

// --------------------------------------------------
// CONFIGURATION
// --------------------------------------------------

const splitOptions = [
  {
    value: "comma" as const,
    title: "Separar por coma",
    token: ",",
    description: "Cada segmento separado por coma se convierte en un registro.",
    icon: Scissors,
  },
  {
    value: "newline" as const,
    title: "Separar por salto de línea",
    token: "\\n",
    description: "Cada línea del documento se convierte en un registro.",
    icon: CornerDownLeft,
  },
]

const outputOptions = [
  {
    value: "single" as const,
    title: "Comillas simples",
    open: "'",
    close: "'",
    preview: "'valor1'",
  },
  {
    value: "double" as const,
    title: "Comillas dobles",
    open: '"',
    close: '"',
    preview: '"valor1"',
  },
  {
    value: "parentheses" as const,
    title: "Paréntesis",
    open: "(",
    close: ")",
    preview: "(valor1)",
  },
  {
    value: "brackets" as const,
    title: "Corchetes",
    open: "[",
    close: "]",
    preview: "[valor1]",
  },
  {
    value: "braces" as const,
    title: "Llaves",
    open: "{",
    close: "}",
    preview: "{valor1}",
  },
  {
    value: "plain" as const,
    title: "Sin delimitadores",
    open: "",
    close: "",
    preview: "valor1",
  },
]

const endingOptions = [
  {
    value: "comma" as const,
    title: "Con coma",
    description: "Agrega una coma al final de cada registro.",
    token: ",",
  },
  {
    value: "newline" as const,
    title: "Solo salto de línea",
    description: "Cada registro termina únicamente con un salto de línea.",
    token: "\\n",
  },
]

// --------------------------------------------------
// UTILITIES
// --------------------------------------------------

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function onlyTxt(list: FileList | null) {
  return Array.from(list ?? []).filter((file) =>
    file.name.toLowerCase().endsWith(".txt")
  )
}

function formatLine(
  value: string,
  format: OutputFormat,
  ending: LineEnding
) {
  const option = outputOptions.find(
    (item) => item.value === format
  )

  if (!option) return value

  const formatted = `${option.open}${value}${option.close}`

  return ending === "comma"
    ? `${formatted},`
    : formatted
}

function parseContent(content: string, splitBy: SplitBy) {
  const normalized = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n")

  const records =
    splitBy === "comma"
      ? normalized.split(",")
      : normalized.split("\n")

  return records
    .map((record) => record.trim())
    .filter((record) => record.length > 0)
}

function createOutputFiles(
  originalFile: File,
  records: string[],
  linesPerFile: number,
  format: OutputFormat,
  ending: LineEnding
): File[] {
  const chunks: string[][] = []

  for (let i = 0; i < records.length; i += linesPerFile) {
    chunks.push(records.slice(i, i + linesPerFile))
  }

  const baseName = originalFile.name.replace(/\.txt$/i, "")

  return chunks.map((chunk, index) => {
    const content = chunk
      .map((record) => formatLine(record, format, ending))
      .join("\n")

    return new File(
      [content],
      `${baseName}_parte_${index + 1}.txt`,
      {
        type: "text/plain;charset=utf-8",
      }
    )
  })
}

function downloadAllTextFiles(files: File[]) {
  files.forEach((file) => {
    const url = URL.createObjectURL(file)
    const link = document.createElement("a")

    link.href = url
    link.download = file.name

    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    setTimeout(() => URL.revokeObjectURL(url), 1000)
  })
}

// --------------------------------------------------
// SECTION LABEL
// --------------------------------------------------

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

// --------------------------------------------------
// MAIN COMPONENT
// --------------------------------------------------

export function Alert_txt_separete_txt({
  open,
  onOpenChange,
  onPartitioned,
}: PartitionTxtDialogProps) {

  const [files, setFiles] = useState<File[]>([])
  const [isDragging, setIsDragging] = useState(false)

  const [splitBy, setSplitBy] = useState<SplitBy>("newline")

  const [outputFormat, setOutputFormat] =
    useState<OutputFormat>("single")

  const [lineEnding, setLineEnding] =
    useState<LineEnding>("comma")

  const [linesPerFile, setLinesPerFile] = useState("10")

  const [error, setError] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)

  // ------------------------------------------------
  // VALIDATIONS
  // ------------------------------------------------

  const parsedLines = Number.parseInt(linesPerFile, 10)

  const isLinesValid =
    Number.isFinite(parsedLines) && parsedLines >= 1

  const canSubmit =
    files.length > 0 && isLinesValid && !isProcessing

  const selectedFormat = outputOptions.find(
    (option) => option.value === outputFormat
  )!

  const selectedEnding = endingOptions.find(
    (option) => option.value === lineEnding
  )!

  // ------------------------------------------------
  // PREVIEW
  // ------------------------------------------------

  const preview = [
    formatLine("valor1", outputFormat, lineEnding),
    formatLine("valor2", outputFormat, lineEnding),
    formatLine("valor3", outputFormat, lineEnding),
  ].join("\n")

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

  function stepLines(delta: number) {
    const base = isLinesValid ? parsedLines : 0

    setLinesPerFile(
      String(Math.max(1, base + delta))
    )
  }

  // ------------------------------------------------
  // PARTITION PROCESS
  // ------------------------------------------------

  async function handlePartition() {
    if (!canSubmit) return

    setError(null)
    setIsProcessing(true)

    try {
      const generatedFiles: File[] = []

      for (const file of files) {
        const content = await file.text()

        const records = parseContent(content, splitBy)

        if (records.length === 0) continue

        const outputFiles = createOutputFiles(
          file,
          records,
          parsedLines,
          outputFormat,
          lineEnding
        )

        generatedFiles.push(...outputFiles)
      }

      if (generatedFiles.length === 0) {
        setError(
          "Los archivos seleccionados no contienen registros válidos."
        )
        return
      }

      downloadAllTextFiles(generatedFiles)

      onPartitioned?.({
        files: generatedFiles,
      })

      onOpenChange(false)

    } catch (err) {
      console.error("Error al particionar TXT:", err)

      setError(
        "No se pudieron procesar los archivos. Inténtalo de nuevo."
      )
    } finally {
      setIsProcessing(false)
    }
  }

  // ------------------------------------------------
  // RENDER
  // ------------------------------------------------

  return (
    <AlertDialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <AlertDialogContent
        className="estilo_dialog flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-6 data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-xl"
      >

        {/* HEADER */}

        <AlertDialogHeader className="border-b pb-4">

          <AlertDialogMedia className="bg-primary text-primary-foreground">
            <Scissors />
          </AlertDialogMedia>

          <AlertDialogTitle className="text-lg font-semibold tracking-tight">
            Separar / Particionar TXT
          </AlertDialogTitle>

          <AlertDialogDescription>
            Sube tus archivos TXT y configura cómo deseas
            separar y transformar sus registros.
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

                {files.map((file) => (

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

                ))}

              </ul>

            )}

          </section>

          {/* STEP 2: OUTPUT FORMAT */}

          <section className="flex flex-col gap-3">

            <SectionLabel step={2}>
              Formato de conversión
            </SectionLabel>

            <RadioGroup
              value={outputFormat}
              onValueChange={(value) =>
                setOutputFormat(value as OutputFormat)
              }
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >

              {outputOptions.map((option) => (

                <Label
                  key={option.value}
                  htmlFor={`format-${option.value}`}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal transition-colors hover:bg-muted/60 has-data-checked:border-primary has-data-checked:bg-muted/60"
                >

                  <RadioGroupItem
                    id={`format-${option.value}`}
                    value={option.value}
                  />

                  <span className="flex-1 text-sm font-medium">
                    {option.title}
                  </span>

                  <kbd className="rounded border bg-background px-2 py-1 font-mono text-xs text-muted-foreground">
                    {option.open || "∅"}
                    valor
                    {option.close || ""}
                  </kbd>

                </Label>

              ))}

            </RadioGroup>

            {/* STEP 3: LINE ENDING */}

            <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3">

              <SectionLabel step={3}>
                Terminación de cada registro
              </SectionLabel>

              <RadioGroup
                value={lineEnding}
                onValueChange={(value) =>
                  setLineEnding(value as LineEnding)
                }
                className="gap-2"
              >

                {endingOptions.map((option) => (

                  <Label
                    key={option.value}
                    htmlFor={`ending-${option.value}`}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 font-normal transition-colors hover:bg-muted/60 has-data-checked:border-primary has-data-checked:bg-muted/60"
                  >

                    <RadioGroupItem
                      id={`ending-${option.value}`}
                      value={option.value}
                      style={{marginTop: '1em', marginLeft: '0.5em'}}
                    />

                    <div className="flex flex-1 flex-col gap-1">

                      <span className="text-sm font-medium">
                        {option.title}
                      </span>

                      <span className="text-xs text-muted-foreground">
                        {option.description}
                      </span>

                    </div>

                    <kbd className="rounded border bg-background px-1.5 py-0.5 font-mono text-xs text-muted-foreground" style={{marginTop: '1em', marginRight: '1.5em'}}>
                      {option.token}
                    </kbd>

                  </Label>

                ))}

              </RadioGroup>

            </div>

            {/* PREVIEW */}

            <div className="flex flex-col gap-2 rounded-lg border p-3">

              <div className="flex items-center justify-between">

                <span className="text-sm font-medium">
                  Vista previa
                </span>

                <Badge variant="secondary">
                  {selectedFormat.title}
                </Badge>

              </div>

              <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-xs leading-relaxed">
                {preview}
              </pre>

              <p className="text-xs text-muted-foreground">
                {selectedFormat.title} · {selectedEnding.title}
              </p>

            </div>

          </section>

          {/* STEP 4: LINES PER FILE */}

          <section className="flex flex-col gap-3">

            <SectionLabel step={4}>
              <label htmlFor="linesPerFile">
                Registros por archivo
              </label>
            </SectionLabel>

            <div className="flex items-center gap-2">

              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => stepLines(-100)}
                aria-label="Restar 100 registros"
              >
                <Minus />
              </Button>

              <Input
                id="linesPerFile"
                type="number"
                inputMode="numeric"
                min={1}
                value={linesPerFile}
                onChange={(event) =>
                  setLinesPerFile(event.target.value)
                }
                aria-invalid={!isLinesValid}
                className="text-center font-mono tabular-nums"
              />

              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => stepLines(100)}
                aria-label="Sumar 100 registros"
              >
                <Plus />
              </Button>

            </div>

            <p className={cn(
              "text-xs text-muted-foreground",
              !isLinesValid && "text-destructive"
            )}>
              {isLinesValid
                ? `Cada archivo generado tendrá como máximo ${parsedLines.toLocaleString("es")} registros.`
                : "Ingresa un número mayor o igual a 1."
              }
            </p>

          </section>

        </div>

        {/* FOOTER */}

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
              onClick={handlePartition}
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
  )
}
