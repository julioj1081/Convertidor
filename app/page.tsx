"use client"

import { useEffect, useRef, useState } from "react"
import { FileCode2, Terminal } from "lucide-react"

import "./css/style.css"

import { usePage } from "./hook/usePage"
import { setupMonaco } from "@/lib/monaco-setup"
import { Header } from "./components/Header"
import { TabStrip } from "./components/TabStrip"
import { EditorPane } from "./components/EditorPane"
import { StatusBar } from "./components/StatusBar"
import type { EditorHandle, PaneId } from "./components/types"
import { Alert_txt_union_cvs } from "./custom/Alert_txt_union_cvs"
import { Alert_txt_separete_txt } from "./custom/Alert_txt_separete_txt"
import { ModeAlertDialog } from "./custom/Alert"
import { Alert_word_to_pdf } from "./custom/Alert_word_to_pdf"

setupMonaco()

export default function Home() {
  const [combinadedOpen, setConbinadedOpen] = useState(false)
  const [convertWordToPDFOpen, setConvertWordToPDFOpen] = useState(false)
  const [separateOpen, setSeparateOpen] = useState(false)
  const [activePane, setActivePane] = useState<PaneId>("input")
  const inputEditorRef = useRef<EditorHandle | null>(null)
  const outputEditorRef = useRef<EditorHandle | null>(null)
  const activeEditorRef = useRef<EditorHandle | null>(null)

  const {
    mode,
    pendingMode,
    dialogOpen,
    inputFileName,
    outputFileName,
    handleModeChange,
    handleDialogOpenChange,
    confirmSubOption,
    inputCode,
    draggingRef,
    workspaceRef,
    leftPaneRef,
    statusTimerRef,
    isDragging,
    outputCode,
    outputReadOnly,
    cursor,
    status,
    convert,
    loadExample,
    setIsDragging,
    setInputCode,
    formatJson,
    copyText,
    clearAll,
    setCursor,
    setOutputReadOnly,
    setOutputCode,
    setStatus,
  } = usePage()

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

  const formatPane = (pane: PaneId) => {
    const editor = pane === "input" ? inputEditorRef.current : outputEditorRef.current
    const value = editor?.getValue() ?? (pane === "input" ? inputCode : outputCode)
    try {
      const formatted = JSON.stringify(JSON.parse(value), null, 4)
      if (pane === "input") setInputCode(formatted)
      else setOutputCode(formatted)
      setStatus("JSON formateado")
    } catch {
      const action = editor?.getAction("editor.action.formatDocument")
      if (action?.isSupported()) {
        void action.run()
        setStatus("Formateado")
      } else {
        formatJson(value, pane)
      }
    }
  }

  const selectPane = (pane: PaneId) => {
    setActivePane(pane)
    const editor = pane === "input" ? inputEditorRef.current : outputEditorRef.current
    editor?.focus()
  }

  const focusPane = (pane: PaneId) => {
    activeEditorRef.current =
      pane === "input" ? inputEditorRef.current : outputEditorRef.current
    setActivePane(pane)
  }

  const activeFileName = activePane === "input" ? inputFileName : outputFileName
  const activeCode = activePane === "input" ? inputCode : outputCode
  const inputLanguage = inputFileName.endsWith(".json") ? "json" : "plaintext"
  const outputLanguage = outputFileName.endsWith(".json")
    ? "json"
    : outputFileName.endsWith(".cs")
      ? "csharp"
      : outputFileName.endsWith(".sql")
        ? "sql"
        : "plaintext"

  return (
    <div className="oc-app">
      <Header
        mode={mode}
        onModeChange={handleModeChange}
        onConvert={convert}
        onLoadExample={loadExample}
        onSeparate={() => setSeparateOpen(true)}
        onCombine={() => setConbinadedOpen(true)}
        onWordToPdf={() => setConvertWordToPDFOpen(true)}
        onClear={clearAll}
      />

      <TabStrip
        activePane={activePane}
        inputFileName={inputFileName}
        outputFileName={outputFileName}
        activeFileName={activeFileName}
        onSelectPane={selectPane}
        onFormat={() => formatPane(activePane)}
        onCopy={() => copyText(activeCode)}
      />

      <main className="workspace" id="workspace" ref={workspaceRef}>
        <EditorPane
          id="leftPane"
          paneRef={leftPaneRef}
          title="Entrada"
          icon={<FileCode2 size={13} />}
          language={inputLanguage}
          value={inputCode}
          onChange={setInputCode}
          onMount={(editor) => {
            inputEditorRef.current = editor
            focusPane("input")
          }}
          onFocus={() => focusPane("input")}
          onCursorChange={(ln, col) => setCursor({ ln, col })}
          onFormat={() => formatPane("input")}
          onCopy={() => copyText(inputCode)}
        />

        <div
          className={isDragging ? "resizer active" : "resizer"}
          id="resizer"
          onMouseDown={() => {
            draggingRef.current = true
            setIsDragging(true)
            document.body.style.cursor = "col-resize"
          }}
        />

        <EditorPane
          id="rightPane"
          title="Salida"
          icon={<Terminal size={13} />}
          language={outputLanguage}
          value={outputCode}
          readOnly={outputReadOnly}
          onToggleReadOnly={() => setOutputReadOnly((value) => !value)}
          onChange={setOutputCode}
          onMount={(editor) => {
            outputEditorRef.current = editor
            focusPane("output")
          }}
          onFocus={() => focusPane("output")}
          onCursorChange={(ln, col) => setCursor({ ln, col })}
          onFormat={() => formatPane("output")}
          onCopy={() => copyText(outputCode)}
        />
      </main>

      <StatusBar status={status} activeFileName={activeFileName} cursor={cursor} />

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
    </div>
  )
}
