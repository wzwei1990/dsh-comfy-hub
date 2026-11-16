/**
 * The panel's asset library.
 *
 * The list is ComfyUI's own `/history` flattened to one row per produced file,
 * so nothing here invents a second index: the panel mirrors what the server
 * already knows. ComfyUI offers no delete route, so the one destructive action
 * removes the file from the Host side instead — and only inside the checkout's
 * `output` directory, named by `outputDir` in the plugin config. A path that
 * leaves that directory, or a name carrying a separator or `..`, is refused
 * rather than "fixed": a wrong delete is not recoverable.
 *
 * @module dsh-comfy-hub/assets
 */
import { existsSync, statSync, unlinkSync } from 'node:fs'
import { isAbsolute, join, resolve, sep } from 'node:path'

/**
 * One file ComfyUI produced.
 * @typedef {object} AssetItem
 * @property {string} promptId - the prompt that produced it.
 * @property {string} nodeId - the node that wrote it.
 * @property {string} kind - `image` | `video` | `audio`, from the output field it came out of.
 * @property {string} filename - the name inside ComfyUI's output area.
 * @property {string} subfolder - the relative folder ComfyUI filed it under, `''` at the root.
 * @property {string} type - ComfyUI's own type tag; only `output` is listed.
 * @property {number | null} createdAt - ms epoch from the history record, when it has one.
 * @property {number | null} seed - the sampler seed the prompt recorded, when one is readable; the one number worth reproducing an image.
 */

/** Which output field means what. */
const KIND_BY_FIELD = /** @type {const} */ ({
  images: 'image',
  gifs: 'video',
  videos: 'video',
  audio: 'audio',
})

/** The only type this library lists and deletes. */
const OUTPUT_TYPE = 'output'

/**
 * Flatten a ComfyUI `/history` payload to one row per produced file, newest
 * first. Rows are ordered by the history record's own timestamp, then by the
 * order ComfyUI listed them, so a stable list does not reshuffle between polls.
 * @param {unknown} history - the parsed `/history` body.
 * @param {{ limit?: number }} [options] - `limit` caps the returned rows.
 * @returns {AssetItem[]} the produced files.
 */
export function collectAssets(history, { limit = 200 } = {}) {
  if (history === null || typeof history !== 'object') return []
  /** @type {{ item: AssetItem, order: number }[]} */
  const rows = []
  let order = 0
  for (const [promptId, record] of Object.entries(history)) {
    if (record === null || typeof record !== 'object') continue
    const outputs = /** @type {Record<string, unknown>} */ (record).outputs
    if (outputs === null || typeof outputs !== 'object') continue
    const createdAt = recordCreatedAt(record)
    const seed = recordSeed(record)
    for (const [nodeId, node] of Object.entries(outputs)) {
      if (node === null || typeof node !== 'object') continue
      for (const [field, kind] of Object.entries(KIND_BY_FIELD)) {
        const files = /** @type {Record<string, unknown>} */ (node)[field]
        if (!Array.isArray(files)) continue
        for (const file of files) {
          if (file === null || typeof file !== 'object') continue
          const filename = typeof file.filename === 'string' ? file.filename : ''
          const type = typeof file.type === 'string' ? file.type : OUTPUT_TYPE
          if (filename === '' || type !== OUTPUT_TYPE) continue
          const subfolder = typeof file.subfolder === 'string' ? file.subfolder : ''
          rows.push({
            item: { promptId, nodeId, kind, filename, subfolder, type, createdAt, seed },
            order: order++,
          })
        }
      }
    }
  }
  rows.sort((a, b) => {
    const left = a.item.createdAt ?? -1
    const right = b.item.createdAt ?? -1
    if (left !== right) return right - left
    return a.order - b.order
  })
  return rows.slice(0, Math.max(0, Math.trunc(limit))).map(row => row.item)
}

/**
 * The history record's own start time, when it records one. ComfyUI stamps
 * `status.messages` as `[name, { timestamp }]` pairs; a record without them
 * sorts last rather than being dropped.
 * @param {unknown} record - one `/history` value.
 * @returns {number | null} ms epoch, or null.
 */
function recordCreatedAt(record) {
  if (record === null || typeof record !== 'object') return null
  const status = /** @type {Record<string, unknown>} */ (record).status
  if (status === null || typeof status !== 'object') return null
  const messages = /** @type {Record<string, unknown>} */ (status).messages
  if (!Array.isArray(messages)) return null
  let earliest = null
  for (const message of messages) {
    if (!Array.isArray(message) || message.length < 2) continue
    const payload = message[1]
    if (payload === null || typeof payload !== 'object') continue
    const timestamp = /** @type {Record<string, unknown>} */ (payload).timestamp
    if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) continue
    if (earliest === null || timestamp < earliest) earliest = timestamp
  }
  return earliest
}

/**
 * The sampler seed a run recorded, so a picture can be reproduced.
 *
 * The API prompt keeps one entry per node; the first finite `seed` (or
 * `noise_seed`, which the newer samplers use) wins. A prompt that carries none
 * is not an error — some graphs are deterministic by construction.
 * @param {unknown} record - one `/history` value.
 * @returns {number | null} the seed, or null.
 */
function recordSeed(record) {
  if (record === null || typeof record !== 'object') return null
  const prompt = /** @type {Record<string, unknown>} */ (record).prompt
  if (prompt === null || typeof prompt !== 'object' || Array.isArray(prompt)) return null
  for (const node of Object.values(prompt)) {
    if (node === null || typeof node !== 'object') continue
    const inputs = /** @type {Record<string, unknown>} */ (node).inputs
    if (inputs === null || typeof inputs !== 'object') continue
    for (const name of ['seed', 'noise_seed']) {
      const seed = /** @type {Record<string, unknown>} */ (inputs)[name]
      if (typeof seed === 'number' && Number.isFinite(seed)) return seed
    }
  }
  return null
}

/**
 * The URL the panel renders an asset from. It goes through the same `/comfyui`
 * proxy the editor uses, so no second media route and no CORS handling is
 * needed.
 * @param {AssetItem} item - the row to address.
 * @returns {string} a same-origin URL.
 */
export function assetUrl(item) {
  const query = new URLSearchParams({
    filename: item.filename,
    subfolder: item.subfolder,
    type: item.type,
  })
  return `/comfyui/view?${query.toString()}`
}

/**
 * Whether a name is one plain path segment: no separators, no `..`, no drive
 * letter, no empty value. ComfyUI only ever writes plain names, so anything
 * else is either a bug or a hostile client.
 * @param {string} value - the candidate.
 * @param {boolean} [allowSlashes] - a subfolder is a relative path, not a single name.
 * @returns {boolean} true when it is safe to join.
 */
function isPlainSegment(value, allowSlashes = false) {
  if (typeof value !== 'string' || value.length === 0) return false
  if (value.includes('\0')) return false
  if (value.split(sep === '/' ? '/' : '/').length === 0) return false
  const parts = value.split('/')
  for (const part of parts) {
    if (part === '' || part === '.' || part === '..') return false
    if (part.includes('\\')) return false
    if (/^[A-Za-z]:/.test(part)) return false
  }
  if (!allowSlashes && parts.length > 1) return false
  return true
}

/**
 * The absolute file behind an asset, or null when the row cannot name one
 * safely. `outputDir` must come from the plugin config, never from a request.
 * @param {AssetItem} item - the row.
 * @param {string | null} outputDir - the checkout's `output` directory.
 * @returns {string | null} the absolute path, or null.
 */
export function assetPath(item, outputDir) {
  if (typeof outputDir !== 'string' || outputDir.length === 0) return null
  if (!isAbsolute(outputDir)) return null
  if (!isPlainSegment(item.filename)) return null
  if (item.subfolder !== '' && !isPlainSegment(item.subfolder, true)) return null
  if (item.type !== OUTPUT_TYPE) return null
  const root = resolve(outputDir)
  const target = resolve(join(root, item.subfolder, item.filename))
  const prefix = root.endsWith(sep) ? root : root + sep
  const comparable = process.platform === 'win32' ? target.toLowerCase() : target
  const comparablePrefix = process.platform === 'win32' ? prefix.toLowerCase() : prefix
  if (!comparable.startsWith(comparablePrefix)) return null
  return target
}

/**
 * Delete the file behind an asset.
 *
 * The result says why nothing happened instead of throwing: the panel shows a
 * reason next to the row, and a missing file is a normal outcome (ComfyUI may
 * have cleaned it up already).
 * @param {AssetItem} item - the row to remove.
 * @param {string | null} outputDir - the checkout's `output` directory.
 * @returns {{ ok: true, path: string } | { ok: false, error: string }} the outcome.
 */
export function deleteAsset(item, outputDir) {
  const path = assetPath(item, outputDir)
  if (path === null) {
    return { ok: false, error: outputDir === null ? 'outputDir is not configured; deleting is disabled' : 'refusing a path outside outputDir' }
  }
  try {
    if (!existsSync(path) || !statSync(path).isFile()) return { ok: false, error: 'the file is already gone' }
    unlinkSync(path)
    return { ok: true, path }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
