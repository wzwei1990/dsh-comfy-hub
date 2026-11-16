/**
 * Which of a workflow's weight pickers point at files the server does not
 * have.
 *
 * ComfyUI reports a picker as a choice list in `/object_info`, and the list is
 * exactly the files on disk. A synced workflow therefore carries enough to tell
 * "this loader names a checkpoint that is not installed" without a table of
 * loader classes: every required or optional input whose schema is a list is a
 * file picker, and a string value outside that list is missing. Custom-node
 * loaders are covered by the same rule, and a new loader kind needs no code.
 */

/** Where a missing weight belongs, by the input name ComfyUI uses. */
export const WEIGHT_DIRS = Object.freeze({
  ckpt_name: 'models/checkpoints',
  unet_name: 'models/diffusion_models',
  vae_name: 'models/vae',
  clip_name: 'models/text_encoders',
  clip_name1: 'models/text_encoders',
  clip_name2: 'models/text_encoders',
  clip_vision: 'models/clip_vision',
  lora_name: 'models/loras',
  control_net_name: 'models/controlnet',
  model_name: 'models/upscale_models',
  refiner_name: 'models/checkpoints',
  style_model_name: 'models/style_models',
  upscale_model: 'models/upscale_models',
})

/**
 * @typedef {object} MissingWeight
 * @property {unknown} nodeId - the node the picker sits on.
 * @property {string} classType - its ComfyUI class, for the hint.
 * @property {string} input - the input name, e.g. `unet_name`.
 * @property {string} value - the file the workflow names.
 * @property {string | null} where - the folder it belongs in, when known.
 */

/**
 * @typedef {object} WeightReport
 * @property {boolean} ready - true when every picker names an installed file.
 * @property {number} checked - how many picker values were compared.
 * @property {MissingWeight[]} missing - the mismatches, in node order.
 */

/**
 * Compare a semantic projection's weight pickers with `/object_info`.
 *
 * A projection that has no nodes, an `info` that has no schema, or a widget
 * whose value is not a string all yield "nothing to check" rather than a
 * failure: an unknown node class is not evidence of a missing file.
 *
 * @param {any} projection - the panel's semantic projection (`{nodes, ...}`).
 * @param {any} info - `/object_info` as ComfyUI returns it.
 * @returns {WeightReport} what is missing, if anything.
 */
export function missingWeights(projection, info) {
  const missing = []
  let checked = 0
  const nodes = Array.isArray(projection?.nodes) ? projection.nodes : []
  for (const node of nodes) {
    const entry = isObject(info) ? info[node?.type] : undefined
    const required = isObject(entry?.input?.required) ? entry.input.required : {}
    const optional = isObject(entry?.input?.optional) ? entry.input.optional : {}
    const widgets = isObject(node?.widgets) ? node.widgets : {}
    for (const [input, spec] of [...Object.entries(required), ...Object.entries(optional)]) {
      const value = widgets[input]
      // An empty string is an unset picker, not a missing file: a fresh workflow
      // template writes "" into every loader and it must not read as broken.
      if (typeof value !== 'string' || value.length === 0) continue
      const choices = Array.isArray(spec) && Array.isArray(spec[0]) ? spec[0] : null
      if (choices === null) continue
      checked += 1
      if (choices.includes(value)) continue
      missing.push({
        nodeId: node.id,
        classType: String(node.type),
        input,
        value,
        where: WEIGHT_DIRS[input] ?? null,
      })
    }
  }
  return { ready: missing.length === 0, checked, missing }
}

/**
 * @param {unknown} value - anything.
 * @returns {value is Record<string, any>} whether it is a plain object.
 */
function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
