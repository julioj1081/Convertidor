import { loader } from "@monaco-editor/react"

let installed = false

function isMonacoCanceled(reason: unknown) {
  return (
    typeof reason === "object" &&
    reason !== null &&
    "name" in reason &&
    "message" in reason &&
    (reason as { name: unknown }).name === "Canceled" &&
    (reason as { message: unknown }).message === "Canceled"
  )
}

export function setupMonaco() {
  if (typeof window === "undefined") return

  loader.config({ paths: { vs: "/monaco/vs" } })

  if (installed) return
  installed = true

  window.addEventListener(
    "unhandledrejection",
    (event) => {
      if (isMonacoCanceled(event.reason)) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    },
    true
  )

  window.addEventListener(
    "error",
    (event) => {
      if (isMonacoCanceled(event.error)) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    },
    true
  )
}
