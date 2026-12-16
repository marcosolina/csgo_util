import type { APIResponse } from '@playwright/test'

/**
 * The body every IxiGo service answers a refusal with (`IxigoException` through the library's
 * handler). A test asserts a refusal by its `error_code`, never by its message, which may change.
 */
export interface IIxigoError {
  http_status: string
  error_msg: string
  error_code: string
}

/** The error code of a refusal, or undefined when the body is not an IxiGo error. */
export async function errorCodeOf(response: APIResponse): Promise<string | undefined> {
  try {
    const body = (await response.json()) as Partial<IIxigoError>
    return typeof body.error_code === 'string' ? body.error_code : undefined
  } catch {
    return undefined
  }
}
