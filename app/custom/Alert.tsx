"use client"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { SpeakerIcon, X } from "lucide-react"

export type SubOption = "insert" | "update" | "delete" | "find" | "json" | "cs"

export function ModeAlertDialog({
  open,
  onOpenChange,
  pendingMode,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  pendingMode: string | null
  onConfirm: (choice: SubOption) => void
}) {
  const isSqlTable = pendingMode === "txt-table-to-sql"
  const isMongo = pendingMode === "json-to-ts"

  return (
    

<AlertDialog open={open} onOpenChange={onOpenChange}>
  <AlertDialogContent className="estilo_dialog sm:max-w-[480px]">

    {/* Botón cerrar */}
    <AlertDialogCancel
      className="absolute right-4 top-4 h-8 w-8 p-0 border-0 bg-transparent hover:bg-muted rounded-full"
      aria-label="Cerrar"
    >
      <div className="m-5">
        <X className="h-4 w-4" />
      </div>
    </AlertDialogCancel>

    <AlertDialogHeader>
      <AlertDialogTitle className="text-xl font-semibold">
        {isSqlTable
          ? "TXT TABLE → SQL TABLE"
          : isMongo
            ? "TXT TABLE → JSON MONGO"
            : "TXT SQL TABLE → JSON OR MODEL C#"}
      </AlertDialogTitle>

      <AlertDialogDescription>
        {isSqlTable
          ? "Selecciona la operación que deseas generar para tu tabla SQL."
          : isMongo
            ? "Selecciona la operación que deseas generar para MongoDB."
            : "Selecciona el formato al que deseas convertir tu estructura SQL."}
      </AlertDialogDescription>
    </AlertDialogHeader>

    <AlertDialogFooter>
      <div className="footer_dialog">
        {isSqlTable ? (
          <>
            <AlertDialogAction
              className="bg-blue-600 hover:bg-blue-700"
              onClick={() => onConfirm("insert")}
            >
              INSERT
            </AlertDialogAction>

            <AlertDialogAction
              className="bg-amber-600 hover:bg-amber-700"
              onClick={() => onConfirm("update")}
            >
              UPDATE
            </AlertDialogAction>

            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => onConfirm("delete")}
            >
              DELETE
            </AlertDialogAction>
          </>
        ) : isMongo ? (
          <>
            <AlertDialogAction
              className="bg-blue-600 hover:bg-blue-700"
              onClick={() => onConfirm("insert")}
            >
              INSERTAR
            </AlertDialogAction>

            <AlertDialogAction
              className="bg-amber-600 hover:bg-amber-700"
              onClick={() => onConfirm("update")}
            >
              MODIFICAR
            </AlertDialogAction>

            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => onConfirm("delete")}
            >
              ELIMINAR
            </AlertDialogAction>

            <AlertDialogAction
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={() => onConfirm("find")}
            >
              CONSULTAR
            </AlertDialogAction>
          </>
        ) : (
          <>
            <AlertDialogAction
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={() => onConfirm("json")}
            >
              JSON
            </AlertDialogAction>

            <AlertDialogAction
              className="bg-violet-600 hover:bg-violet-700"
              onClick={() => onConfirm("cs")}
            >
              MODEL C#
            </AlertDialogAction>
          </>
        )}
      </div>
    </AlertDialogFooter>

  </AlertDialogContent>
</AlertDialog>

  )
}
