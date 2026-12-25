import { useState, useRef, useCallback } from "react";

import { examplesByMode } from "../layouts"

export const modes = [
  { value: "json-to-cs", label: "JSON → MODEL C#" },
  { value: "json-to-ts", label: "TXT TABLE → JSON MONGO" },
  { value: "txt-table-to-sql", label: "TXT TABLE → SQL TABLE (INSERT OR UPDATE)" },
  { value: "txt-sql-to-json-cs", label: "TXT SQL TABLE → JSON OR MODEL CS" },
]

const pascalCase = (value: string) =>
  value
    .split("_")
    .map((word) => word.slice(0, 1).toUpperCase() + word.slice(1).toLowerCase())
    .join("")

const primitiveType = (value: unknown): string => {
  if (typeof value === "boolean") return "bool"
  if (typeof value === "number") return Number.isInteger(value) ? "int" : "double"
  if (typeof value === "string") return "string"
  return "object"
}

const jsonToCSharpModel = (source: string, className = "Input"): string => {
  const data = JSON.parse(source)
  if (!data) throw new Error("Empty JSON")
  const sample = Array.isArray(data) ? data[0] : data
  if (sample === null || typeof sample !== "object" || Array.isArray(sample)) {
    throw new Error("Invalid JSON object")
  }

  const classes: string[] = []
  const seen = new Set<string>()

  const buildClass = (obj: Record<string, unknown>, name: string) => {
    if (seen.has(name)) return
    seen.add(name)

    const lines = [`public class ${name}`, "{"]
    for (const [key, value] of Object.entries(obj)) {
      const propName = pascalCase(key)
      if (value !== null && typeof value === "object" && !Array.isArray(value)) {
        lines.push(`    public ${propName} ${propName} { get; set; }`)
      } else if (Array.isArray(value)) {
        const first = value.find((v) => v !== null && v !== undefined)
        if (first !== null && typeof first === "object" && !Array.isArray(first)) {
          lines.push(`    public List<${propName}> ${propName} { get; set; }`)
        } else {
          lines.push(`    public List<${primitiveType(first)}> ${propName} { get; set; }`)
        }
      } else {
        lines.push(`    public ${primitiveType(value)} ${propName} { get; set; }`)
      }
    }
    lines.push("}")
    classes.push(lines.join("\n"))

    for (const [key, value] of Object.entries(obj)) {
      const propName = pascalCase(key)
      if (value !== null && typeof value === "object" && !Array.isArray(value)) {
        buildClass(value as Record<string, unknown>, propName)
      } else if (Array.isArray(value)) {
        const first = value.find((v) => v !== null && typeof v === "object" && !Array.isArray(v))
        if (first && typeof first === "object" && !Array.isArray(first)) {
          buildClass(first as Record<string, unknown>, propName)
        }
      }
    }
  }

  buildClass(sample as Record<string, unknown>, className)
  return classes.join("\n\n")
}

export type MongoAction = "insert" | "update" | "delete" | "find"
export type SqlAction = "insert" | "update" | "delete"

const parseDelimited = (source: string, separator: string): string[][] => {
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let inQuotes = false

  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (char === '"') {
      if (inQuotes && source[i + 1] === '"') {
        field += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (char === separator && !inQuotes) {
      row.push(field)
      field = ""
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && source[i + 1] === "\n") i++
      row.push(field)
      if (!(row.length === 1 && row[0].trim() === "")) rows.push(row)
      row = []
      field = ""
    } else {
      field += char
    }
  }
  row.push(field)
  if (!(row.length === 1 && row[0].trim() === "")) rows.push(row)
  return rows
}

const txtToSql = (
  source: string,
  tableName: string,
  operation: SqlAction
): string => {
  const firstLine = source.split(/\r?\n/)[0] ?? ""
  const separator = firstLine.includes("\t") ? "\t" : ","
  const lines = parseDelimited(source, separator)
  if (lines.length === 0 || lines[0].length === 0) {
    throw new Error("Empty input")
  }
  const headers = lines[0]
  const columnTypes = Object.fromEntries(
    headers.map((header, index) => [
      header,
      detectColumnType(lines.slice(1).map((row) => row[index] ?? "")),
    ])
  ) as Record<string, "int" | "datetime" | "nvarchar">

  const output: string[] = []
  for (const row of lines.slice(1)) {
    if (row.length !== headers.length) continue
    const formattedValues = headers.map((header, index) =>
      columnTypes[header] === "int"
        ? row[index]
        : `'${row[index].replace(/'/g, "''")}'`
    )
    if (operation === "insert") {
      output.push(
        `SET IDENTITY_INSERT ${tableName} ON;\n` +
          `INSERT INTO ${tableName} (${headers.join(", ")}) VALUES (${formattedValues.join(", ")});\n` +
          `SET IDENTITY_INSERT ${tableName} OFF;\n` +
          `GO`
      )
    } else if (operation === "update") {
      const setClause = headers
        .slice(1)
        .map((header, index) => `${header} = ${formattedValues[index + 1]}`)
        .join(", ")
      output.push(
        `UPDATE ${tableName} SET ${setClause} WHERE ${headers[0]} = ${formattedValues[0]};`
      )
    } else {
      output.push(
        `DELETE FROM ${tableName} WHERE ${headers[0]} = ${formattedValues[0]};`
      )
    }
  }
  return output.join("\n")
}

const detectColumnType = (values: string[]): "int" | "datetime" | "nvarchar" => {
  const nonEmpty = values.filter((value) => value.trim() !== "")
  if (nonEmpty.length === 0) return "nvarchar"
  if (nonEmpty.every((value) => /^-?\d+$/.test(value.trim()))) return "int"
  if (nonEmpty.every((value) => /^\d{4}-\d{2}-\d{2}([T\s].*)?$/.test(value.trim()))) {
    return "datetime"
  }
  return "nvarchar"
}

const formatMongoValue = (value: number | string): string =>
  typeof value === "number"
    ? String(value)
    : value.startsWith("ISODate(")
      ? value
      : `"${value.replace(/"/g, '\\"')}"`

const txtToMongo = (
  source: string,
  tableName: string,
  operation: MongoAction
): string => {
  const lines = source.split(/\r?\n/)
  if (lines.length === 0 || lines[0].trim() === "") {
    throw new Error("Empty input")
  }
  const headers = lines[0].trim().split("\t")
  const columnTypes = Object.fromEntries(
    headers.map((header, index) => [
      header,
      detectColumnType(lines.slice(1).map((line) => line.trim().split("\t")[index] ?? "")),
    ])
  ) as Record<string, "int" | "datetime" | "nvarchar">

  const documents: Record<string, number | string>[] = []
  for (const line of lines.slice(1)) {
    const row = line.trim().split("\t")
    if (row.length !== headers.length) continue
    const doc: Record<string, number | string> = {}
    for (const [index, header] of headers.entries()) {
      const value = row[index]
      if (columnTypes[header] === "int") {
        const parsed = Number(value)
        doc[header] = Number.isInteger(parsed) && value.trim() !== "" ? parsed : value
      } else if (columnTypes[header] === "datetime") {
        doc[header] = `ISODate('${value}')`
      } else {
        doc[header] = value
      }
    }
    documents.push(doc)
  }

  const output = [`// Operación: ${operation}`]
  if (operation === "insert") {
    output.push(`db.${tableName}.insertMany([`)
    documents.forEach((doc, index) => {
      const items = Object.entries(doc).map(
        ([key, value]) => `"${key}": ${formatMongoValue(value)}`
      )
      output.push(`  { ${items.join(", ") } }${index < documents.length - 1 ? "," : ""}`)
    })
    output.push("]);")
  } else {
    const idField = headers[0]
    for (const doc of documents) {
      const filterStr = `{ "${idField}": ${formatMongoValue(doc[idField])} }`
      if (operation === "update") {
        const setItems = Object.entries(doc)
          .filter(([key]) => key !== idField)
          .map(([key, value]) => `"${key}": ${formatMongoValue(value)}`)
        const setObj = `{${setItems.join(", ")}}`
        output.push(`db.${tableName}.updateOne(${filterStr}, {$set: ${setObj}});`)
      } else if (operation === "delete") {
        output.push(`db.${tableName}.deleteOne(${filterStr});`)
      } else {
        output.push(`db.${tableName}.find(${filterStr});`)
      }
    }
  }
  return output.join("\n")
}

const inferCSharpType = (value: string): string => {
  if (/^-?\d+$/.test(value)) return "int"
  if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(value)) return "double"
  if (/^\d{4}-\d{2}-\d{2}/.test(value) && !Number.isNaN(Date.parse(value))) {
    return "DateTime"
  }
  return "string"
}

const parseTxtTable = (source: string): { headers: string[]; data: Record<string, string>[] } => {
  const lines = source.split(/\r?\n/)
  if (lines.length < 2) throw new Error("Empty input")
  const headers = lines[0].trim().split("\t")
  const data = lines
    .slice(1)
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const values = line.trim().split("\t")
      return Object.fromEntries(
        headers.map((header, index) => [header, values[index] ?? ""])
      )
    })
  return { headers, data }
}

const txtToJson = (source: string): string =>
  JSON.stringify(parseTxtTable(source).data, null, 2)

const txtToCSharp = (source: string, className = "Input"): string => {
  const { headers, data } = parseTxtTable(source)
  const types: Record<string, string> = {}
  for (const header of headers) {
    const firstValue = data.map((item) => item[header]).find((value) => value !== "")
    types[header] = firstValue ? inferCSharpType(firstValue) : "string"
  }
  const lines = [`public class ${className}`, "{"]
  for (const header of headers) {
    const propName = header.slice(0, 1).toUpperCase() + header.slice(1)
    lines.push(`    public ${types[header]} ${propName} { get; set; }`)
  }
  lines.push("}")
  return lines.join("\n")
}

export function LineNumbers({
  id,
  value,
  lineRef,
}: {
  id: string
  value: string
  lineRef: React.RefObject<HTMLDivElement | null>
}) {
  const count = value.split("\n").length
  return (
    <div className="line-numbers" id={id} ref={lineRef}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>{i + 1}</div>
      ))}
    </div>
  )
}

export const usePage = () => {
  const [mode, setMode] = useState(modes[0].value)
  const [pendingMode, setPendingMode] = useState<string | null>(null)
  const [sqlAction, setSqlAction] = useState<SqlAction | null>(null)
  const [mongoAction, setMongoAction] = useState<MongoAction | null>(null)
  const [sqlToChoice, setSqlToChoice] = useState<"json" | "cs" | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [inputCode, setInputCode] = useState(examplesByMode[modes[0].value])
  const [outputCode, setOutputCode] = useState("")
  const [cursor, setCursor] = useState({ ln: 1, col: 1 })
  const [status, setStatus] = useState("Listo")
  const [outputReadOnly, setOutputReadOnly] = useState(false)
  const [isDragging, setIsDragging] = useState(false)

  const inputLinesRef = useRef<HTMLDivElement | null>(null)
  const outputLinesRef = useRef<HTMLDivElement | null>(null)
  const workspaceRef = useRef<HTMLElement | null>(null)
  const leftPaneRef = useRef<HTMLElement | null>(null)
  const draggingRef = useRef(false)
  const statusTimerRef = useRef<number | null>(null)

  const updateCursor = useCallback((textarea: HTMLTextAreaElement) => {
    const text = textarea.value.substring(0, textarea.selectionStart)
    const lines = text.split("\n")
    setCursor({ ln: lines.length, col: lines[lines.length - 1].length + 1 })
  }, [])

  const handleTab = useCallback(
    (
      event: React.KeyboardEvent<HTMLTextAreaElement>,
      value: string,
      setValue: (next: string) => void
    ) => {
      if (event.key !== "Tab") return
      event.preventDefault()
      const textarea = event.currentTarget
      const start = textarea.selectionStart
      const end = textarea.selectionEnd
      setValue(value.substring(0, start) + "    " + value.substring(end))
      requestAnimationFrame(() => {
        textarea.selectionStart = textarea.selectionEnd = start + 4
        updateCursor(textarea)
      })
    },
    [updateCursor]
  )

  const formatJson = (value: string, target: "input" | "output") => {
    try {
      const formatted = JSON.stringify(JSON.parse(value), null, 4)
      if (target === "input") setInputCode(formatted)
      else setOutputCode(formatted)
      setStatus("JSON formateado")
    } catch {
      setStatus(
        target === "output" && mode === "json-to-cs"
          ? "El modelo C# ya está formateado"
          : target === "output" && mode === "json-to-ts"
            ? "La salida MongoDB ya está formateada"
            : target === "output" && mode === "txt-table-to-sql"
              ? "La salida SQL ya está formateada"
              : target === "output" && mode === "txt-sql-to-json-cs" && sqlToChoice === "cs"
                ? "El modelo C# ya está formateado"
                : "Error: JSON inválido"
      )
    }
  }

  const handleModeChange = (value: string) => {
    if (
      value === "json-to-ts" ||
      value === "txt-table-to-sql" ||
      value === "txt-sql-to-json-cs"
    ) {
      setPendingMode(value)
      setDialogOpen(true)
      return
    }
    setMode(value)
  }

  const handleDialogOpenChange = (open: boolean) => {
    setDialogOpen(open)
    if (!open) setPendingMode(null)
  }

  const confirmSubOption = (
    choice: "insert" | "update" | "delete" | "find" | "json" | "cs"
  ) => {
    if (!pendingMode) return
    if (pendingMode === "txt-table-to-sql") {
      setSqlAction(choice as SqlAction)
      const labels: Record<SqlAction, string> = {
        insert: "INSERT",
        update: "UPDATE",
        delete: "DELETE",
      }
      setStatus(`Acción: ${labels[choice as SqlAction]}`)
    } else if (pendingMode === "json-to-ts") {
      setMongoAction(choice as MongoAction)
      const labels: Record<MongoAction, string> = {
        insert: "INSERTAR",
        update: "MODIFICAR",
        delete: "ELIMINAR",
        find: "CONSULTAR",
      }
      setStatus(`Operación: ${labels[choice as MongoAction]}`)
    } else {
      setSqlToChoice(choice as "json" | "cs")
      setStatus(choice === "json" ? "Salida: output.json" : "Salida: output.cs")
    }
    setMode(pendingMode)
    setPendingMode(null)
    setDialogOpen(false)
  }

  const inputFileName = mode === "json-to-cs" ? "input.json" : "input.txt"

  const outputFileName =
    mode === "json-to-cs"
      ? "output.cs"
      : mode === "json-to-ts"
        ? "output.json"
        : mode === "txt-table-to-sql"
          ? "output.sql"
          : sqlToChoice === "cs"
            ? "output.cs"
            : "output.json"

  const convert = () => {
    if (mode === "json-to-cs") {
      try {
        setOutputCode(jsonToCSharpModel(inputCode))
        setStatus("Modelo C# generado")
      } catch {
        setStatus("Error: JSON inválido")
      }
      return
    }
    if (mode === "json-to-ts") {
      try {
        setOutputCode(txtToMongo(inputCode, "input", mongoAction ?? "insert"))
        setStatus("MongoDB generado")
      } catch {
        setStatus("Error: TXT inválido")
      }
      return
    }
    if (mode === "txt-table-to-sql") {
      try {
        setOutputCode(txtToSql(inputCode, "input", sqlAction ?? "insert"))
        setStatus("SQL generado")
      } catch {
        setStatus("Error: TXT inválido")
      }
      return
    }
    if (mode === "txt-sql-to-json-cs") {
      try {
        setOutputCode(
          sqlToChoice === "cs" ? txtToCSharp(inputCode) : txtToJson(inputCode)
        )
        setStatus(sqlToChoice === "cs" ? "Modelo C# generado" : "JSON generado")
      } catch {
        setStatus("Error: TXT inválido")
      }
    }
  }

  const loadExample = () => {
    setInputCode(examplesByMode[mode] ?? "")
    setStatus("Ejemplo cargado")
  }

  const clearAll = () => {
    setInputCode("")
    setOutputCode("")
    setCursor({ ln: 1, col: 1 })
    setStatus("Editores limpios")
  }

  const copyText = (value: string) => {
    navigator.clipboard.writeText(value).then(() => {
      setStatus("Copiado al portapapeles")
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current)
      }
      statusTimerRef.current = window.setTimeout(() => setStatus("Listo"), 2000)
    })
  }

  return{
    mode,
    pendingMode,
    dialogOpen,
    inputFileName,
    outputFileName,
    handleModeChange,
    handleDialogOpenChange,
    confirmSubOption,
    inputCode,
    inputLinesRef,
    draggingRef,
    workspaceRef,
    leftPaneRef,
    statusTimerRef,
    isDragging,
    outputCode,
    outputReadOnly,
    outputLinesRef,
    cursor,
    status,
    setIsDragging,
    setMode,
    loadExample,
    convert,
    handleTab,
    setInputCode,
    updateCursor,
    setCursor,
    setStatus,
    clearAll,
    copyText,
    formatJson,
    setOutputReadOnly,
    setOutputCode
  }
}