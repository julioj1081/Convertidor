"use client"

import { Braces, Code2, Copy, FileText, WandSparkles } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { PaneId } from "./types"

type TabStripProps = {
  activePane: PaneId
  inputFileName: string
  outputFileName: string
  activeFileName: string
  onSelectPane: (pane: PaneId) => void
  onFormat: () => void
  onCopy: () => void
}

export function TabStrip({
  activePane,
  inputFileName,
  outputFileName,
  activeFileName,
  onSelectPane,
  onFormat,
  onCopy,
}: TabStripProps) {
  return (
    <div className="oc-tabstrip">
      <div className="oc-file-tabs">
        <button
          type="button"
          className={activePane === "input" ? "oc-file-tab active" : "oc-file-tab"}
          onClick={() => onSelectPane("input")}
        >
          <span className="oc-file-badge input">
            {inputFileName.includes("json") ? <Braces size={11} /> : <FileText size={11} />}
          </span>
          <span>{inputFileName}</span>
        </button>
        <button
          type="button"
          className={activePane === "output" ? "oc-file-tab active" : "oc-file-tab"}
          onClick={() => onSelectPane("output")}
        >
          <span className="oc-file-badge output"><Code2 size={11} /></span>
          <span id="outputTabName">{outputFileName}</span>
        </button>
      </div>

      <div className="oc-tabstrip-actions tab-actions">
        <span className="oc-tab-meta">{activeFileName}</span>
        <Button
          variant="ghost"
          size="xs"
          type="button"
          id="btnFormat"
          onClick={onFormat}
        >
          <WandSparkles size={12} />
          Formatear
        </Button>
        <Button
          variant="ghost"
          size="xs"
          type="button"
          onClick={onCopy}
        >
          <Copy size={12} />
          Copiar
        </Button>
      </div>
    </div>
  )
}
