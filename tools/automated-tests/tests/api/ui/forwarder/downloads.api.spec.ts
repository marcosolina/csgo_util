import { test, expect } from '../../../../fixtures/test'
import { DEMOS } from '../../../../lib/demos'
import { readDemo } from '../../../../lib/scratchDemos'
import { settings } from '../../../../lib/settings'

// The UI host's .dem download (`/ixigoui/services/.../files/<demo>`, ForwardHttpReqCmdHandler), what the
// Dem files page's download button asks: the demo byte for byte, with its name, and a download the browser
// drops part way costs the UI host nothing. It once held each demo in direct memory and never gave back
// a dropped one's: after about 40 every download answered 500 until a restart (task 06, round 2).
const demo = DEMOS.quickInferno
const url = (file: string) => `${settings().ui}/services/ixigo-dem-manager/demmanager/files/${encodeURIComponent(file)}`
/** More dropped downloads than broke the old forwarder. */
const DROPPED = 60

test('a demo downloads through the UI host byte for byte, with its name; an unknown one answers 404', async ({ request }) => {
  const response = await request.get(url(demo.file))
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type'], 'the content type').toContain('application/octet-stream')
  expect(response.headers()['content-disposition'], 'the name it is saved under').toContain(demo.file)
  const bytes = await readDemo(demo)
  expect((await response.body()).equals(bytes), 'the download against the demo').toBe(true)
  // Said before it comes, so that a download that was cut is known for one (the setup's own downloads ask for it)
  expect(response.headers()['content-length'], 'its length').toBe(String(bytes.length))
  const unknown = await request.get(url('auto-20991231-0000-de_none-Counter-Strike_2.dem'), { failOnStatusCode: false })
  expect(unknown.status(), 'an unknown demo').toBe(404)
})

test(`after ${DROPPED} downloads dropped part way, a download still comes whole`, async ({ request }) => {
  test.setTimeout(120_000)
  // Node's own fetch to this PC, aborted once the answer starts: as a closed tab drops a download.
  for (let batch = 0; batch < DROPPED / 10; batch++) {
    await Promise.all(
      Array.from({ length: 10 }, async () => {
        const abort = new AbortController()
        const response = await fetch(url(demo.file), { signal: abort.signal })
        const reader = response.body?.getReader()
        await reader?.read()
        abort.abort()
        await reader?.cancel().catch(() => undefined)
      }),
    )
  }
  const response = await request.get(url(demo.file), { failOnStatusCode: false })
  expect(response.status(), `a download after ${DROPPED} dropped ones`).toBe(200)
  expect((await response.body()).equals(await readDemo(demo)), 'the download against the demo').toBe(true)
})
