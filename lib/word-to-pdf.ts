import { strFromU8, unzipSync } from "fflate"

export type WordPdfFile = {
  file: File
  sourceName: string
  pages: number
}

type Rgb = [number, number, number]
type PdfFont = "helvetica" | "times" | "courier"

type ThemeFonts = {
  minor: string
  major: string
}

type PageSetup = {
  width: number
  height: number
  top: number
  right: number
  bottom: number
  left: number
}

type DocumentDefaults = {
  run: RunProperties
  paragraph: ParagraphProperties
}

type RunProperties = {
  font?: PdfFont
  fontSize?: number
  color?: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  highlight?: string
}

type RunFormat = Required<Omit<RunProperties, "highlight">> & {
  highlight: string | null
}

type ParagraphProperties = {
  align?: "left" | "center" | "right" | "both"
  indentLeft?: number
  indentRight?: number
  spacingBefore?: number
  spacingAfter?: number
  lineSpacing?: number
  numId?: string
  ilvl?: string
}

type StyleInfo = RunProperties &
  ParagraphProperties & {
    id: string
    name: string
    basedOn?: string
  }

type StyledRun = RunFormat & {
  text: string
  rgb: Rgb
}

type PdfParagraph = {
  segments: StyledRun[]
  align: "left" | "center" | "right" | "both"
  indentLeft: number
  indentRight: number
  spacingBefore: number
  spacingAfter: number
  lineSpacing: number
}

type PdfImage = {
  data: string
  format: "PNG" | "JPEG"
  width: number
  height: number
}

type PdfBlock =
  | { kind: "paragraph"; paragraph: PdfParagraph }
  | {
      kind: "image"
      image: PdfImage
      align: "left" | "center" | "right" | "both"
      indentLeft: number
      indentRight: number
    }

type Token = {
  text: string
  width: number
  run: StyledRun
}

type NumberingLevel = {
  fmt: string
  lvlText: string
  start: number
  suff: string
}

type Numbering = {
  abstract: Map<string, Map<string, NumberingLevel>>
  nums: Map<string, string>
}

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
const R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
const A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
const WP_NS = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
const V_NS = "urn:schemas-microsoft-com:vml"
const EMU_PER_PT = 12700
const LINE_FACTOR = 1.2
const DEFAULT_FONT_SIZE = 11
const DEFAULT_COLOR = "1F2937"
const DEFAULT_PAGE: PageSetup = {
  width: 595.28,
  height: 841.89,
  top: 48,
  right: 48,
  bottom: 48,
  left: 48,
}

function childrenOf(element: Element | undefined, localName: string) {
  if (!element) return []
  return Array.from(element.children).filter(
    (child) => child.localName === localName && child.namespaceURI === W_NS
  )
}

function descendantsOf(root: Element | Document, localName: string) {
  return Array.from(root.getElementsByTagNameNS(W_NS, localName))
}

function attribute(element: Element | undefined) {
  return element?.getAttributeNS(W_NS, "val") ?? undefined
}

function isEnabled(property: Element | undefined) {
  if (!property) return false
  const value = attribute(property)
  return value !== "0" && value !== "false" && value !== "off"
}

function twips(element: Element | undefined, name: string) {
  const raw = element?.getAttributeNS(W_NS, name)
  if (raw === null || raw === undefined || raw === "") return undefined
  const value = Number(raw)
  return Number.isFinite(value) ? value / 20 : undefined
}

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace("#", "")
  return [
    Number.parseInt(clean.slice(0, 2), 16) || 0,
    Number.parseInt(clean.slice(2, 4), 16) || 0,
    Number.parseInt(clean.slice(4, 6), 16) || 0,
  ]
}

function sameRun(a: RunFormat, b: RunFormat) {
  return (
    a.font === b.font &&
    a.fontSize === b.fontSize &&
    a.color === b.color &&
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.underline === b.underline &&
    a.strike === b.strike &&
    a.highlight === b.highlight
  )
}

function parseThemeFonts(xml: string | undefined): ThemeFonts {
  const result: ThemeFonts = { minor: "", major: "" }
  if (!xml) return result

  const minor = xml.match(/<a:minorFont>[\s\S]*?<a:latin[^>]*typeface="([^"]+)"/)
  const major = xml.match(/<a:majorFont>[\s\S]*?<a:latin[^>]*typeface="([^"]+)"/)
  if (minor) result.minor = minor[1]
  if (major) result.major = major[1]
  return result
}

function resolvePdfFont(name: string): PdfFont {
  const value = name.toLowerCase()
  if (/times|cambria|georgia|garamond|palatino|bookman|century|serif/.test(value)) return "times"
  if (/consolas|courier|monaco|mono|lucida console/.test(value)) return "courier"
  return "helvetica"
}

function readFontFamily(properties: Element | undefined, theme: ThemeFonts): PdfFont | undefined {
  const fonts = childrenOf(properties, "rFonts")[0]
  if (!fonts) return undefined

  const direct =
    fonts.getAttributeNS(W_NS, "ascii") ??
    fonts.getAttributeNS(W_NS, "hAnsi") ??
    fonts.getAttributeNS(W_NS, "cs")
  if (direct) return resolvePdfFont(direct)

  const hint = fonts.getAttributeNS(W_NS, "asciiTheme") ?? fonts.getAttributeNS(W_NS, "hAnsiTheme")
  if (hint === "majorHAnsi" || hint === "majorBidi") {
    return theme.major ? resolvePdfFont(theme.major) : undefined
  }
  if (hint === "minorHAnsi" || hint === "minorBidi") {
    return theme.minor ? resolvePdfFont(theme.minor) : undefined
  }
  return undefined
}

function readRunProperties(
  properties: Element | undefined,
  theme: ThemeFonts = { minor: "", major: "" }
): RunProperties {
  const out: RunProperties = {}
  if (!properties) return out

  const font = readFontFamily(properties, theme)
  if (font) out.font = font

  const size = attribute(childrenOf(properties, "sz")[0])
  if (size !== undefined && size !== "") {
    const value = Number(size) / 2
    if (Number.isFinite(value) && value > 0) out.fontSize = value
  }

  const color = attribute(childrenOf(properties, "color")[0])
  if (color && /^[0-9a-f]{6}$/i.test(color)) out.color = color.toUpperCase()

  const bold = childrenOf(properties, "b")[0]
  if (bold) out.bold = isEnabled(bold)

  const italic = childrenOf(properties, "i")[0]
  if (italic) out.italic = isEnabled(italic)

  const underline = childrenOf(properties, "u")[0]
  if (underline) out.underline = attribute(underline) !== "none"

  const strike = childrenOf(properties, "strike")[0]
  if (strike) out.strike = isEnabled(strike)

  const highlight = attribute(childrenOf(properties, "highlight")[0])
  if (highlight && highlight !== "none") out.highlight = highlight

  return out
}

function readParagraphProperties(properties: Element | undefined): ParagraphProperties {
  const out: ParagraphProperties = {}
  if (!properties) return out

  const align = attribute(childrenOf(properties, "jc")[0])
  if (align === "left" || align === "center" || align === "right" || align === "both") {
    out.align = align
  }

  const indent = childrenOf(properties, "ind")[0]
  if (indent) {
    const left = twips(indent, "left") ?? 0
    const right = twips(indent, "right")
    const firstLine = twips(indent, "firstLine")
    const hanging = twips(indent, "hanging")
    out.indentLeft = Math.max(0, left + (firstLine ?? 0) - (hanging ?? 0))
    if (right !== undefined) out.indentRight = right
  }

  const spacing = childrenOf(properties, "spacing")[0]
  if (spacing) {
    const before = twips(spacing, "before")
    const after = twips(spacing, "after")
    if (before !== undefined) out.spacingBefore = before
    if (after !== undefined) out.spacingAfter = after
    const line = spacing.getAttributeNS(W_NS, "line")
    const rule = spacing.getAttributeNS(W_NS, "lineRule")
    if (line && rule === "auto") {
      const value = Number(line) / 240
      if (Number.isFinite(value) && value > 0) out.lineSpacing = value
    }
  }

  const numPr = childrenOf(properties, "numPr")[0]
  if (numPr) {
    out.numId = attribute(childrenOf(numPr, "numId")[0])
    out.ilvl = attribute(childrenOf(numPr, "ilvl")[0])
  }

  return out
}

function parseStyles(xml: string | undefined, theme: ThemeFonts) {
  const styles = new Map<string, StyleInfo>()
  if (!xml) return styles

  const document = new DOMParser().parseFromString(xml, "application/xml")
  for (const style of descendantsOf(document, "style")) {
    const id = style.getAttributeNS(W_NS, "styleId")
    if (!id) continue

    const name = attribute(childrenOf(style, "name")[0]) ?? ""
    const basedOn = attribute(childrenOf(style, "basedOn")[0])
    const paragraph = readParagraphProperties(childrenOf(style, "pPr")[0])
    const run = readRunProperties(childrenOf(style, "rPr")[0], theme)

    styles.set(id, { id, name, basedOn, ...paragraph, ...run })
  }

  return styles
}

function parseDocumentDefaults(xml: string | undefined, theme: ThemeFonts): DocumentDefaults {
  const defaults: DocumentDefaults = { run: {}, paragraph: {} }
  if (!xml) return defaults

  const document = new DOMParser().parseFromString(xml, "application/xml")
  const docDefaults = descendantsOf(document, "docDefaults")[0]
  if (!docDefaults) return defaults

  defaults.run = readRunProperties(childrenOf(docDefaults, "rPrDefault")[0]
    ? childrenOf(childrenOf(docDefaults, "rPrDefault")[0], "rPr")[0]
    : undefined, theme)
  defaults.paragraph = readParagraphProperties(
    childrenOf(docDefaults, "pPrDefault")[0]
      ? childrenOf(childrenOf(docDefaults, "pPrDefault")[0], "pPr")[0]
      : undefined
  )
  return defaults
}

function parsePageSetup(xml: string): PageSetup {
  const document = new DOMParser().parseFromString(xml, "application/xml")
  const sectPr = descendantsOf(document, "sectPr")[0]
  if (!sectPr) return DEFAULT_PAGE

  const pgSz = childrenOf(sectPr, "pgSz")[0]
  const pgMar = childrenOf(sectPr, "pgMar")[0]
  const twip = (element: Element | undefined, name: string) => {
    const raw = element?.getAttributeNS(W_NS, name)
    if (raw === null || raw === undefined || raw === "") return undefined
    const value = Number(raw)
    return Number.isFinite(value) ? value / 20 : undefined
  }

  return {
    width: twip(pgSz, "w") ?? DEFAULT_PAGE.width,
    height: twip(pgSz, "h") ?? DEFAULT_PAGE.height,
    top: twip(pgMar, "top") ?? DEFAULT_PAGE.top,
    right: twip(pgMar, "right") ?? DEFAULT_PAGE.right,
    bottom: twip(pgMar, "bottom") ?? DEFAULT_PAGE.bottom,
    left: twip(pgMar, "left") ?? DEFAULT_PAGE.left,
  }
}

function resolveStyle(
  id: string | undefined,
  styles: Map<string, StyleInfo>,
  visited = new Set<string>()
): StyleInfo | undefined {
  if (!id || visited.has(id)) return undefined
  visited.add(id)

  const style = styles.get(id)
  if (!style) return undefined

  const parent = resolveStyle(style.basedOn, styles, visited)
  return parent ? { ...parent, ...style, name: style.name || parent.name } : style
}

function parseNumbering(xml: string | undefined): Numbering {
  const numbering: Numbering = { abstract: new Map(), nums: new Map() }
  if (!xml) return numbering

  const document = new DOMParser().parseFromString(xml, "application/xml")

  for (const abstractNum of descendantsOf(document, "abstractNum")) {
    const id = abstractNum.getAttributeNS(W_NS, "abstractNumId")
    if (!id) continue

    const levels = new Map<string, NumberingLevel>()
    for (const level of childrenOf(abstractNum, "lvl")) {
      const ilvl = level.getAttributeNS(W_NS, "ilvl") ?? "0"
      const fmt = attribute(childrenOf(level, "numFmt")[0]) ?? "decimal"
      const lvlText = attribute(childrenOf(level, "lvlText")[0]) ?? "%1."
      const startRaw = attribute(childrenOf(level, "start")[0])
      const start = startRaw !== undefined && Number.isFinite(Number(startRaw)) ? Number(startRaw) : 1
      const suff = attribute(childrenOf(level, "suff")[0]) ?? "tab"
      levels.set(ilvl, { fmt, lvlText, start, suff })
    }
    numbering.abstract.set(id, levels)
  }

  for (const num of descendantsOf(document, "num")) {
    const numId = num.getAttributeNS(W_NS, "numId")
    const abstractId = attribute(childrenOf(num, "abstractNumId")[0])
    if (numId && abstractId) numbering.nums.set(numId, abstractId)
  }

  return numbering
}

function formatCounter(value: number, fmt: string): string {
  if (fmt === "lowerLetter") {
    let result = ""
    let n = value
    while (n > 0) {
      n -= 1
      result = String.fromCharCode(97 + (n % 26)) + result
      n = Math.floor(n / 26)
    }
    return result || String(value)
  }
  if (fmt === "upperLetter") return formatCounter(value, "lowerLetter").toUpperCase()
  if (fmt === "lowerRoman" || fmt === "upperRoman") {
    const table: [number, string][] = [
      [1000, "m"], [900, "cm"], [500, "d"], [400, "cd"],
      [100, "c"], [90, "xc"], [50, "l"], [40, "xl"],
      [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"],
    ]
    let n = value
    let result = ""
    for (const [amount, symbol] of table) {
      while (n >= amount) {
        result += symbol
        n -= amount
      }
    }
    return fmt === "upperRoman" ? result.toUpperCase() : result
  }
  return String(value)
}

function numberingPrefix(
  numId: string,
  ilvl: string,
  numbering: Numbering,
  counters: Map<string, number>
) {
  const abstractId = numbering.nums.get(numId)
  const level = abstractId ? numbering.abstract.get(abstractId)?.get(ilvl) : undefined
  if (!level) return undefined

  const key = `${numId}:${ilvl}`
  const next = (counters.get(key) ?? level.start - 1) + 1
  counters.set(key, next)

  if (level.fmt === "bullet") {
    const glyph = /[\uf000-\uf0ff]/.test(level.lvlText) ? "\u2022" : level.lvlText
    return `${glyph}${level.suff === "nothing" ? "" : " "}`
  }

  const label = level.lvlText.replace(/%(\d+)/g, (_, depth: string) => {
    const target = String(Math.max(0, Number(depth) - 1))
    const targetAbstractId = numbering.nums.get(numId)
    const targetLevel = targetAbstractId
      ? numbering.abstract.get(targetAbstractId)?.get(target)
      : undefined
    const targetKey = `${numId}:${target}`
    const value = target === ilvl ? next : counters.get(targetKey) ?? targetLevel?.start ?? 1
    return formatCounter(value, targetLevel?.fmt ?? "decimal")
  })

  return `${label}${level.suff === "nothing" ? "" : " "}`
}

function runText(run: Element) {
  let text = ""
  for (const child of Array.from(run.children)) {
    if (child.namespaceURI !== W_NS) continue
    if (child.localName === "t") text += child.textContent ?? ""
    else if (child.localName === "tab") text += "\t"
    else if (child.localName === "br" || child.localName === "cr") text += "\n"
    else if (child.localName === "noBreakHyphen") text += "-"
  }
  return text.replace(/[\uf000-\uf0ff]/g, "\u2022")
}

function makeRun(text: string, props: RunFormat): StyledRun {
  return {
    ...props,
    text,
    rgb: hexToRgb(props.color),
  }
}

function parseRelationships(xml: string | undefined): Map<string, string> {
  const result = new Map<string, string>()
  if (!xml) return result

  const document = new DOMParser().parseFromString(xml, "application/xml")
  for (const rel of Array.from(document.getElementsByTagName("Relationship"))) {
    const id = rel.getAttribute("Id")
    const type = rel.getAttribute("Type")
    const target = rel.getAttribute("Target")
    if (!id || !target || !type?.endsWith("/image")) continue

    const clean = target.replace(/\\/g, "/").replace(/^\/+/, "")
    const path = clean.startsWith("../")
      ? clean.slice(3)
      : clean.startsWith("word/")
        ? clean
        : `word/${clean}`
    result.set(id, path)
  }
  return result
}

function imageFormat(bytes: Uint8Array): "PNG" | "JPEG" | undefined {
  if (
    bytes.length > 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "PNG"
  }
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "JPEG"
  }
  return undefined
}

function naturalImageSize(
  bytes: Uint8Array,
  format: "PNG" | "JPEG"
): { width: number; height: number } | undefined {
  if (format === "PNG" && bytes.length >= 24) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const width = view.getUint32(16)
    const height = view.getUint32(20)
    if (width > 0 && height > 0) return { width, height }
  }

  if (format === "JPEG") {
    let offset = 2
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) break
      const marker = bytes[offset + 1]
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2
        continue
      }
      const length = (bytes[offset + 2] << 8) + bytes[offset + 3]
      if (length < 2) break
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        const height = (bytes[offset + 5] << 8) + bytes[offset + 6]
        const width = (bytes[offset + 7] << 8) + bytes[offset + 8]
        if (width > 0 && height > 0) return { width, height }
      }
      offset += 2 + length
    }
  }

  return undefined
}

function toBase64(bytes: Uint8Array) {
  let binary = ""
  const chunkSize = 0x4000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

function findDrawingExtent(element: Element | undefined): Element | undefined {
  let node: Element | null = element ?? null
  while (node) {
    if (node.namespaceURI === WP_NS && (node.localName === "inline" || node.localName === "anchor")) {
      return Array.from(node.children).find(
        (child) => child.namespaceURI === WP_NS && child.localName === "extent"
      )
    }
    node = node.parentElement
  }
  return undefined
}

function buildImage(
  embed: string | null | undefined,
  relationships: Map<string, string>,
  entries: Record<string, Uint8Array>,
  extent?: Element
): PdfImage | undefined {
  if (!embed) return undefined

  const path = relationships.get(embed)
  const bytes = path ? entries[path] : undefined
  if (!bytes) return undefined

  const format = imageFormat(bytes)
  if (!format) return undefined

  let width = extent ? Number(extent.getAttribute("cx")) / EMU_PER_PT : undefined
  let height = extent ? Number(extent.getAttribute("cy")) / EMU_PER_PT : undefined
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height)) {
    const natural = naturalImageSize(bytes, format)
    if (!natural) return undefined
    width = (natural.width * 72) / 96
    height = (natural.height * 72) / 96
  }

  const mime = format === "JPEG" ? "jpeg" : "png"
  return {
    data: `data:image/${mime};base64,${toBase64(bytes)}`,
    format,
    width,
    height,
  }
}

function readImageBlock(
  run: Element,
  relationships: Map<string, string>,
  entries: Record<string, Uint8Array>
): PdfImage | undefined {
  const blip = Array.from(run.getElementsByTagNameNS(A_NS, "blip"))[0]
  const vml = blip ? undefined : Array.from(run.getElementsByTagNameNS(V_NS, "imagedata"))[0]
  const embed = blip?.getAttributeNS(R_NS, "embed") ?? vml?.getAttributeNS(R_NS, "id")
  return buildImage(embed, relationships, entries, findDrawingExtent(blip ?? vml))
}

function xmlToBlocks(
  documentXml: string,
  stylesXml: string | undefined,
  numberingXml: string | undefined,
  theme: ThemeFonts,
  defaults: DocumentDefaults,
  relationships: Map<string, string>,
  entries: Record<string, Uint8Array>
): PdfBlock[] {
  const document = new DOMParser().parseFromString(documentXml, "application/xml")
  if (document.getElementsByTagName("parsererror").length > 0) {
    throw new Error("No se pudo leer el contenido XML del archivo Word.")
  }

  const body = descendantsOf(document, "body")[0]
  if (!body) {
    throw new Error("El archivo Word no contiene un documento v\u00e1lido.")
  }

  const styles = parseStyles(stylesXml, theme)
  const numbering = parseNumbering(numberingXml)
  const listCounters = new Map<string, number>()
  const defaultRun: RunFormat = {
    font: defaults.run.font ?? "helvetica",
    fontSize: defaults.run.fontSize ?? DEFAULT_FONT_SIZE,
    color: defaults.run.color ?? DEFAULT_COLOR,
    bold: defaults.run.bold ?? false,
    italic: defaults.run.italic ?? false,
    underline: defaults.run.underline ?? false,
    strike: defaults.run.strike ?? false,
    highlight: defaults.run.highlight ?? null,
  }
  const blocks: PdfBlock[] = []

  for (const child of Array.from(body.children)) {
    if (child.namespaceURI !== W_NS) continue

    if (child.localName === "p") {
      const properties = childrenOf(child, "pPr")[0]
      const style = resolveStyle(attribute(childrenOf(properties, "pStyle")[0]), styles)

      const directParagraph = readParagraphProperties(properties)
      const align = directParagraph.align ?? style?.align ?? defaults.paragraph.align ?? "left"
      const indentLeft =
        directParagraph.indentLeft ?? style?.indentLeft ?? defaults.paragraph.indentLeft ?? 0
      const indentRight =
        directParagraph.indentRight ?? style?.indentRight ?? defaults.paragraph.indentRight ?? 0
      const spacingBefore =
        directParagraph.spacingBefore ?? style?.spacingBefore ?? defaults.paragraph.spacingBefore ?? 0
      const spacingAfter =
        directParagraph.spacingAfter ?? style?.spacingAfter ?? defaults.paragraph.spacingAfter ?? 0
      const lineSpacing =
        directParagraph.lineSpacing ?? style?.lineSpacing ?? defaults.paragraph.lineSpacing ?? 1.15

      const base = {
        font: style?.font ?? defaultRun.font,
        fontSize: style?.fontSize ?? defaultRun.fontSize,
        color: style?.color ?? defaultRun.color,
        bold: style?.bold ?? defaultRun.bold,
        italic: style?.italic ?? defaultRun.italic,
        underline: style?.underline ?? defaultRun.underline,
        strike: style?.strike ?? defaultRun.strike,
        highlight: style?.highlight ?? defaultRun.highlight,
      }

      const styleNumId = style?.numId
      const effectiveNumId = directParagraph.numId ?? styleNumId
      const ilvl = directParagraph.ilvl ?? style?.ilvl ?? "0"
      let pendingPrefix =
        effectiveNumId && effectiveNumId !== "0"
          ? numberingPrefix(effectiveNumId, ilvl, numbering, listCounters) ?? ""
          : ""

      let segments: StyledRun[] = []
      let hasImage = false

      function flushText(before: number, after: number) {
        if (segments.length === 0) return
        const current = pendingPrefix ? [makeRun(pendingPrefix, base), ...segments] : segments
        pendingPrefix = ""
        segments = []
        blocks.push({
          kind: "paragraph",
          paragraph: {
            segments: current,
            align,
            indentLeft,
            indentRight,
            spacingBefore: before,
            spacingAfter: after,
            lineSpacing,
          },
        })
      }

      for (const run of descendantsOf(child, "r")) {
        const image = readImageBlock(run, relationships, entries)
        if (image) {
          flushText(hasImage ? 0 : spacingBefore, 0)
          hasImage = true
          blocks.push({ kind: "image", image, align, indentLeft, indentRight })
          continue
        }

        const runProperties = childrenOf(run, "rPr")[0]
        const charStyle = resolveStyle(attribute(childrenOf(runProperties, "rStyle")[0]), styles)
        const merged = {
          font: charStyle?.font ?? base.font,
          fontSize: charStyle?.fontSize ?? base.fontSize,
          color: charStyle?.color ?? base.color,
          bold: charStyle?.bold ?? base.bold,
          italic: charStyle?.italic ?? base.italic,
          underline: charStyle?.underline ?? base.underline,
          strike: charStyle?.strike ?? base.strike,
          highlight: charStyle?.highlight ?? base.highlight,
          ...readRunProperties(runProperties, theme),
        }

        const text = runText(run)
        if (!text) continue

        const last = segments[segments.length - 1]
        if (last && sameRun(last, merged)) {
          last.text += text
        } else {
          segments.push(makeRun(text, merged))
        }
      }

      if (segments.length > 0) {
        flushText(hasImage ? 0 : spacingBefore, spacingAfter)
      } else if (!hasImage) {
        blocks.push({
          kind: "paragraph",
          paragraph: {
            segments: [makeRun(pendingPrefix, base)],
            align,
            indentLeft,
            indentRight,
            spacingBefore,
            spacingAfter,
            lineSpacing,
          },
        })
      }
    } else if (child.localName === "tbl") {
      for (const row of childrenOf(child, "tr")) {
        const cellElements = childrenOf(row, "tc")
        const text = cellElements
          .map((cell) =>
            childrenOf(cell, "p")
              .flatMap((p) => descendantsOf(p, "r").map(runText))
              .join("")
              .trim()
          )
          .join("  |  ")
          .trim()
        if (text) {
          blocks.push({
            kind: "paragraph",
            paragraph: {
              segments: [makeRun(text, defaultRun)],
              align: "left",
              indentLeft: 0,
              indentRight: 0,
              spacingBefore: 0,
              spacingAfter: 4,
              lineSpacing: 1.4,
            },
          })
        }

        for (const cell of cellElements) {
          for (const blip of descendantsOf(cell, "blip")) {
            const image = buildImage(
              blip.getAttributeNS(R_NS, "embed"),
              relationships,
              entries,
              findDrawingExtent(blip)
            )
            if (image) {
              blocks.push({
                kind: "image",
                image,
                align: "left",
                indentLeft: 0,
                indentRight: 0,
              })
            }
          }
        }
      }
    }
  }

  return blocks
}

export async function convertDocxToPdf(file: File): Promise<WordPdfFile> {
  let entries: Record<string, Uint8Array>

  try {
    entries = unzipSync(new Uint8Array(await file.arrayBuffer()))
  } catch {
    throw new Error(
      `${file.name} no es un archivo .docx v\u00e1lido o es un .doc antiguo; gu\u00e1rdalo como .docx.`
    )
  }

  const documentXml = entries["word/document.xml"]
  if (!documentXml) {
    throw new Error(`${file.name} no contiene word/document.xml.`)
  }

  const stylesXml = entries["word/styles.xml"] ? strFromU8(entries["word/styles.xml"]) : undefined
  const relationships = parseRelationships(
    entries["word/_rels/document.xml.rels"]
      ? strFromU8(entries["word/_rels/document.xml.rels"])
      : undefined
  )
  const theme = parseThemeFonts(
    entries["word/theme/theme1.xml"] ? strFromU8(entries["word/theme/theme1.xml"]) : undefined
  )
  const defaults = parseDocumentDefaults(stylesXml, theme)
  const page = parsePageSetup(strFromU8(documentXml))

  const blocks = xmlToBlocks(
    strFromU8(documentXml),
    stylesXml,
    entries["word/numbering.xml"] ? strFromU8(entries["word/numbering.xml"]) : undefined,
    theme,
    defaults,
    relationships,
    entries
  )

  const { jsPDF } = await import("jspdf")
  const pdf = new jsPDF({ unit: "pt", format: [page.width, page.height] })

  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  let y = page.top

  function ensureSpace(height: number) {
    if (y + height > pageHeight - page.bottom) {
      pdf.addPage()
      y = page.top
    }
  }

  const maxPageHeight = pageHeight - page.top - page.bottom

  for (const block of blocks) {
    if (block.kind === "image") {
      const { image, align, indentLeft, indentRight } = block
      const startX = page.left + indentLeft
      const maxX = pageWidth - page.right - indentRight
      const maxWidth = Math.max(40, maxX - startX)

      const scale = Math.min(1, maxWidth / image.width, maxPageHeight / image.height)
      const width = image.width * scale
      const height = image.height * scale

      y += 4
      ensureSpace(height)

      let x = startX
      if (align === "center") {
        x = startX + Math.max(0, (maxWidth - width) / 2)
      } else if (align === "right") {
        x = maxX - width
      }

      pdf.addImage(image.data, image.format, x, y, width, height, undefined, "FAST")
      y += height + 6
      continue
    }

    const paragraph = block.paragraph
    const startX = page.left + paragraph.indentLeft
    const maxX = pageWidth - page.right - paragraph.indentRight
    const maxWidth = Math.max(40, maxX - startX)
    const fontSize = Math.max(
      DEFAULT_FONT_SIZE,
      ...paragraph.segments.map((segment) => segment.fontSize)
    )
    const lineHeight = fontSize * LINE_FACTOR * paragraph.lineSpacing

    y += paragraph.spacingBefore
    ensureSpace(lineHeight)

    const tokens: Token[] = []
    for (const segment of paragraph.segments) {
      pdf.setFont(
        segment.font,
        segment.bold ? "bold" : segment.italic ? "italic" : "normal"
      )
      pdf.setFontSize(segment.fontSize)

      for (const piece of segment.text.match(/\s+|\S+/g) ?? []) {
        tokens.push({
          text: piece,
          width: pdf.getTextWidth(piece),
          run: segment,
        })
      }
    }

    const visualLines: Token[][] = []
    let current: Token[] = []
    let x = 0

    for (const token of tokens) {
      if (x + token.width > maxWidth && current.length > 0) {
        visualLines.push(current)
        current = []
        x = 0
      }

      if (token.text.trim().length === 0 && current.length === 0) continue

      current.push(token)
      x += token.width
    }

    if (current.length > 0) visualLines.push(current)

    for (const visualLine of visualLines) {
      ensureSpace(lineHeight)
      const lineWidth = visualLine.reduce((sum, token) => sum + token.width, 0)

      let cursorX = startX
      if (paragraph.align === "center") {
        cursorX = startX + Math.max(0, (maxWidth - lineWidth) / 2)
      } else if (paragraph.align === "right") {
        cursorX = maxX - lineWidth
      }

      for (const token of visualLine) {
        const { run } = token
        pdf.setFont(
          "helvetica",
          run.bold ? "bold" : run.italic ? "italic" : "normal"
        )
        pdf.setFontSize(run.fontSize)

        if (run.highlight === "yellow" || run.highlight === "green" || run.highlight === "cyan") {
          const colors: Record<string, Rgb> = {
            yellow: [255, 255, 0],
            green: [0, 255, 0],
            cyan: [0, 255, 255],
          }
          const [r, g, b] = colors[run.highlight]
          pdf.setFillColor(r, g, b)
          pdf.rect(cursorX, y - run.fontSize * 0.85, token.width, run.fontSize * 1.1, "F")
        }

        pdf.setTextColor(run.rgb[0], run.rgb[1], run.rgb[2])
        pdf.text(token.text.replace(/\t/g, "  "), cursorX, y)

        if (run.underline) {
          pdf.setDrawColor(run.rgb[0], run.rgb[1], run.rgb[2])
          pdf.line(cursorX, y + 2, cursorX + token.width, y + 2)
        }
        if (run.strike) {
          pdf.setDrawColor(run.rgb[0], run.rgb[1], run.rgb[2])
          pdf.line(cursorX, y - run.fontSize * 0.3, cursorX + token.width, y - run.fontSize * 0.3)
        }

        cursorX += token.width
      }

      y += visualLine.length > 0 ? lineHeight : lineHeight * 0.5
    }

    y += paragraph.spacingAfter
  }

  const blob = pdf.output("blob")
  const baseName = file.name.replace(/\.docx$/i, "")

  return {
    file: new File([blob], `${baseName}.pdf`, { type: "application/pdf" }),
    sourceName: file.name,
    pages: pdf.getNumberOfPages(),
  }
}


