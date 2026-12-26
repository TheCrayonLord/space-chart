import { expect, test } from '@playwright/test'
import { arrive, open } from './helpers'

test('things visibly move as soon as the chart opens, and Now returns to real time', async ({ page }) => {
  await open(page)
  await expect(page.locator('#time .speed')).toContainText('2 minutes a second')
  const at = () => page.evaluate(() => ({ t: +window.spaceChart.clock.now(), p: ['iss', 'hubble', 'tiangong'].map((i) => window.spaceChart.scene.screenPosition(i)!) }))
  const a = await at()
  await page.waitForTimeout(3000)
  const b = await at()
  expect(b.t - a.t).toBeGreaterThan(300000)
  expect(Math.max(...a.p.map((q, k) => Math.hypot(q.x - b.p[k].x, q.y - b.p[k].y)))).toBeGreaterThan(8)
  await page.getByRole('button', { name: 'Now' }).click()
  expect(await page.evaluate(() => window.spaceChart.clock.rate)).toBe(1)
  expect(await page.evaluate(() => Math.abs(+window.spaceChart.clock.now() - Date.now()))).toBeLessThan(2000)
})
test('people who ask for less motion get real time', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  expect(await page.evaluate(() => window.spaceChart.clock.rate)).toBe(1)
})
test('pass predictions start from the real present, not the sped-up chart', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('space-chart-place', '{"lat":39.7,"lon":-105}'))
  await open(page, '#iss')
  await arrive(page, 'iss')
  const first = page.locator('#info .ahead .dates button').first()
  const before = await first.textContent()
  await page.evaluate(() => window.spaceChart.clock.setDate(new Date(Date.now() + 2 * 86400000)))
  await page.waitForTimeout(1500)
  expect(await first.textContent()).toBe(before)
})
