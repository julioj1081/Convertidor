import type { OnMount } from "@monaco-editor/react"

export type PaneId = "input" | "output"

export type EditorHandle = Parameters<OnMount>[0]
