export type SplitBy = "comma" | "newline"
export type WriteFormat = "plain" | "quoted"
export type QuotedEnding = "comma" | "newline" | "delimited"
export type DelimiterStyle = "double-quotes" | "parentheses" | "brackets"

export type PartitionOptions = {
  files: File[]
  splitBy: SplitBy
  writeFormat: WriteFormat
  quotedEnding?: QuotedEnding
  delimiterStyle?: DelimiterStyle
  linesPerFile: number
}

export type PartitionedFile = {
  fileName: string
  content: string
  lineCount: number
  rangeStart: number
  rangeEnd: number
}

export type PartitionResult = {
  files: PartitionedFile[]
  valueCount: number
}

export type PartitionEstimate = {
  totalLines: number
  totalFiles: number
  items: { name: string; lines: number; parts: number; fileNames: string[] }[]
}

function splitValues(text: string, splitBy: SplitBy) {
  const pattern = splitBy === "comma" ? /,/ : /\r?\n/
  return text
    .split(pattern)
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
}

export function countValues(text: string, splitBy: SplitBy) {
  return splitValues(text, splitBy).length
}

function baseName(fileName: string) {
  return fileName.replace(/\.txt$/i, "")
}

function partName(name: string, index: number) {
  return `${name}${index}.txt`
}

function formatValue(
  value: string,
  writeFormat: WriteFormat,
  quotedEnding: QuotedEnding,
  delimiterStyle: DelimiterStyle
) {
  if (writeFormat === "plain") return value
  if (quotedEnding === "delimited") {
    if (delimiterStyle === "parentheses") return `(${value})`
    if (delimiterStyle === "brackets") return `[${value}]`
    return `"${value}"`
  }
  return quotedEnding === "comma" ? `'${value}',` : `'${value}'`
}

export async function estimatePartition({
  files,
  splitBy,
  linesPerFile,
}: {
  files: File[]
  splitBy: SplitBy
  linesPerFile: number
}): Promise<PartitionEstimate> {
  const items: PartitionEstimate["items"] = []
  let totalLines = 0
  let totalFiles = 0

  for (const file of files) {
    const lines = countValues(await file.text(), splitBy)
    const parts = Math.ceil(lines / linesPerFile)
    const name = baseName(file.name)
    items.push({
      name: file.name,
      lines,
      parts,
      fileNames: Array.from({ length: parts }, (_, i) => partName(name, i + 1)),
    })
    totalLines += lines
    totalFiles += parts
  }

  return { totalLines, totalFiles, items }
}

export async function partitionTxtFiles({
  files,
  splitBy,
  writeFormat,
  quotedEnding = "comma",
  delimiterStyle = "double-quotes",
  linesPerFile,
}: PartitionOptions): Promise<PartitionResult> {
  const parts: PartitionedFile[] = []
  let valueCount = 0

  for (const file of files) {
    const values = splitValues(await file.text(), splitBy).map((value) =>
      formatValue(value, writeFormat, quotedEnding, delimiterStyle)
    )
    const totalLineas = values.length
    if (totalLineas === 0) continue

    const totalArchivos = Math.ceil(totalLineas / linesPerFile)
    const name = baseName(file.name)

    for (let i = 0; i < totalArchivos; i++) {
      const inicio = i * linesPerFile
      const fin = Math.min(inicio + linesPerFile, totalLineas)
      const subLineas = values.slice(inicio, fin)

      parts.push({
        fileName: partName(name, i + 1),
        content: `${subLineas.join("\n")}\n`,
        lineCount: subLineas.length,
        rangeStart: inicio + 1,
        rangeEnd: fin,
      })
      valueCount += subLineas.length
    }
  }

  return { files: parts, valueCount }
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadTextFile(fileName: string, content: string) {
  downloadBlob(new Blob([content], { type: "text/plain;charset=utf-8" }), fileName)
}

export function downloadAllTextFiles(parts: PartitionedFile[]) {
  parts.forEach((part) => downloadTextFile(part.fileName, part.content))
}
