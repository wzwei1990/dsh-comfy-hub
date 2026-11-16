# Asset library

What ComfyUI has already produced, in one list, with one destructive action that
never leaves the checkout's output directory.

Status: **done end to end** — data layer, host route, and the panel surface (a
bar button, a thumbnail grid, and a full-bleed preview with previous / next,
download and delete). `test/assets.mjs` covers the rules; `test/host-smoke.mjs`
covers the route; `test/client-ops.mjs` covers the grid, the preview and the
disabled delete.

## Where the list comes from

`GET /api/comfyui/assets` asks the upstream for `/history` and flattens it. There
is no second index and no database table: ComfyUI already records every prompt
and the files it wrote, and a mirror would drift the moment one of them
disappeared.

One row per produced file:

| Field | Meaning |
| --- | --- |
| `promptId` / `nodeId` | which prompt and which node wrote it |
| `kind` | `image` \| `video` \| `audio`, from the output field (`images` / `gifs` / `videos` / `audio`) |
| `filename` / `subfolder` | ComfyUI's own names, `''` at the output root |
| `type` | always `output`; `temp` previews are not listed |
| `createdAt` | the history record's first `status.messages` timestamp, ms epoch, or `null` |
| `url` | `/comfyui/view?filename=…&subfolder=…&type=output`, i.e. the same proxy the editor uses |

Rows are newest first, then in the order ComfyUI listed them, so polling does not
reshuffle the list. `limit` (default 200) caps one response.

The panel renders `url` directly: no second media route, no CORS, and no
knowledge of where the checkout lives.

## Deleting

ComfyUI has no delete route. The Host removes the file itself, which is why this
feature needs `outputDir` in the plugin config:

```yaml
- insert:
    - id: dsh-comfy-hub
      name: 'dsh-comfy-hub'
      config:
        upstream: http://127.0.0.1:8188
        prefix: /comfyui
        outputDir: D:/ComfyUI/output          # absolute; leave out for read-only
```

`POST /api/comfyui/assets` with `{ "action": "delete", "item": … }` or
`{ "action": "delete", "items": [ … ] }` (up to 50). Each row is re-validated
here, never taken on the client's word:

1. `outputDir` must be configured and absolute. Unset ⇒ every delete answers
   `outputDir is not configured; deleting is disabled`.
2. `filename` must be one plain segment: no separator, no `..`, no drive letter,
   no empty or NUL value. A subfolder may carry `/`-separated segments, each
   subject to the same rule.
3. Only `type: "output"` may be deleted.
4. The joined path must stay under `outputDir`. Comparison is case-insensitive on
   Windows.
5. A file that is already gone answers `the file is already gone` instead of
   failing: ComfyUI may have cleaned it up, and that is not an error.

The response lists every row's outcome, and `ok` is true only when all succeeded:

```json
{ "ok": true, "results": [ { "filename": "mock.png", "subfolder": "", "ok": true, "error": null } ] }
```

Why a path and not a `userdata` API: ComfyUI's own host has no `delete` for
outputs either, and every WSL/Docker setup the panel already supports names its
output directory in some host-visible way (`//wsl.localhost/…`, a bind mount).
Setting one string is cheaper to explain than a second protocol.

## Read-only by default

No `outputDir` means the panel can list, preview, and download — and a delete
attempt answers with the reason. That is the safe default for a checkout the
Host cannot see (a remote ComfyUI, a container without a host-visible mount).

## Not implemented yet

- Batch export of a workflow ZIP (needs the album view first).
- Tags and favorites: they would need a table in the `dsh_comfyui` domain, and
  nothing needs them yet.
