import { expect, type Page } from '@playwright/test'

export async function open(page: Page, hash = '') {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()) })
  await page.goto('./' + hash)
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 40000 })
  return problems
}
export const arrive = (page: Page, id: string) =>
  page.waitForFunction((x) => !window.spaceChart.scene.flying && window.spaceChart.scene.focusId === x, id, { timeout: 25000 })
export const where = (page: Page, id: string) => page.evaluate((x) => window.spaceChart.scene.screenPosition(x), id)
export const showPanel = async (page: Page) => { if (await page.locator('#menu').isVisible()) await page.locator('#menu').click() }
export const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
