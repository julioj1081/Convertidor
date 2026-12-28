"use client"

import { useEffect, useRef, useState } from "react"
import Editor, { type OnMount } from "@monaco-editor/react"

import "./css/style.css"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import {Alert_txt_union_cvs} from "./custom/Alert_txt_union_cvs"
import { Alert_txt_separete_txt } from "./custom/Alert_txt_separete_txt"
import { ModeAlertDialog } from "./custom/Alert"
import { Separator } from "@/components/ui/separator"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { modes, usePage } from "./hook/usePage"
import { Alert_word_to_pdf } from "./custom/Alert_word_to_pdf"
import { setupMonaco } from "@/lib/monaco-setup"

setupMonaco()

export default function Home() {
  const [combinadedOpen, setConbinadedOpen] = useState(false)
  const [convertWordToPDFOpen, setConvertWordToPDFOpen] = useState(false)
  const [separateOpen, setSeparateOpen] = useState(false)
  const inputEditorRef = useRef<Parameters<OnMount>[0] | null>(null)
  const outputEditorRef = useRef<Parameters<OnMount>[0] | null>(null)
  const activeEditorRef = useRef<Parameters<OnMount>[0] | null>(null)

  const {mode, pendingMode, dialogOpen, inputFileName, outputFileName, handleModeChange, handleDialogOpenChange, confirmSubOption,
        inputCode, draggingRef, workspaceRef, leftPaneRef, statusTimerRef, isDragging, outputCode,
        outputReadOnly, cursor, status,
        convert, loadExample, setIsDragging, setInputCode, formatJson, copyText, clearAll, setCursor, setOutputReadOnly, setOutputCode, setStatus} = usePage();

  useEffect(() => {
    const onMove = (event: MouseEvent) => {
      if (!draggingRef.current || window.innerWidth <= 768) return
      const workspace = workspaceRef.current
      const leftPane = leftPaneRef.current
      if (!workspace || !leftPane) return
      const rect = workspace.getBoundingClientRect()
      const percentage = ((event.clientX - rect.left) / rect.width) * 100
      if (percentage > 20 && percentage < 80) {
        leftPane.style.flex = `0 0 ${percentage}%`
      }
    }
    const onUp = () => {
      if (!draggingRef.current) return
      draggingRef.current = false
      setIsDragging(false)
      document.body.style.cursor = "default"
    }
    document.addEventListener("mousemove", onMove)
    document.addEventListener("mouseup", onUp)
    const onKeyDown = (event: KeyboardEvent) => {
      const isPaletteShortcut =
        event.key === "F1" ||
        ((event.ctrlKey || event.metaKey) && event.shiftKey && event.code === "KeyP")
      if (!isPaletteShortcut || document.querySelector('[role="dialog"]')) return

      event.preventDefault()
      event.stopImmediatePropagation()

      const editor = activeEditorRef.current ?? inputEditorRef.current
      editor?.focus()
      void editor?.getAction("editor.action.quickCommand")?.run()
    }
    window.addEventListener("keydown", onKeyDown, true)

    return () => {
      document.removeEventListener("mousemove", onMove)
      document.removeEventListener("mouseup", onUp)
      window.removeEventListener("keydown", onKeyDown, true)
      document.body.style.cursor = "default"
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current)
      }
    }
  }, [])

  return (
    <>
      <div className="toolbar">
        <div className="toolbar-group flex-1 flex-wrap">
          <Select value={mode} onValueChange={(value) => handleModeChange(value ?? modes[0].value)} items={modes}>
            <SelectTrigger
              id="modeSelect"
              title="Modo de conversión"
              aria-label="Modo de conversión"
              className="w-full sm:w-80"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {modes.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Separator orientation="vertical" className="h-6" />

          <ButtonGroup>
            <Button size="xs" className="primary" id="btnConvert" onClick={convert}>
              Convertir ▶
            </Button>
            &nbsp;
            <Button
              size="xs"
              className="primary"
              onClick={loadExample}
            >
              Ejemplo ▶
            </Button>
          </ButtonGroup>

          <Separator orientation="vertical" className="h-6" />

          <Button
            className="secondary"
            size="xs"
            onClick={() => setSeparateOpen(true)}
          >
            .txt/.txts
          </Button>

          <Button 
            className="secondary" 
            size="xs" 
            onClick={() => setConbinadedOpen(true)}
          >
            .txt/.cvs
          </Button>

          <Button 
            className='destructive'
            variant="destructive"
            size="xs" 
            onClick={() => setConvertWordToPDFOpen(true)}
          >
            Convert Word to Pdf
          </Button>
        </div>

        <ButtonGroup>
          <Button variant="outline" id="btnClear" onClick={clearAll}>
            Limpiar todo
          </Button>
        </ButtonGroup>
      </div>

      <main className="workspace" id="workspace" ref={workspaceRef}>
        <section className="pane" id="leftPane" ref={leftPaneRef}>
          <div className="tab-bar">
            <div className="tab">
              <Badge variant="ghost" className="tab-badge">
                {inputFileName.includes("json") ? "{}" : "txt"}
              </Badge>
              <span>{inputFileName}</span>
            </div>
            <div className="tab-actions">
              <Button
                variant="ghost"
                size="xs"
                type="button"
                id="btnFormat"
                onClick={() => {
                  const editor = inputEditorRef.current
                  const value = editor?.getValue() ?? inputCode
                  try {
                    const formatted = JSON.stringify(JSON.parse(value), null, 4)
                    setInputCode(formatted)
                    setStatus("JSON formateado")
                  } catch {
                    const action = editor?.getAction("editor.action.formatDocument")
                    if (action?.isSupported()) {
                      void action.run()
                      setStatus("Formateado")
                    } else {
                      setStatus("Sin formateador para este tipo")
                    }
                  }
                }}
              >
                Formatear
              </Button>
              <Button
                variant="ghost"
                size="xs"
                type="button"
                onClick={() => copyText(inputCode)}
              >
                Copiar
              </Button>
            </div>
          </div>
          <div className="editor-wrapper">
            <Editor
              height="100%"
              width="100%"
              language={inputFileName.endsWith(".json") ? "json" : "plaintext"}
              theme="vs-dark"
              value={inputCode}
              onChange={(value) => setInputCode(value ?? "")}
              onMount={(editor) => {
                inputEditorRef.current = editor
                activeEditorRef.current = editor
                editor.onDidFocusEditorWidget(() => {
                  activeEditorRef.current = editor
                })
                editor.onDidChangeCursorPosition((e) => {
                  setCursor({ ln: e.position.lineNumber, col: e.position.column })
                })
              }}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                lineHeight: 13,
                fontFamily: '"Fira Code", Consolas, "Courier New", monospace',
                lineNumbers: "on",
                lineNumbersMinChars: 3,
                lineDecorationsWidth: 10,
                glyphMargin: false,
                folding: false,
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: 4,
                renderLineHighlight: "line",
                padding: { top: 12, bottom: 12 },
              }}
            />
          </div>
        </section>

        <div
          className={isDragging ? "resizer active" : "resizer"}
          id="resizer"
          onMouseDown={() => {
            draggingRef.current = true
            setIsDragging(true)
            document.body.style.cursor = "col-resize"
          }}
        />

        <section className="pane" id="rightPane">
          <div className="tab-bar">
            <div className="tab">
              <Badge variant="ghost" className="tab-badge output">&lt;/&gt;</Badge>
              <span id="outputTabName">{outputFileName}</span>
            </div>
            <div className="tab-actions">
              <Button
                variant="ghost"
                size="xs"
                type="button"
                onClick={() => {
                  const editor = outputEditorRef.current
                  const value = editor?.getValue() ?? outputCode
                  try {
                    const formatted = JSON.stringify(JSON.parse(value), null, 4)
                    setOutputCode(formatted)
                    setStatus("JSON formateado")
                  } catch {
                    const action = editor?.getAction("editor.action.formatDocument")
                    if (action?.isSupported()) {
                      void action.run()
                      setStatus("Formateado")
                    } else {
                      setStatus("Sin formateador para este tipo")
                    }
                  }
                }}
              >
                Formatear
              </Button>
              <Button
                variant="ghost"
                size="xs"
                type="button"
                id="btnToggleReadonly"
                onClick={() => setOutputReadOnly((value) => !value)}
              >
                Solo lectura: {outputReadOnly ? "ON" : "OFF"}
              </Button>
              <Button
                variant="ghost"
                size="xs"
                type="button"
                onClick={() => copyText(outputCode)}
              >
                Copiar
              </Button>
            </div>
          </div>
          <div className="editor-wrapper">
            <Editor
              height="100%"
              width="100%"
              language={outputFileName.endsWith(".json") ? "json" : outputFileName.endsWith(".cs") ? "csharp" : outputFileName.endsWith(".sql") ? "sql" : "plaintext"}
              theme="vs-dark"
              value={outputCode}
              onChange={(value) => setOutputCode(value ?? "")}
              onMount={(editor) => {
                outputEditorRef.current = editor
                activeEditorRef.current = editor
                editor.onDidFocusEditorWidget(() => {
                  activeEditorRef.current = editor
                })
                editor.onDidChangeCursorPosition((e) => {
                  setCursor({ ln: e.position.lineNumber, col: e.position.column })
                })
              }}
              options={{
                readOnly: outputReadOnly,
                minimap: { enabled: false },
                fontSize: 13,
                lineHeight: 13,
                fontFamily: '"Fira Code", Consolas, "Courier New", monospace',
                lineNumbers: "on",
                lineNumbersMinChars: 3,
                lineDecorationsWidth: 10,
                glyphMargin: false,
                folding: false,
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: 4,
                renderLineHighlight: "line",
                padding: { top: 12, bottom: 12 },
              }}
            />
          </div>
        </section>
      </main>

      <footer className="statusbar">
        <div className="statusbar-group">
          <span id="statusMessage">{status}</span>
        </div>
        <div className="statusbar-group">
          <span id="cursorPos">{`Ln ${cursor.ln}, Col ${cursor.col}`}</span>
          <span>Espacios: 4</span>
          <span>UTF-8</span>
          <span>LF</span>
        </div>
      </footer>


      <ModeAlertDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        pendingMode={pendingMode}
        onConfirm={confirmSubOption}
      />

      <Alert_txt_separete_txt
        open={separateOpen}
        onOpenChange={setSeparateOpen}
      />

      <Alert_txt_union_cvs 
        open={combinadedOpen}
        onOpenChange={setConbinadedOpen}
      />

      <Alert_word_to_pdf open={convertWordToPDFOpen} onOpenChange={setConvertWordToPDFOpen} />


    </>
  )
}
