// End-to-end test for the Today dashboard (launch pop-up + tab + to-dos).
// Usage: npm run build && npx vite preview --port 4173 &  node tests/today.smoke.cjs [screenshotDir]
const assert = require('assert')
const { devices } = require('playwright')
const { launchBrowser } = require('./helpers.cjs')

const URL = process.env.APP_URL || 'http://localhost:4173/'
const shots = process.argv[2]
const snap = async (page, name) => {
  if (!shots) return
  await page.evaluate(() => document.activeElement?.blur())
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${shots}/${name}.png` })
}
const ev = (id, title, date, startTime, endTime, color, extra = {}) => ({
  id, title, date, allDay: false, startTime, endTime, notes: '', color, recurrence: null, repeats: 0, exceptions: [],
  createdAt: 1, updatedAt: 1, ...extra,
})

;(async () => {
  const browser = await launchBrowser({ showToday: true })
  const ctx = await browser.newContext({ ...devices['iPhone 15'], colorScheme: 'dark' })
  const page = await ctx.newPage()
  await page.clock.install({ time: new Date('2026-11-30T08:00:00') }) // a Monday
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const overlay = page.getByRole('dialog', { name: 'Today' })

  // First launch: pop-up shows, nothing on yet
  await page.goto(URL + '#/calendar')
  await overlay.waitFor()
  assert.equal(await overlay.locator('.today-weekday').textContent(), 'Monday')
  assert.equal(await overlay.locator('.today-date').textContent(), '30 November')
  await overlay.getByText('Nothing on today').waitFor()
  await overlay.getByText('Nothing to do. Add something above.').waitFor()

  // Seed calendar events (one-off, all-day, weekly repeating, and tomorrow)
  await page.evaluate((events) => new Promise((res) => {
    const r = indexedDB.open('my-productivity')
    r.onsuccess = () => {
      const tx = r.result.transaction('events', 'readwrite')
      events.forEach((e) => tx.objectStore('events').put(e))
      tx.oncomplete = () => { r.result.close(); res() }
    }
  }), [
    ev('1', 'Staff meeting', '2026-11-30', '15:30', '16:30', 'purple'),
    ev('2', 'Swim', '2026-11-02', '07:00', '08:00', 'blue', { repeats: 1, recurrence: { kind: 'weekly', weekdays: [1, 3], until: null } }),
    ev('3', 'Mum’s birthday', '2026-11-30', '00:00', '01:00', 'yellow', { allDay: true }),
    ev('4', 'Dentist', '2026-12-01', '09:00', '10:00', 'red'),
  ])

  // To-dos
  for (const t of ['Buy milk', 'Call dentist', 'Email Sam', 'Book flights']) {
    await overlay.getByLabel('Add a to-do').fill(t)
    await page.keyboard.press('Enter')
  }
  const todoTexts = async (expected) => {
    // Wait (briefly) for the list to settle on the expected order, then return what's there.
    if (expected) {
      await page
        .waitForFunction((exp) => JSON.stringify([...document.querySelectorAll('.today-todo-text')].map((e) => e.value)) === JSON.stringify(exp), expected, { timeout: 3000 })
        .catch(() => {})
    }
    return page.locator('.today-todo-text').evaluateAll((els) => els.map((e) => e.value))
  }
  assert.deepEqual(await todoTexts(['Buy milk', 'Call dentist', 'Email Sam', 'Book flights']), ['Buy milk', 'Call dentist', 'Email Sam', 'Book flights'])
  await overlay.getByRole('checkbox', { name: 'Mark Call dentist done' }).click()
  assert.deepEqual(await todoTexts(['Buy milk', 'Email Sam', 'Book flights', 'Call dentist']), ['Buy milk', 'Email Sam', 'Book flights', 'Call dentist'], 'done items go to the bottom')
  await overlay.getByRole('button', { name: 'Remove Email Sam' }).click()
  await overlay.locator('.today-section-head h2', { hasText: 'To do (2)' }).waitFor()

  // Reload = fresh launch: pop-up again, with today's events (repeating included) and saved to-dos
  await page.reload()
  await overlay.waitFor()
  await overlay.locator('.today-event').first().waitFor()
  assert.deepEqual(await overlay.locator('.today-event-title').allTextContents(), ['Mum’s birthday', 'Swim', 'Staff meeting'])
  assert.equal(await overlay.locator('.today-event-title', { hasText: 'Dentist' }).count(), 0, 'tomorrow not shown')
  assert.deepEqual(await todoTexts(['Buy milk', 'Book flights', 'Call dentist']), ['Buy milk', 'Book flights', 'Call dentist'])
  await snap(page, 'today-01-popup-dark')

  // Edit a to-do's text
  await overlay.locator('.today-todo-text').first().fill('Buy milk and bread')
  await page.keyboard.press('Enter')

  // Continue closes it
  await overlay.getByRole('button', { name: 'Continue' }).click()
  await overlay.waitFor({ state: 'detached' })
  await page.locator('.calendar-title').waitFor()

  // Back after 5 minutes: no pop-up. After 31 minutes: pop-up.
  const setVisibility = (state) =>
    page.evaluate((s) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s })
      document.dispatchEvent(new Event('visibilitychange'))
    }, state)
  await setVisibility('hidden')
  await page.clock.fastForward('05:00')
  await setVisibility('visible')
  await page.waitForTimeout(200)
  assert.equal(await overlay.count(), 0, 'not shown after a short break')
  await setVisibility('hidden')
  await page.clock.fastForward('31:00')
  await setVisibility('visible')
  await overlay.waitFor()
  assert.deepEqual(await todoTexts(['Buy milk and bread', 'Book flights', 'Call dentist']), ['Buy milk and bread', 'Book flights', 'Call dentist'])

  // Tapping an event goes to that day in the calendar
  await overlay.locator('.today-event', { hasText: 'Staff meeting' }).click()
  await overlay.waitFor({ state: 'detached' })
  await page.locator('.time-event', { hasText: 'Staff meeting' }).waitFor()

  // Clear done
  await page.goto(URL + '#/today')
  await page.locator('.today-page').waitFor()
  assert.equal(await overlay.count(), 0, 'no pop-up on the Today tab itself')
  assert.equal(await page.locator('.tab-bar-item.active').textContent(), 'Today')
  await snap(page, 'today-02-tab-dark')
  await page.getByRole('button', { name: 'Clear done' }).click()
  assert.deepEqual(await todoTexts(['Buy milk and bread', 'Book flights']), ['Buy milk and bread', 'Book flights'])

  // Settings switch turns the pop-up off
  await page.goto(URL + '#/settings')
  await page.getByRole('switch', { name: 'Show Today when opening' }).uncheck({ force: true })
  await page.goto(URL + '#/notes')
  await page.reload()
  await page.locator('.notes-title').waitFor()
  await page.waitForTimeout(300)
  assert.equal(await overlay.count(), 0, 'turned off in Settings')

  // Light mode + iPad screenshots
  await page.evaluate(() => localStorage.setItem('today.onOpen', 'on'))
  await page.emulateMedia({ colorScheme: 'light' })
  await page.reload()
  await overlay.waitFor()
  await snap(page, 'today-03-popup-light')
  assert.deepEqual(errors, [])
  await ctx.close()

  const ipad = await browser.newContext({ ...devices['iPad Pro 11 landscape'], colorScheme: 'dark' })
  const p2 = await ipad.newPage()
  await p2.clock.setFixedTime(new Date('2026-11-30T08:00:00'))
  await p2.goto(URL + '#/notes')
  await p2.getByRole('dialog', { name: 'Today' }).waitFor()
  await p2.getByLabel('Add a to-do').fill('Plan Term 1')
  await p2.keyboard.press('Enter')
  await snap(p2, 'today-04-ipad')
  await ipad.close()

  await browser.close()
  console.log('ALL TODAY TESTS PASSED')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
