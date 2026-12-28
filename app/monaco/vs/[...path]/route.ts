import { readFile } from "node:fs/promises"
import path from "node:path"

const vsRoot = path.join(process.cwd(), "node_modules", "monaco-editor", "min", "vs")

const contentTypes: Record<string, string> = {
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await context.params
  const filePath = path.resolve(vsRoot, ...segments)

  if (!filePath.startsWith(vsRoot + path.sep)) {
    return new Response("Not found", { status: 404 })
  }

  try {
    const data = await readFile(filePath)
    const type = contentTypes[path.extname(filePath).toLowerCase()] ?? "application/octet-stream"
    return new Response(data, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    })
  } catch {
    return new Response("Not found", { status: 404 })
  }
}
