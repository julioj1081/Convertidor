"use client"

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Download, FileCode, FileSpreadsheet, FileText, UploadCloud, X } from "lucide-react"
import { strToU8, zipSync } from "fflate"
import { useState } from "react"
import { cn } from "@/lib/utils"
import { downloadBlob } from "@/lib/partition"

type CombinedResult = {
  files: File[]
}

type TxtCVSDialogProps = {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onCombined?: (result: CombinedResult) => void
}

type OutputFormat = "csv" | "xlsx"

type ConversionResult = {
  file: File
  rows: number
  columns: number
  format: OutputFormat
}

const OUTPUT_BASE_NAME = "txt_unidos"

const formatOptions = [
  {
    value: "csv" as const,
    title: "CSV para Excel",
    extension: ".csv",
    description: "Archivo CSV UTF-8 con BOM, separado por comas y compatible con Excel.",
  },
  {
    value: "xlsx" as const,
    title: "Libro de Excel",
    extension: ".xlsx",
    description: "Archivo Excel nativo con una hoja y encabezado resaltado.",
  },
]

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function detectDelimiter(firstLine: string) {
  if (firstLine.includes("\t")) return "\t"
  if (firstLine.includes(";")) return ";"
  if (firstLine.includes(",")) return ","
  return "\t"
}

function parseRows(content: string, delimiter: string) {
  const normalized = content.replace(/^\uFEFF/, "")
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let inQuotes = false

  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i]

    if (char === '"') {
      if (inQuotes && normalized[i + 1] === '"') {
        field += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (char === delimiter && !inQuotes) {
      row.push(field.trim())
      field = ""
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && normalized[i + 1] === "\n") i++
      row.push(field.trim())
      if (row.some((cell) => cell.length > 0)) rows.push(row)
      row = []
      field = ""
    } else {
      field += char
    }
  }

  row.push(field.trim())
  if (row.some((cell) => cell.length > 0)) rows.push(row)

  return rows
}

function isSameHeader(a: string[], b: string[]) {
  return (
    a.length === b.length &&
    a.every((cell, index) =>
      cell.trim().toLowerCase() === b[index].trim().toLowerCase()
    )
  )
}

function normalizeRow(
  row: string[],
  columnCount: number,
  fileName: string,
  lineNumber: number
) {
  if (row.length > columnCount) {
    throw new Error(
      `${fileName} (fila ${lineNumber}) tiene ${row.length} columnas, se esperaban ${columnCount}.`
    )
  }

  return [...row, ...Array(columnCount - row.length).fill("")]
}

function escapeCsvCell(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function columnName(index: number) {
  let name = ""
  let current = index + 1

  while (current > 0) {
    const remainder = (current - 1) % 26
    name = String.fromCharCode(65 + remainder) + name
    current = Math.floor((current - 1) / 26)
  }

  return name
}

function escapeXml(value: string) {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

function createXlsxBlob(rows: string[][]) {
  const sheetRows = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, colIndex) => {
          const style = rowIndex === 0 ? ' s="1"' : ""
          return `<c r="${columnName(colIndex)}${rowIndex + 1}" t="inlineStr"${style}><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`
        })
        .join("")

      return `<row r="${rowIndex + 1}">${cells}</row>`
    })
    .join("")

  const lastColumn = columnName(rows[0].length - 1)
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Datos" sheetId="1" r:id="rId1"/></sheets></workbook>`
  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`
  const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${lastColumn}${rows.length}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${sheetRows}</sheetData></worksheet>`

  const bytes = zipSync({
    "[Content_Types].xml": strToU8(contentTypes),
    "_rels/.rels": strToU8(rootRels),
    "xl/workbook.xml": strToU8(workbook),
    "xl/_rels/workbook.xml.rels": strToU8(workbookRels),
    "xl/worksheets/sheet1.xml": strToU8(worksheet),
    "xl/styles.xml": strToU8(styles),
  })

  return new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  })
}

async function buildOutputFile(fileList: File[], format: OutputFormat) {
  let headers: string[] | null = null
  const allRows: string[][] = []

  for (const file of fileList) {
    const content = await file.text()
    const firstLine = content.replace(/^\uFEFF/, "").split(/\r?\n/)[0] ?? ""
    const rows = parseRows(content, detectDelimiter(firstLine))

    if (rows.length === 0) continue

    if (headers === null) {
      headers = rows[0]
      allRows.push(headers)

      rows.slice(1).forEach((row, index) => {
        allRows.push(normalizeRow(row, headers!.length, file.name, index + 2))
      })
    } else {
      const start = isSameHeader(rows[0], headers) ? 1 : 0

      rows.slice(start).forEach((row, index) => {
        allRows.push(normalizeRow(row, headers!.length, file.name, index + start + 1))
      })
    }
  }

  if (headers === null || allRows.length <= 1) {
    throw new Error(
      "Los archivos seleccionados no contienen encabezado ni filas de datos válidas."
    )
  }

  const blob =
    format === "xlsx"
      ? createXlsxBlob(allRows)
      : new Blob(
          [
            "\uFEFF" +
              allRows
                .map((row) => row.map(escapeCsvCell).join(","))
                .join("\r\n") +
              "\r\n",
          ],
          { type: "text/csv;charset=utf-8;" }
        )

  const selected = formatOptions.find((option) => option.value === format)!

  return {
    file: new File([blob], `${OUTPUT_BASE_NAME}${selected.extension}`, {
      type: blob.type,
    }),
    rows: allRows.length - 1,
    columns: headers.length,
    format,
  }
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

export const Alert_txt_union_cvs = ({open = false, onOpenChange, onCombined}: TxtCVSDialogProps) => {
    const [files, setFiles] = useState<File[]>([]);
    const [isProcessing, setIsProcessing] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<ConversionResult | null>(null);
    const [outputFormat, setOutputFormat] = useState<OutputFormat>("csv");
    const canSubmit = files.length > 0 && !isProcessing;

    // ------------------------------------------------
    // FILE MANAGEMENT
    // ------------------------------------------------

    function addFiles(incoming: File[]) {
        setError(null)
        setResult(null)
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

    function removeFile(index: number) {
        setError(null)
        setResult(null)
        setFiles((current) => current.filter((_, i) => i !== index))
    }

    function clearFiles() {
        setError(null)
        setResult(null)
        setFiles([])
    }

    function handleDownload() {
        if (!result) return
        downloadBlob(result.file, result.file.name)
    }

    async function handleConvertFileCVS() {
        if (result) {
            handleDownload()
            return
        }

        if (!canSubmit) return

        setError(null)
        setIsProcessing(true)

        try {
            const converted = await buildOutputFile(files, outputFormat)
            setResult(converted)
            downloadBlob(converted.file, converted.file.name)
            onCombined?.({ files: [converted.file] })
        } catch (err) {
            console.error("Error al unir TXT a CSV:", err)
            setError(
                err instanceof Error
                    ? err.message
                    : "No se pudieron procesar los archivos. Inténtalo de nuevo."
            )
        } finally {
            setIsProcessing(false)
        }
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
                    Unir varios TXT a CSV o Excel
                </AlertDialogTitle>

                <AlertDialogDescription>
                    Sube uno o varios archivos TXT y descarga un solo archivo en CSV o Excel. Todos deben tener las mismas columnas.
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
                            {
                                files.map((file, index) => (
                            
                            <li
                            key={`${file.name}-${index}`}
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

                                ))
                            }
                    </ul>
                    )}

                </section>

                {/* STEP 2: OUTPUT FORMAT */}
                <section className="flex flex-col gap-3">
                    <SectionLabel step={2}>
                        Formato de descarga
                    </SectionLabel>

                    <RadioGroup
                        value={outputFormat}
                        onValueChange={(value) => {
                            setOutputFormat(value as OutputFormat)
                            setResult(null)
                        }}
                        className="gap-2"
                    >
                        {formatOptions.map((option) => (
                            <Label
                                key={option.value}
                                htmlFor={`output-${option.value}`}
                                className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal transition-colors hover:bg-muted/60 has-data-checked:border-primary has-data-checked:bg-muted/60"
                            >
                                <RadioGroupItem
                                    id={`output-${option.value}`}
                                    value={option.value}
                                />

                                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                    <span className="text-sm font-medium">
                                        {option.title}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        {option.description}
                                    </span>
                                </div>

                                <Badge variant="secondary" className="font-mono">
                                    {option.extension}
                                </Badge>
                            </Label>
                        ))}
                    </RadioGroup>

                    {result && (
                        <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3">
                            <div className="flex min-w-0 items-center gap-2">
                                <FileSpreadsheet className="size-4 shrink-0 text-primary" />
                                <div className="flex min-w-0 flex-col">
                                    <span className="truncate text-sm font-medium">
                                        {result.file.name}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        {result.rows} {result.rows === 1 ? "fila" : "filas"} · {result.columns} columnas · Listo para descargar
                                    </span>
                                </div>
                            </div>

                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="btn-run"
                                onClick={handleDownload}
                            >
                                <Download data-icon="inline-start" />
                                Descargar
                            </Button>
                        </div>
                    )}
                </section>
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
              (result
                ? `Archivo generado · ${result.rows} ${result.rows === 1 ? "fila" : "filas"} · ${result.file.name}`
                : files.length === 0
                  ? "Ningún archivo seleccionado"
                  : `${files.length} ${files.length === 1 ? "archivo listo" : "archivos listos"} · Se generará un solo ${formatOptions.find((option) => option.value === outputFormat)!.extension}`
              )
            }
          </span>

          <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">

            <AlertDialogCancel variant='destructive' className='destructive'>
              Cancelar
            </AlertDialogCancel>

            <Button
              className="btn-run"
              onClick={handleConvertFileCVS}
              disabled={!canSubmit && !result}
            >

              <Download data-icon="inline-start" />

              {isProcessing
                ? "Procesando..."
                : result
                  ? result.format === "xlsx"
                    ? "Descargar Excel"
                    : "Descargar CSV"
                  : "Convertir y descargar"
              }

            </Button>

          </div>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    );
}