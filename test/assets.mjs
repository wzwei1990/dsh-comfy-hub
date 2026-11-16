/**
 * The asset library's pure rules: what `/history` flattens to, which names may
 * become a path, and the fact that a delete never leaves `outputDir`.
 *
 * Deleting is the only destructive thing this plugin does, so the refusals are
 * tested as carefully as the acceptances.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assetPath, assetUrl, collectAssets, deleteAsset } from '../assets.js'

/** A history payload shaped like ComfyUI's, in the order it lists prompts. */
const HISTORY = {
  p1: {
    prompt: [],
    outputs: {
      9: { images: [{ filename: 'first.png', subfolder: '', type: 'output' }] },
      12: {
        images: [
          { filename: 'a.png', subfolder: '2026-11', type: 'output' },
          { filename: 'preview.png', subfolder: '', type: 'temp' },
        ],
      },
    },
    status: { status_str: 'success', completed: true, messages: [['execution_start', { timestamp: 1000 }]] },
  },
  p2: {
    outputs: {
      9: {
        images: [{ filename: 'second.png', subfolder: '', type: 'output' }],
        gifs: [{ filename: 'clip.mp4', subfolder: '', type: 'output' }],
      },
    },
    status: { status_str: 'success', completed: true, messages: [['execution_start', { timestamp: 2000 }]] },
  },
  p3: {
    prompt: { 7: { class_type: 'KSampler', inputs: { seed: 12345 } } },
    outputs: { 9: { images: [{ filename: 'third.png', subfolder: '', type: 'output' }] } },
  },
}

// ── collectAssets ────────────────────────────────────────────────────────

const items = collectAssets(HISTORY)
assert.equal(items.length, 5, 'temp outputs are not assets')
assert.deepEqual(items.map(item => item.filename), ['second.png', 'clip.mp4', 'first.png', 'a.png', 'third.png'], 'newest prompt first, its rows in listed order')
assert.equal(items[0].kind, 'image')
assert.equal(items[1].kind, 'video')
assert.equal(items[2].createdAt, 1000)
assert.equal(items[3].subfolder, '2026-11')

// The sampler seed travels with the row, because it is the one number that
// reproduces the picture; a record without a prompt says null, not 0.
assert.equal(items[4].seed, 12345, 'the API prompt seed is carried')
assert.equal(items[0].seed, null, 'a prompt with no sampler says null')
assert.equal(items[2].seed, null, 'an empty prompt array says null')
assert.equal(
  collectAssets({ p4: { prompt: { 1: { inputs: { noise_seed: 99 } } }, outputs: { 9: { images: [{ filename: 'n.png' }] } } } })[0].seed,
  99,
  'noise_seed counts too',
)

assert.deepEqual(collectAssets(null), [])
assert.deepEqual(collectAssets({ p1: { outputs: null } }), [])
assert.deepEqual(collectAssets({ p1: { outputs: { 9: { images: 'no' } } } }), [])
assert.equal(collectAssets(HISTORY, { limit: 2 }).length, 2, 'limit caps the list')

// ── assetUrl ─────────────────────────────────────────────────────────────

const url = assetUrl(items[3])
assert.equal(url, '/comfyui/view?filename=a.png&subfolder=2026-11&type=output')
assert.ok(url.startsWith('/comfyui/view'), 'assets go through the same proxy as the editor')

// ── assetPath: what may become a path ────────────────────────────────────

const root = mkdtempSync(join(tmpdir(), 'dsh-comfyui-assets-'))
const outputDir = join(root, 'output')
mkdirSync(join(outputDir, '2026-11'), { recursive: true })
writeFileSync(join(outputDir, 'first.png'), 'x')
writeFileSync(join(outputDir, '2026-11', 'a.png'), 'x')

assert.equal(assetPath(items[2], outputDir), join(outputDir, 'first.png'))
assert.equal(assetPath(items[3], outputDir), join(outputDir, '2026-11', 'a.png'))
assert.equal(assetPath(items[2], null), null, 'no outputDir, no path')
assert.equal(assetPath(items[2], 'relative/output'), null, 'outputDir must be absolute')
assert.equal(assetPath({ ...items[2], type: 'temp' }, outputDir), null, 'only output files')
assert.equal(assetPath({ ...items[2], filename: '../escape.png' }, outputDir), null, 'no parent traversal')
assert.equal(assetPath({ ...items[2], filename: 'sub/escape.png' }, outputDir), null, 'no separators in a filename')
assert.equal(assetPath({ ...items[2], filename: 'C:/escape.png' }, outputDir), null, 'no drive letters')
assert.equal(assetPath({ ...items[2], subfolder: '../..' }, outputDir), null, 'no parent traversal in a subfolder')
assert.equal(assetPath({ ...items[2], filename: '' }, outputDir), null, 'no empty name')

// ── deleteAsset ──────────────────────────────────────────────────────────

const removed = deleteAsset(items[2], outputDir)
assert.equal(removed.ok, true)
assert.equal(existsSync(join(outputDir, 'first.png')), false, 'the file is gone')

const again = deleteAsset(items[2], outputDir)
assert.equal(again.ok, false)
assert.match(again.error, /already gone/)

const refused = deleteAsset({ ...items[2], filename: '../escape.png' }, outputDir)
assert.equal(refused.ok, false)
assert.match(refused.error, /outside outputDir/)

const unconfigured = deleteAsset(items[3], null)
assert.equal(unconfigured.ok, false)
assert.match(unconfigured.error, /not configured/)

rmSync(root, { recursive: true, force: true })

console.log('assets test passed')
