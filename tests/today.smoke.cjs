// End-to-end test for the Today dashboard: read-only launch pop-up, Today tab,
// to-dos and reminders.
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
  const tab = page.locator('.today-page')

  /** To-do texts in order (inputs on the tab, plain text in the pop-up). */
  const todoTexts = async (scope, expected) => {
    const read = () => scope.locator('.today-todo-text').evaluateAll((els) => els.map((e) => e.value ?? e.textContent))
    if (expected) {
      for (let i = 0; i < 30; i++) {
        if (JSON.stringify(await read()) === JSON.stringify(expected)) break
        await page.waitForTimeout(100)
      }
    }
    return read()
  }

  // ---------- First launch: clean, read-only pop-up ----------
  await page.goto(URL + '#/calendar')
  await overlay.waitFor()
  assert.equal(await overlay.locator('.today-weekday').textContent(), 'Monday')
  assert.equal(await overlay.locator('.today-date').textContent(), '30 November')
  await overlay.getByText('Nothing on today').waitFor()
  await overlay.getByText('Nothing to do', { exact: true }).waitFor()
  await overlay.getByText('No reminders', { exact: true }).waitFor()
  assert.equal(await overlay.getByLabel('Add a to-do').count(), 0, 'no add box in the pop-up')
  assert.equal(await overlay.getByRole('button', { name: '+ Add' }).count(), 0, 'no add reminder in the pop-up')

  // Seed calendar events (one-off, all-day, weekly repeating, and tomorrow)
  await page.evaluate((events) => new Promise((res) => {
    const r = indexedDB.open('my-productivity')
    r.onsuccess = () => {
      const tx = r.result.transaction(['events', 'reminders'], 'readwrite')
      events.forEach((e) => tx.objectStore('events').put(e))
      // A reminder already ticked the last 3 days (for the streak)
      tx.objectStore('reminders').put({ id: 'seed', text: 'Read 10 pages', weekdays: [0, 1, 2, 3, 4, 5, 6], doneDates: ['2026-11-27', '2026-11-28', '2026-11-29'], createdAt: 1 })
      tx.oncomplete = () => { r.result.close(); res() }
    }
  }), [
    ev('1', 'Staff meeting', '2026-11-30', '15:30', '16:30', 'purple'),
    ev('2', 'Swim', '2026-11-02', '07:00', '08:00', 'blue', { repeats: 1, recurrence: { kind: 'weekly', weekdays: [1, 3], until: null } }),
    ev('3', 'Mum’s birthday', '2026-11-30', '00:00', '01:00', 'yellow', { allDay: true }),
    ev('4', 'Dentist', '2026-12-01', '09:00', '10:00', 'red'),
  ])
  await overlay.getByRole('button', { name: 'Continue' }).click()
  await overlay.waitFor({ state: 'detached' })

  // ---------- Today tab: add and manage things ----------
  await page.goto(URL + '#/today')
  await page.reload()
  await tab.waitFor()
  assert.equal(await overlay.count(), 0, 'no pop-up on the Today tab itself')
  assert.equal(await page.locator('.tab-bar-item.active').textContent(), 'Today')
  for (const t of ['Buy milk', 'Call dentist', 'Email Sam', 'Book flights']) {
    await tab.getByLabel('Add a to-do').fill(t)
    await page.keyboard.press('Enter')
  }
  assert.deepEqual(await todoTexts(tab, ['Buy milk', 'Call dentist', 'Email Sam', 'Book flights']), ['Buy milk', 'Call dentist', 'Email Sam', 'Book flights'])
  await tab.getByRole('checkbox', { name: 'Mark Call dentist done' }).click()
  assert.deepEqual(await todoTexts(tab, ['Buy milk', 'Email Sam', 'Book flights', 'Call dentist']), ['Buy milk', 'Email Sam', 'Book flights', 'Call dentist'], 'done items go to the bottom')
  await tab.getByRole('button', { name: 'Remove Email Sam' }).click()
  await tab.locator('.today-section-head h2', { hasText: 'To do (2)' }).waitFor()
  await tab.locator('.today-todo-text').first().fill('Buy milk and bread')
  await page.keyboard.press('Enter')

  // Reminders
  const rem = tab.locator('section[aria-label="Reminders"]')
  const addReminder = async (text, offDays = []) => {
    await rem.getByRole('button', { name: '+ Add' }).click()
    await rem.getByLabel('New reminder').fill(text)
    for (const d of offDays) await rem.locator('.rem-form').getByRole('button', { name: d }).click()
    await rem.getByRole('button', { name: 'Add reminder' }).click()
    await rem.locator('.rem-form').waitFor({ state: 'detached' })
  }
  await addReminder('Work out', ['Tuesday', 'Thursday', 'Saturday', 'Sunday'])
  await addReminder('Drink water')
  await addReminder('Long run', ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Sunday'])
  await rem.getByText('Mon, Wed, Fri').waitFor()
  await rem.getByText('Not today (1)').waitFor()
  assert.deepEqual(await rem.locator('.rem-list').first().locator('.rem-title').allTextContents(), ['Read 10 pages', 'Work out', 'Drink water'])
  await rem.getByRole('button', { name: 'Not today (1)' }).click()
  await rem.locator('.not-today .rem-sub', { hasText: 'Sat' }).waitFor()
  await rem.locator('li', { hasText: 'Read 10 pages' }).getByText('3 days in a row').waitFor()
  await rem.getByRole('checkbox', { name: 'Mark Work out done today' }).click()
  await rem.locator('h2', { hasText: 'Reminders (2 left)' }).waitFor()
  await rem.getByRole('checkbox', { name: 'Mark Read 10 pages done today' }).click()
  await rem.locator('li', { hasText: 'Read 10 pages' }).getByText('4 days in a row').waitFor()
  await rem.locator('.rem-text', { hasText: 'Drink water' }).click()
  await rem.locator('.rem-edit .rem-input').fill('Drink 2L water')
  await page.keyboard.press('Enter')
  await rem.locator('.rem-title', { hasText: 'Drink 2L water' }).waitFor()
  await rem.locator('.rem-text', { hasText: 'Long run' }).click()
  await rem.getByRole('button', { name: 'Delete reminder' }).click()
  await rem.getByText('Not today').waitFor({ state: 'detached' })
  await snap(page, 'today-02-tab-dark')

  // ---------- Fresh launch: the pop-up shows everything, read-only ----------
  await page.goto(URL + '#/calendar')
  await page.reload()
  await overlay.waitFor()
  await overlay.locator('.today-event').first().waitFor()
  assert.deepEqual(await overlay.locator('.today-event-title').allTextContents(), ['Mum’s birthday', 'Swim', 'Staff meeting'])
  assert.equal(await overlay.locator('.today-event-title', { hasText: 'Dentist' }).count(), 0, 'tomorrow not shown')
  assert.deepEqual(await todoTexts(overlay, ['Buy milk and bread', 'Book flights', 'Call dentist']), ['Buy milk and bread', 'Book flights', 'Call dentist'])
  await overlay.locator('h2', { hasText: 'Reminders (1 left)' }).waitFor()
  assert.equal(await overlay.getByRole('button', { name: 'Clear done' }).count(), 0)
  assert.equal(await overlay.getByRole('button', { name: /^Remove / }).count(), 0)
  await snap(page, 'today-01-popup-dark')
  await overlay.locator('.today-overlay-scroll').evaluate((el) => (el.scrollTop = el.scrollHeight))
  await snap(page, 'today-01b-popup-reminders')
  // Ticking is still allowed in the pop-up
  await overlay.getByRole('checkbox', { name: 'Mark Drink 2L water done today' }).click()
  await overlay.locator('h2', { hasText: 'Reminders (0 left)' }).waitFor()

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

  // Tapping an event goes to that day in the calendar
  await overlay.locator('.today-event', { hasText: 'Staff meeting' }).click()
  await overlay.waitFor({ state: 'detached' })
  await page.locator('.time-event', { hasText: 'Staff meeting' }).waitFor()

  // Clear done on the tab
  await page.goto(URL + '#/today')
  await tab.waitFor()
  await tab.getByRole('button', { name: 'Clear done' }).click()
  assert.deepEqual(await todoTexts(tab, ['Buy milk and bread', 'Book flights']), ['Buy milk and bread', 'Book flights'])

  // Settings switch turns the pop-up off
  await page.goto(URL + '#/settings')
  await page.getByRole('switch', { name: 'Show Today when opening' }).uncheck({ force: true })
  await page.goto(URL + '#/notes')
  await page.reload()
  await page.locator('.notes-title').waitFor()
  await page.waitForTimeout(300)
  assert.equal(await overlay.count(), 0, 'turned off in Settings')

  // Light mode screenshot
  await page.evaluate(() => localStorage.setItem('today.onOpen', 'on'))
  await page.emulateMedia({ colorScheme: 'light' })
  await page.reload()
  await overlay.waitFor()
  await snap(page, 'today-03-popup-light')

  // Next day (Tuesday): ticks reset; the Mon/Wed/Fri reminder isn't due
  await page.clock.fastForward('24:00:00')
  await page.reload()
  await overlay.waitFor()
  const rem2 = overlay.locator('section[aria-label="Reminders"]')
  await rem2.locator('.rem-title').first().waitFor()
  assert.deepEqual(await rem2.locator('.rem-title').allTextContents(), ['Read 10 pages', 'Drink 2L water'])
  assert.equal(await rem2.getByRole('checkbox', { name: 'Mark Drink 2L water done today' }).getAttribute('aria-checked'), 'false')
  await rem2.locator('li', { hasText: 'Read 10 pages' }).getByText('4 days in a row').waitFor()
  assert.deepEqual(errors, [])
  await ctx.close()

  // iPad
  const ipad = await browser.newContext({ ...devices['iPad Pro 11 landscape'], colorScheme: 'dark' })
  const p2 = await ipad.newPage()
  await p2.clock.setFixedTime(new Date('2026-11-30T08:00:00'))
  await p2.goto(URL + '#/notes')
  await p2.getByRole('dialog', { name: 'Today' }).waitFor()
  await snap(p2, 'today-04-ipad')
  await ipad.close()

  await browser.close()
  console.log('ALL TODAY TESTS PASSED')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
