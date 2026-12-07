// Saves the paths and methods of the API (from its OpenAPI document) in src/lib/api/contract.json.
// The contract test checks every call the app makes against it. Run it against a running API after the API changes:
//   node scripts/sync-contract.mjs            (default http://127.0.0.1:3000)
//   node scripts/sync-contract.mjs https://api.example.com
import { writeFileSync } from 'node:fs'

const base = (process.argv[2] ?? 'http://127.0.0.1:3000').replace(/\/$/, '')
const res = await fetch(`${base}/v1/openapi.json`)
if (!res.ok) throw new Error(`Could not read ${base}/v1/openapi.json (${res.status})`)
const doc = await res.json()
const out = {}
for (const [path, methods] of Object.entries(doc.paths).sort(([a], [b]) => a.localeCompare(b))) {
  out[path] = Object.keys(methods).map((m) => m.toUpperCase()).sort()
}
writeFileSync(new URL('../src/lib/api/contract.json', import.meta.url), `${JSON.stringify(out, null, 2)}\n`)
console.log(`Saved ${Object.keys(out).length} paths`)
