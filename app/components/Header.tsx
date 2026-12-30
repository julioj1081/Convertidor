"use client"

import { Code2, FileDown, FileText, Play, Sparkles, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { modes } from "../hook/usePage"

type HeaderProps = {
  mode: string
  onModeChange: (value: string) => void
  onConvert: () => void
  onLoadExample: () => void
  onSeparate: () => void
  onCombine: () => void
  onWordToPdf: () => void
  onClear: () => void
}

export function Header({
  mode,
  onModeChange,
  onConvert,
  onLoadExample,
  onSeparate,
  onCombine,
  onWordToPdf,
  onClear,
}: HeaderProps) {
  return (
    <header className="oc-header toolbar">
      <div className="oc-brand">
        <span className="oc-logo"><Code2 size={17} strokeWidth={2.4} /></span>
        <span className="oc-brand-name">Convert<span>Files</span></span>
      </div>

      <div className="oc-header-actions">
        <div className="oc-action-group oc-action-mode">
          <Select value={mode} onValueChange={(value) => onModeChange(value ?? modes[0].value)} items={modes}>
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
        </div>

        <Separator orientation="vertical" className="oc-vsep h-6" />

        <div className="oc-action-group">
          <Button size="xs" className="primary" id="btnConvert" onClick={onConvert}>
            <Play size={12} fill="currentColor" strokeWidth={0} />
            Run
          </Button>

          <Button size="xs" className="primary" onClick={onLoadExample}>
            <Sparkles size={13} />
            Ejemplo
          </Button>
        </div>

        <Separator orientation="vertical" className="oc-vsep h-6" />

        <div className="oc-action-group">
          <Button size="xs" className="secondary" onClick={onSeparate}>
            <FileText size={13} />
            .txt/.txts
          </Button>

          <Button size="xs" className="secondary" onClick={onCombine}>
            <FileText size={13} />
            .txt/.cvs
          </Button>

          <Button variant="destructive" size="xs" className="destructive" onClick={onWordToPdf}>
            <FileDown size={13} />
            Word a PDF
          </Button>

          <Separator orientation="vertical" className="oc-vsep h-6" />

          <Button variant="outline" size="xs" id="btnClear" onClick={onClear}>
            <Trash2 size={13} />
            Limpiar
          </Button>
        </div>
      </div>
    </header>
  )
}
