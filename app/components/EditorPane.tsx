"use client"

import type { ReactNode, RefObject } from "react"
import Editor from "@monaco-editor/react"
import { Copy, Lock, Unlock, WandSparkles } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { EditorHandle } from "./types"

type EditorPaneProps = {
  id: string
  paneRef?: RefObject<HTMLElement | null>
  title: string
  icon: ReactNode
  language: string
  value: string
  readOnly?: boolean
  onToggleReadOnly?: () => void
  onChange: (value: string) => void
  onMount: (editor: EditorHandle) => void
  onFocus: () => void
  onCursorChange: (ln: number, col: number) => void
  onFormat: () => void
  onCopy: () => void
}

export function EditorPane({
  id,
  paneRef,
  title,
  icon,
  language,
  value,
  readOnly = false,
  onToggleReadOnly,
  onChange,
  onMount,
  onFocus,
  onCursorChange,
  onFormat,
  onCopy,
}: EditorPaneProps) {
  return (
    <section className="pane" id={id} ref={paneRef}>
      <div className="oc-pane-header">
        <span className="oc-pane-title">{icon} {title}</span>
        <div className="oc-pane-tools tab-actions">
          {onToggleReadOnly && (
            <Button
              variant="ghost"
              size="icon-xs"
              type="button"
              id="btnToggleReadonly"
              title={readOnly ? "Activar edición" : "Solo lectura"}
              aria-label={readOnly ? "Activar edición" : "Solo lectura"}
              onClick={onToggleReadOnly}
            >
              {readOnly ? <Lock size={13} /> : <Unlock size={13} />}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-xs"
            type="button"
            title={`Formatear ${title.toLowerCase()}`}
            aria-label={`Formatear ${title.toLowerCase()}`}
            onClick={onFormat}
          >
            <WandSparkles size={13} />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            type="button"
            title={`Copiar ${title.toLowerCase()}`}
            aria-label={`Copiar ${title.toLowerCase()}`}
            onClick={onCopy}
          >
            <Copy size={13} />
          </Button>
        </div>
      </div>
      <div className="editor-wrapper">
        <Editor
          height="100%"
          width="100%"
          language={language}
          theme="vs-dark"
          value={value}
          onChange={(next) => onChange(next ?? "")}
          onMount={(editor) => {
            onMount(editor)
            editor.onDidFocusEditorWidget(onFocus)
            editor.onDidChangeCursorPosition((e) => {
              onCursorChange(e.position.lineNumber, e.position.column)
            })
          }}
          options={{
            readOnly,
            minimap: { enabled: false },
            fontSize: 13,
            lineHeight: 20,
            fontFamily: '"Fira Code", Consolas, "Courier New", monospace',
            lineNumbers: "on",
            lineNumbersMinChars: 3,
            lineDecorationsWidth: 10,
            glyphMargin: false,
            folding: true,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 4,
            renderLineHighlight: "line",
            padding: { top: 12, bottom: 12 },
          }}
        />
      </div>
    </section>
  )
}
