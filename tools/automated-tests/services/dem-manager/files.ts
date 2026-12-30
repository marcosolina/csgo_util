import type { APIRequestContext, APIResponse } from '@playwright/test'
import { signed } from '../../lib/security'
import { settings } from '../../lib/settings'

/** One file of dem-manager's list. */
export interface IDemFileEntry {
  name: string
  map_name: string
  size: string
  url: string
}

/** `GET /demmanager/files`: every file, by the night in its name (yyyy-MM-dd). */
export async function listDemFiles(request: APIRequestContext): Promise<Record<string, IDemFileEntry[]>> {
  const response = await request.get(`${settings().demManager}/files`)
  if (!response.ok()) throw new Error(`GET /files answered ${response.status()}`)
  const body = (await response.json()) as { files: Record<string, IDemFileEntry[]> }
  return body.files
}

/** `POST /demmanager/files`: uploads a demo as server-helper does (multipart, field `file`). */
export function uploadDemFile(request: APIRequestContext, name: string, bytes: Buffer): Promise<APIResponse> {
  return request.post(`${settings().demManager}/files`, {
    headers: signed(),
    multipart: { file: { name, mimeType: 'application/octet-stream', buffer: bytes } },
    failOnStatusCode: false,
  })
}

/** `GET /demmanager/files/<name>`: the demo's bytes. */
export function downloadDemFile(request: APIRequestContext, name: string): Promise<APIResponse> {
  return request.get(`${settings().demManager}/files/${encodeURIComponent(name)}`, { failOnStatusCode: false })
}

/** `DELETE /demmanager/files/<name>`: takes the demo off the parse queue (the file stays). */
export function removeFromQueue(request: APIRequestContext, name: string): Promise<APIResponse> {
  return request.delete(`${settings().demManager}/files/${encodeURIComponent(name)}`, { headers: signed(), failOnStatusCode: false })
}
