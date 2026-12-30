"use client"

import { Check } from "lucide-react"

type StatusBarProps = {
  status: string
  activeFileName: string
  cursor: { ln: number; col: number }
}

export function StatusBar({ status, activeFileName, cursor }: StatusBarProps) {
  return (
    <footer className="statusbar">
      <div className="statusbar-group">
        <span className="oc-status-dot" />
        <span id="statusMessage">{status}</span>
        <span className="oc-status-sep">·</span>
        <span className="oc-status-mode">{activeFileName}</span>
      </div>
      <div className="statusbar-group">
        <span id="cursorPos">{`Ln ${cursor.ln}, Col ${cursor.col}`}</span>
        <span>Espacios: 4</span>
        <span>UTF-8</span>
        <span>LF</span>
        <span className="oc-status-check"><Check size={12} /> Listo</span>
      </div>
    </footer>
  )
}
