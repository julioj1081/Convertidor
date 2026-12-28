# convert-files

Aplicación web hecha con **Next.js (App Router)** para convertir y generar archivos directamente en el navegador, sin subir los documentos a ningún servidor. Tiene dos editores de código tipo VS Code y varias herramientas de conversión en modales.

## ¿Qué hace?

### Conversores de texto (dos editores, entrada → salida)

- **JSON → MODEL C#**: genera clases C# a partir de un JSON.
- **TXT TABLE → JSON MONGO**: convierte una tabla TSV en `insertMany`, `updateOne`, `deleteOne` o `find` de MongoDB.
- **TXT TABLE → SQL TABLE (INSERT OR UPDATE)**: genera sentencias `INSERT` / `UPDATE` / `DELETE` con `SET IDENTITY_INSERT` y `GO`.
- **TXT SQL TABLE → JSON OR MODEL CS**: convierte una tabla TSV en JSON o en clase C#.

Incluye botón **Ejemplo ▶** (carga un ejemplo bajo demanda; al iniciar los editores están vacíos), **Convertir ▶**, **Formatear**, **Copiar**, **Limpiar todo**, panel divisorio redimensionable, selector de modo/suboperación y barra de estado con posición del cursor.

### Utilidades de archivos (modales)

- **.txt/.txts**: separa un archivo de texto en varios archivos.
- **.txt/.cvs**: combina varios archivos `.txt`/`.csv`.
- **Convert Word to Pdf**: convierte uno o varios `.docx` a `.pdf` en el cliente, conservando texto, estilos, listas, tablas e **imágenes** incrustadas (`word/media/*`). Los `.doc` antiguos deben guardarse primero como `.docx`.

## Estructura principal

| Ruta | Descripción |
| --- | --- |
| `app/page.tsx` | Interfaz principal: barra de herramientas, editores Monaco y modales |
| `app/hook/usePage.tsx` | Estado y lógica de conversión de texto, ejemplos y acciones |
| `app/layouts/` | Textos de ejemplo por modo (`1. JSON_TO_MODEL.txt`, etc.) |
| `app/custom/` | Modales de conversión y utilidades (`Alert_word_to_pdf.tsx`, `Alert_txt_separete_txt.tsx`, `Alert_txt_union_cvs.tsx`, `Alert.tsx`) |
| `lib/word-to-pdf.ts` | Lector OOXML (ZIP + XML) y generador de PDF con texto e imágenes |
| `lib/partition.ts` | Descarga de blobs y partición/union de archivos de texto |
| `lib/monaco-setup.ts` | Configuración local de Monaco y filtro de cancelaciones benignas |
| `app/monaco/vs/[...path]/route.ts` | Sirve los archivos de Monaco desde `node_modules` (sin CDN) |
| `app/css/style.css` | Estilos del área de trabajo estilo VS Code |

## Librerías utilizadas

### Dependencias (`dependencies`)

| Librería | Uso |
| --- | --- |
| `next` (16.5.3) | Framework web (App Router, rutas y compilación) |
| `react`, `react-dom` (19.3.1) | Interfaz de usuario |
| `@monaco-editor/react` (^4.7.0) | Componentes `<Editor>` con Monaco; usa `@monaco-editor/loader` y `monaco-editor` para los editores, resaltado y Command Palette (F1 / Ctrl+Shift+P) |
| `fflate` (^0.8.4) | Descompresión ZIP de los `.docx` (`unzipSync`) |
| `jspdf` (^4.2.1) | Generación de los PDF (`pdf.text`, `pdf.addImage`) |
| `@base-ui/react` (^1.10.0) | Primitivas de UI base de los componentes `components/ui/*` |
| `shadcn` (^4.24.1) | Componentes de interfaz estilo shadcn/ui (diálogos, botones, select, badges, etc.) |
| `class-variance-authority` (^0.7.1) | Variantes de estilos para los componentes de UI |
| `cn` (^0.5.2) | Utilidad `cn` (reexportada en `lib/utils.ts`) para combinar clases CSS |
| `lucide-react` (^1.96.0) | Iconos |
| `tw-animate-css` (^1.5.0) | Animaciones para Tailwind CSS |

### Dependencias de desarrollo (`devDependencies`)

| Librería | Uso |
| --- | --- |
| `typescript` (^5) | Tipado estático |
| `tailwindcss` (4.3.3) + `@tailwindcss/turbopack` (4.3.3) | Estilos utilitarios con Turbopack |
| `eslint` (^10) + `eslint-config-next` (16.5.3) | Linting |
| `@types/node`, `@types/react`, `@types/react-dom` | Tipos de TypeScript |

## Cómo ejecutarlo

Requiere **Node.js** y **npm**.

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000). Para producción:

```bash
npm run build
npm run start
```

Para verificar el código:

```bash
npx tsc --noEmit
npm run lint
```

## Docker

Con Docker Compose:

```bash
docker compose up --build
```

O sin Compose:

```bash
docker build -t convert-files .
docker run --rm -p 3000:3000 convert-files
```

Luego abre [http://localhost:3000](http://localhost:3000). La imagen instala solo dependencias de producción y conserva `node_modules/monaco-editor/min/vs`, necesario para la ruta `/monaco/vs`.

## Notas

- Toda la conversión se ejecuta en el navegador; los archivos no salen del equipo.
- Monaco se sirve localmente desde `node_modules/monaco-editor/min/vs` mediante la ruta `/monaco/vs/[...path]`, por lo que no depende de un CDN externo.
