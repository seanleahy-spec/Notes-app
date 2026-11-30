// Shared test helpers.
const { chromium } = require('playwright')

/**
 * Launches Chromium. Unless `showToday` is true, every new page has the
 * "Show Today when opening" setting turned off so the launch pop-up doesn't
 * cover the screen being tested.
 */
async function launchBrowser({ showToday = false } = {}) {
  const browser = await chromium.launch()
  const newContext = browser.newContext.bind(browser)
  browser.newContext = async (options) => {
    const ctx = await newContext(options)
    if (!showToday) await ctx.addInitScript(() => {
      try {
        if (!localStorage.getItem('today.onOpen')) localStorage.setItem('today.onOpen', 'off')
      } catch {}
    })
    return ctx
  }
  return browser
}

module.exports = { launchBrowser }
