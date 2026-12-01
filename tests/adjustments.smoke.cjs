// End-to-end test for: fresh dialog inputs, read-only Today pop-up, folders,
// list items without tick boxes, savings goals and the scoreboard types.
const assert = require('assert')
const { devices } = require('playwright')
const { launchBrowser } = require('./helpers.cjs')

const URL = process.env.APP_URL || 'http://localhost:4173/'
const shots = process.argv[2]
const snap = async (page, name) => {
  if (!shots) return
  await page.evaluate(() => {
    document.activeElement?.blur()
    document.querySelectorAll('.page-scroll, .nt-table-wrap').forEach((el) => {
      el.scrollTop = 0
      el.scrollLeft = 0
    })
  })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${shots}/${name}.png` })
}

;(async () => {
  const browser = await launchBrowser()
  const ctx = await browser.newContext({ ...devices['iPhone 15'], colorScheme: 'dark' })
  const page = await ctx.newPage()
  global.__page = page
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00')) // a Tuesday
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const dialog = page.locator('.dialog')

  const create = async (kind, title) => {
    await page.goto(URL + '#/notes')
    await page.getByRole('button', { name: 'New note' }).click()
    await page.getByRole('button', { name: new RegExp('^' + kind + ' ') }).click()
    await page.getByLabel('Note title').fill(title)
  }

  // ---------- Dialog text doesn't carry over (account name -> balance) ----------
  await create('Money', 'Savings tracker')
  await page.locator('section[aria-label="Accounts"]').getByRole('button', { name: '+ Add' }).click()
  await page.locator('.dialog-input').fill('Savings')
  await dialog.getByRole('button', { name: 'Next' }).click()
  await dialog.getByText('Starting balance for Savings').waitFor()
  assert.equal(await page.locator('.dialog-input').inputValue(), '', 'balance box starts empty')
  await page.locator('.dialog-input').fill('2500')
  await dialog.getByRole('button', { name: 'Add' }).click()

  // ---------- Savings goal: $10,000 by 1 Dec 2027, counting the Savings account ----------
  const goals = page.locator('section[aria-label="Savings goals"]')
  await goals.getByRole('button', { name: '+ Add' }).click()
  await page.getByLabel('Goal name').fill('Save $10,000')
  await page.getByLabel('Target amount').fill('10000')
  assert.equal(await page.getByLabel('Target date').inputValue(), '2027-12-01', 'defaults to a year from today')
  await goals.locator('.nt-chip', { hasText: 'Savings' }).click()
  await goals.getByRole('button', { name: 'Add goal' }).click()
  await page.getByTestId('goal').waitFor()
  assert.match(await page.getByTestId('goal-saved').textContent(), /2,500\.00/)
  // 7,500 left over 365 days
  assert.match(await page.getByTestId('goal-plan').textContent(), /\$626 a month \(\$144 a week\)/)
  assert.equal(await page.getByTestId('goal-status').textContent(), 'On track')
  await snap(page, 'adj-01-money-goal')
  // A month later with nothing added: behind (wait for autosave before reloading)
  await page.waitForTimeout(700)
  await page.clock.setFixedTime(new Date('2027-01-01T10:00:00'))
  await page.reload()
  await page.getByTestId('goal').waitFor()
  assert.match(await page.getByTestId('goal-status').textContent(), /^Behind by \$6\d\d$/)
  // Depositing into Savings moves the goal
  await page.locator('.nt-row-main', { hasText: 'Savings' }).click()
  await page.getByRole('button', { name: 'In', exact: true }).click()
  await page.locator('.nt-entry-form').getByLabel('Amount').fill('1000')
  await page.getByLabel('Description').fill('Pay day')
  await page.locator('.nt-entry-form').getByRole('button', { name: 'Add' }).click()
  assert.match(await page.getByTestId('goal-saved').textContent(), /3,500\.00/)
  assert.match(await page.getByTestId('goal-status').textContent(), /^Ahead by/)
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00'))

  // ---------- List: items with and without tick boxes ----------
  await create('List', 'Packing')
  await page.getByLabel('Add an item').fill('Passport')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'New items have a tick box' }).click()
  await page.getByLabel('Add an item').fill('Remember: flight leaves 7am')
  await page.keyboard.press('Enter')
  await page.locator('.nt-row', { hasText: 'Remember' }).locator('.nt-bullet').waitFor()
  assert.equal(await page.locator('.nt-row', { hasText: 'Remember' }).getByRole('checkbox').count(), 0)
  assert.equal(await page.locator('.nt-row', { hasText: 'Passport' }).getByRole('checkbox').count(), 1)
  await page.getByRole('button', { name: 'New items are just listed' }).waitFor() // remembered
  await snap(page, 'adj-02-list')

  // ---------- Table gridlines render ----------
  await create('Table', 'Grid')
  const border = await page.locator('.nt-table tbody td.col-text').first().evaluate((el) => getComputedStyle(el).borderRightWidth)
  assert.equal(border, '1px')
  await snap(page, 'adj-03-table')

  // ---------- Scoreboard: Tally ----------
  await create('Scoreboard', 'Pool with Dad')
  await page.getByRole('button', { name: /^Tally / }).click()
  await page.getByRole('button', { name: 'Player Player 1' }).click()
  await dialog.getByRole('button', { name: 'Rename' }).click()
  await page.locator('.dialog-input').fill('Me')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Player Player 2' }).click()
  await dialog.getByRole('button', { name: 'Rename' }).click()
  assert.equal(await page.locator('.dialog-input').inputValue(), 'Player 2')
  await page.locator('.dialog-input').fill('Dad')
  await dialog.getByRole('button', { name: 'Save' }).click()
  for (const w of ['Dad', 'Dad', 'Me', 'Dad']) await page.getByRole('button', { name: `${w} won a game` }).click()
  assert.equal(await page.getByTestId('wins-Dad').textContent(), '3')
  assert.equal(await page.getByTestId('wins-Me').textContent(), '1')
  await page.getByText('Game 4 · Dad won').waitFor()
  await page.getByRole('button', { name: 'Undo last' }).click()
  assert.equal(await page.getByTestId('wins-Dad').textContent(), '2')
  await snap(page, 'adj-04-tally')

  // ---------- Scoreboard: Ping pong ----------
  await create('Scoreboard', 'Ping pong')
  await page.getByRole('button', { name: /^Ping pong / }).click()
  const pt = (who) => page.getByRole('button', { name: `Point to Player ${who}` }).click()
  const serving = async () => ((await page.getByTestId('pp-serve-0').textContent()).includes('Serving') ? 1 : 2)
  assert.equal(await serving(), 1, 'player 1 serves first')
  await pt(1); await pt(2)
  assert.equal(await serving(), 2, 'serve swaps after 2 points')
  await pt(1); await pt(2)
  assert.equal(await serving(), 1)
  // to 10-10
  for (let i = 0; i < 8; i++) { await pt(1); await pt(2) }
  assert.equal(await page.getByTestId('pp-status').textContent(), 'Deuce')
  const s1 = await serving()
  await pt(1)
  assert.equal(await page.getByTestId('pp-status').textContent(), 'Advantage Player 1')
  assert.notEqual(await serving(), s1, 'every point at deuce')
  await pt(1) // 12-10
  assert.equal(await page.getByTestId('pp-games').textContent(), 'Games 1–0')
  assert.equal(await page.getByTestId('pp-points-0').textContent(), '0')
  assert.equal(await serving(), 2, 'other player serves first in game 2')
  for (let i = 0; i < 11; i++) await pt(1)
  await page.getByTestId('pp-status').getByText('Player 1 wins 2–0').waitFor()
  await snap(page, 'adj-05-pingpong')
  await page.getByRole('button', { name: 'Undo point' }).click()
  assert.equal(await page.getByTestId('pp-points-0').textContent(), '10')

  // ---------- Scoreboard: Darts (501, double out) ----------
  await create('Scoreboard', 'Darts')
  await page.getByRole('button', { name: /^Darts / }).click()
  const throwScore = async (n) => {
    await page.getByLabel('Score for this turn').fill(String(n))
    await page.getByRole('button', { name: 'Enter', exact: true }).click()
  }
  await throwScore(179)
  await dialog.getByText('Not a possible score').waitFor()
  await dialog.getByRole('button', { name: 'OK' }).click()
  await throwScore(180) // P1 321
  await throwScore(100) // P2 401
  await page.getByRole('button', { name: '180', exact: true }).click() // P1 141 via quick button
  await throwScore(60) // P2 341
  await throwScore(150) // P1 bust (below 0)
  assert.equal(await page.getByTestId('darts-left-Player 1').textContent(), '141')
  await page.locator('.sc-turns li.bust').first().waitFor()
  await throwScore(45) // P2 296
  await throwScore(140) // P1 leaves 1 -> bust with double out
  assert.equal(await page.getByTestId('darts-left-Player 1').textContent(), '141')
  await throwScore(26) // P2 270
  await throwScore(141) // P1 checkout
  await dialog.getByText('Checkout?').waitFor()
  await dialog.getByRole('button', { name: 'Yes, a double' }).click()
  await page.getByTestId('darts-status').getByText('Player 1 wins').waitFor()
  assert.equal(await page.getByTestId('darts-left-Player 2').textContent(), '270')
  await snap(page, 'adj-06-darts')

  // ---------- Scoreboard: Mini golf ----------
  await create('Scoreboard', 'Mini golf')
  await page.getByRole('button', { name: /^Mini golf / }).click()
  await page.getByRole('group', { name: 'Holes' }).getByRole('button', { name: '9' }).click()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'One more stroke for Player 1' }).click()
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'One more stroke for Player 2' }).click()
  assert.equal(await page.getByTestId('golf-Player 2').textContent(), '6', 'capped at 6')
  assert.ok(await page.getByRole('button', { name: 'One more stroke for Player 2' }).isDisabled(), '+ disabled at the cap')
  await page.getByText('Max').waitFor()
  await page.getByRole('button', { name: 'Next hole' }).click()
  assert.match(await page.getByTestId('golf-hole').textContent(), /Hole 2/)
  await page.getByRole('button', { name: 'One more stroke for Player 1' }).click()
  await page.getByRole('button', { name: 'One more stroke for Player 1' }).click()
  await page.getByRole('button', { name: 'One more stroke for Player 2' }).click()
  assert.match(await page.locator('.sc-golf-players li').first().textContent(), /Total 5/)
  await snap(page, 'adj-07-minigolf')

  // ---------- Folders: notes + whiteboards together ----------
  await page.goto(URL + '#/notes')
  await page.getByRole('button', { name: '+ New' }).click()
  await page.locator('.dialog-input').fill('Holiday')
  await dialog.getByRole('button', { name: 'Create' }).click()
  await page.locator('.folder-row', { hasText: 'Holiday' }).waitFor()
  // Move a note via swipe action (right-click opens the row actions)
  await page.locator('.note-row', { hasText: 'Packing' }).click({ button: 'right' })
  await page.getByRole('button', { name: 'Move' }).first().click()
  await dialog.getByRole('button', { name: 'Holiday' }).click()
  await page.locator('.folder-count', { hasText: '1' }).waitFor()
  assert.equal(await page.locator('.note-row', { hasText: 'Packing' }).count(), 0, 'filed note leaves the main list')
  // Search still finds it
  await page.getByLabel('Search notes').fill('Packing')
  await page.locator('.note-row', { hasText: 'Packing' }).waitFor()
  await page.getByLabel('Search notes').fill('')
  // A whiteboard into the same folder from the Whiteboards tab
  await page.goto(URL + '#/whiteboards')
  await page.getByRole('button', { name: 'New whiteboard' }).click()
  await page.locator('.wb-viewport').waitFor()
  await page.locator('.wb-title').click()
  await page.locator('.dialog-input').fill('Trip ideas')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Board options' }).click()
  await page.getByRole('menuitem', { name: 'Move to Folder' }).click()
  await dialog.getByRole('button', { name: 'Holiday' }).click()
  await page.getByRole('button', { name: 'Boards' }).click()
  await page.locator('.folder-row', { hasText: 'Holiday' }).waitFor()
  assert.equal(await page.locator('.wb-card-name', { hasText: 'Trip ideas' }).count(), 0, 'filed board leaves the main grid')
  await snap(page, 'adj-08-boards-folders')
  await page.locator('.folder-row', { hasText: 'Holiday' }).click()
  await page.locator('.note-row', { hasText: 'Packing' }).waitFor()
  await page.locator('.note-row', { hasText: 'Trip ideas' }).waitFor()
  // Create a note straight into the folder
  await page.getByRole('button', { name: 'Add to folder' }).click()
  await dialog.getByRole('button', { name: 'Plan' }).click()
  await page.getByLabel('Note title').fill('Itinerary')
  await page.getByLabel('Add a step').fill('Book hotel')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  await page.goto(URL + '#/notes')
  await page.locator('.folder-row', { hasText: 'Holiday' }).click()
  await page.locator('.note-row', { hasText: 'Itinerary' }).waitFor()
  await snap(page, 'adj-09-folder')
  // Deleting the folder keeps its contents
  await page.getByRole('button', { name: 'Folder options' }).click()
  await page.getByRole('menuitem', { name: 'Delete Folder' }).click()
  await dialog.getByRole('button', { name: 'Delete Folder' }).click()
  await page.locator('.note-row', { hasText: 'Packing' }).waitFor()
  await page.locator('.note-row', { hasText: 'Itinerary' }).waitFor()
  assert.equal(await page.locator('.folder-row').count(), 0)

  // ---------- Today pop-up is read-only; the tab isn't ----------
  await page.evaluate(() => localStorage.setItem('today.onOpen', 'on'))
  await page.goto(URL + '#/notes')
  await page.reload()
  const overlay = page.getByRole('dialog', { name: 'Today' })
  await overlay.waitFor()
  assert.equal(await overlay.getByLabel('Add a to-do').count(), 0, 'no add box in the pop-up')
  assert.equal(await overlay.getByRole('button', { name: '+ Add' }).count(), 0, 'no add reminder in the pop-up')
  await snap(page, 'adj-10-today-popup')
  await overlay.getByRole('button', { name: 'Continue' }).click()
  await page.goto(URL + '#/today')
  await page.getByLabel('Add a to-do').waitFor()
  await page.locator('section[aria-label="Reminders"]').getByRole('button', { name: '+ Add' }).waitFor()

  assert.deepEqual(errors, [])
  await browser.close()
  console.log('ALL ADJUSTMENT TESTS PASSED')
})().catch(async (e) => {
  console.error(e)
  if (global.__page && shots) await global.__page.screenshot({ path: `${shots}/FAILURE.png` }).catch(() => {})
  if (global.__page && process.env.DUMP)
    console.error(
      'DB:',
      await global.__page
        .evaluate(() => new Promise((res) => { const r = indexedDB.open('my-productivity'); r.onsuccess = () => { const q = r.result.transaction('notes').objectStore('notes').getAll(); q.onsuccess = () => res(JSON.stringify(q.result.map((n) => ({ t: n.title, type: n.type, data: n.data })))) } }))
        .catch((x) => String(x)),
    )
  process.exit(1)
})
