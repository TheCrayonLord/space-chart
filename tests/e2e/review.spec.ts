import { expect, test } from '@playwright/test'
import { arrive, open, showPanel, where } from './helpers'

const state = 'window.spaceChart.scene'
test('double-clicking a thing flies to that thing', async ({ page, isMobile }) => {
  test.skip(isMobile, 'mouse only')
  await open(page)
  const m = (await where(page, 'moon'))!
  await page.mouse.click(m.x, m.y)
  await page.waitForTimeout(150)
  await page.mouse.click(m.x, m.y)
  await arrive(page, 'moon')
  await expect(page.locator('#info h2')).toHaveText('Moon')
})
test('zooming during a flight does not send you back', async ({ page }) => {
  await open(page)
  await page.evaluate(() => window.spaceChart.go('jupiter'))
  await page.waitForTimeout(1500)
  await page.evaluate(() => window.spaceChart.scene.zoomBy(1.2))
  await arrive(page, 'jupiter')
})
test('following a satellite past its data returns to Earth and says why', async ({ page }) => {
  await open(page, '#iss')
  await arrive(page, 'iss')
  await page.evaluate(() => window.spaceChart.clock.setDate(new Date(Date.now() + 30 * 86400000)))
  await arrive(page, 'earth')
  await expect(page.locator('#notice')).toContainText('tracking data')
  await expect(page.locator('#info .fly')).toBeHidden()
})
test('satellites hide when time runs too fast to follow', async ({ page }) => {
  await open(page)
  await page.evaluate(() => window.spaceChart.clock.setRate(3600))
  await expect(page.locator('#notice')).toContainText('hidden at this speed')
})
test('a silent CelesTrak does not hold up the rest', async ({ page }) => {
  await page.route('**/data/satellites.json', async (r) => { const d = await (await r.fetch()).json(); d.generated = new Date(Date.now() - 4 * 86400000).toISOString(); await r.fulfill({ json: d }) })
  await page.route(/celestrak\.org/, () => {})
  await page.goto('./')
  await expect(page.locator('#groups [data-group="Other galaxies"]')).toBeAttached({ timeout: 15000 })
  await expect(page.locator('#notice')).toContainText('fresh satellite')
})
test('starting the tour clears a half-made measurement; Escape cancels one', async ({ page }) => {
  await open(page, '#mars')
  await arrive(page, 'mars')
  await page.getByRole('button', { name: 'Measure from here' }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#ruler')).toBeHidden()
  await page.evaluate(() => { window.spaceChart.scene.ruler = { from: 'mars', to: null } })
  await expect(page.locator('#ruler')).toBeVisible()
  await showPanel(page)
  await page.getByRole('button', { name: 'Take the tour' }).click({ force: true })
  await expect(page.locator('#ruler')).toBeHidden()
})
test('the back button returns to the last place', async ({ page }) => {
  await open(page, '#mars')
  await arrive(page, 'mars')
  await page.evaluate(() => window.spaceChart.go('venus'))
  await arrive(page, 'venus')
  await page.goBack()
  await arrive(page, 'mars')
})
test('the Sun lists planets, not thousands of asteroids', async ({ page }) => {
  await open(page, '#sun')
  await arrive(page, 'sun')
  await page.evaluate(() => window.spaceChart.go('sun'))
  expect(await page.locator('#info .chips button').count()).toBeLessThan(40)
})
test('surfaces are released after many visits', async ({ page }) => {
  await open(page)
  await page.evaluate(async () => {
    const s = window.spaceChart.scene, ids = [...window.spaceChart.registry.all()].filter((o) => o.kind === 'exoplanet').slice(0, 90)
    for (const o of ids) { s.goTo(o.id, true); s.render() }
  })
  expect(await page.evaluate(`${state}.drawnBodies`)).toBeLessThanOrEqual(40)
})
