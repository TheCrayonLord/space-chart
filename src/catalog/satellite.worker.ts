import type { SatRec } from 'satellite.js'
import { epochMs, frameFor, propagateTo, toSatrec, type OmmRecord } from './satellite-math'

let sats: { rec: SatRec; epoch: number }[] = []

self.onmessage = (e: MessageEvent<{ records?: OmmRecord[]; t?: number }>) => {
  if (e.data.records) sats = e.data.records.map((r) => ({ rec: toSatrec(r), epoch: epochMs(r) }))
  if (e.data.t === undefined) return
  const t = new Date(e.data.t)
  const frame = frameFor(t)
  const positions = new Float32Array(sats.length * 3)
  sats.forEach((s, k) => positions.set(propagateTo(s.rec, s.epoch, t, frame) ?? [NaN, NaN, NaN], k * 3))
  self.postMessage({ t: e.data.t, positions }, { transfer: [positions.buffer] })
}
