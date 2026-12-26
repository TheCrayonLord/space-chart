const MIN = Date.UTC(1900, 0, 1), MAX = Date.UTC(2100, 11, 31)
/** The speed the chart opens at: real time is right, but too slow to see anything move. */
export const LIVELY = 120
export const MAX_DATE = MAX
const clamp = (t: number) => Math.min(MAX, Math.max(MIN, t))

export class Clock {
  rate = 1
  paused = false
  private base: number
  private mark: number
  private wall: () => number

  constructor(wallClock: () => number = Date.now) {
    this.wall = wallClock
    this.base = this.mark = wallClock()
  }
  now(): Date { return new Date(clamp(this.paused ? this.base : this.base + (this.wall() - this.mark) * this.rate)) }
  private rebase() { this.base = +this.now(); this.mark = this.wall() }
  setRate(r: number): void { this.rebase(); this.rate = r }
  setDate(d: Date): void { if (Number.isFinite(+d)) { this.base = clamp(+d); this.mark = this.wall() } }
  pause(): void { this.rebase(); this.paused = true }
  resume(): void { this.rebase(); this.paused = false }
  reset(): void { this.rate = 1; this.paused = false; this.base = this.mark = this.wall() }
}
