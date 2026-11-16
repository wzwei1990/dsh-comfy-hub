/**
 * The weight check's pure rule: a picker whose value is not one of the
 * `/object_info` choices names a file the server does not have.
 *
 * The rule is deliberately schema-driven rather than class-driven, so these
 * tests pin both directions — a known loader is caught, and an input that is
 * not a file list is never reported as a missing file.
 */
import assert from 'node:assert/strict'
import { missingWeights, WEIGHT_DIRS } from '../weights.js'

const info = {
  UNETLoader: {
    input: { required: { unet_name: [['on_disk.safetensors'], { tooltip: 'unet' }] } },
  },
  VAELoader: {
    input: { required: { vae_name: [['vae.safetensors'], {}] } },
  },
  KSampler: {
    input: { required: { seed: ['INT', {}], steps: ['INT', {}], sampler_name: [['euler'], {}] } },
  },
  // A custom-node loader the plugin has never heard of, with the picker in
  // `optional` rather than `required`.
  CustomLoader: {
    input: { optional: { lora_name: [['existing_lora.safetensors'], {}] } },
  },
  // A picker whose input name is not in the folder table.
  OddLoader: {
    input: { required: { odd_file: [['odd.bin'], {}] } },
  },
}

const projection = {
  nodes: [
    { id: 4, type: 'UNETLoader', widgets: { unet_name: 'missing.safetensors' }, inputs: {} },
    { id: 5, type: 'VAELoader', widgets: { vae_name: 'vae.safetensors' }, inputs: {} },
    { id: 7, type: 'KSampler', widgets: { seed: 42, steps: 8, sampler_name: 'euler' }, inputs: {} },
    { id: 8, type: 'CustomLoader', widgets: { lora_name: 'existing_lora.safetensors' }, inputs: {} },
    { id: 9, type: 'OddLoader', widgets: { odd_file: 'missing.bin' }, inputs: {} },
    { id: 10, type: 'NotInObjectInfo', widgets: { ckpt_name: 'nowhere.safetensors' }, inputs: {} },
  ],
}

const report = missingWeights(projection, info)

// Two pickers name files that are not on disk; every other picker is either
// satisfied (VAELoader, CustomLoader) or not a file list at all (KSampler's
// INT widgets).
assert.equal(report.ready, false)
assert.equal(report.missing.length, 2, 'only the unsatisfied pickers are reported')
assert.deepEqual(report.missing.map(entry => entry.value).sort(), ['missing.bin', 'missing.safetensors'])

const unet = report.missing.find(entry => entry.input === 'unet_name')
assert.deepEqual(unet, {
  nodeId: 4,
  classType: 'UNETLoader',
  input: 'unet_name',
  value: 'missing.safetensors',
  where: WEIGHT_DIRS.unet_name,
})
assert.equal(unet.where, 'models/diffusion_models')

// A picker the folder table does not know is still reported; it just cannot
// say where the file belongs.
const odd = report.missing.find(entry => entry.input === 'odd_file')
assert.equal(odd.where, null)

// The optional half of the schema is checked too: CustomLoader's picker
// resolves, so it is not reported — but it was counted as checked, which is
// what keeps "ready" from meaning "nothing looked". Five pickers were lists:
// unet_name, vae_name, sampler_name, lora_name and odd_file. The two INT
// widgets of KSampler are not filenames and are not counted.
assert.equal(report.checked, 5)

// An unknown node class is not evidence of a missing file, and a projection
// with no nodes is nothing to judge rather than a failure.
assert.equal(
  missingWeights({ nodes: [{ id: 1, type: 'NotInObjectInfo', widgets: { ckpt_name: 'x' } }] }, info).ready,
  true,
)
assert.deepEqual(missingWeights({ nodes: [] }, info), { ready: true, checked: 0, missing: [] })
assert.deepEqual(missingWeights(null, info), { ready: true, checked: 0, missing: [] })
assert.deepEqual(missingWeights(projection, null), { ready: true, checked: 0, missing: [] })

// A non-string widget value (a linked input, or a number) is not a filename.
const numeric = { nodes: [{ id: 1, type: 'UNETLoader', widgets: { unet_name: 5 } }] }
assert.equal(missingWeights(numeric, info).missing.length, 0)
assert.equal(missingWeights(numeric, info).checked, 0)

// An empty string is an unset picker, not a missing file: a bare template
// writes "" into every loader.
const empty = { nodes: [{ id: 1, type: 'UNETLoader', widgets: { unet_name: '' } }] }
assert.equal(missingWeights(empty, info).missing.length, 0)
assert.equal(missingWeights(empty, info).checked, 0)

// Case matters on purpose: ComfyUI's choice lists are exact filenames.
assert.equal(
  missingWeights({ nodes: [{ id: 1, type: 'UNETLoader', widgets: { unet_name: 'ON_DISK.safetensors' } }] }, info)
    .missing.length,
  1,
)

console.log('weights test passed')
