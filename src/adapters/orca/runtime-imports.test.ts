import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// Orca installs a plugin from its catalog without running `npm install`, so the worker can only
// import Node built-ins, Orca's own modules and files shipped in the plugin. A bare npm import
// works in a checkout with node_modules and crashes every catalog install with ERR_MODULE_NOT_FOUND.

const root = fileURLToPath(new URL('../../..', import.meta.url))
const shippedDirs = ['src', 'panel']
const importPattern = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g

function isAllowed(specifier: string): boolean {
  return (
    specifier.startsWith('./') ||
    specifier.startsWith('../') ||
    specifier.startsWith('node:') ||
    specifier === 'orca' ||
    specifier.startsWith('orca/')
  )
}

async function shippedSourceFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...(await shippedSourceFiles(path)))
    else if (/\.(?:ts|tsx|js|mjs)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) files.push(path)
  }
  return files
}

test('shipped plugin code imports no npm package, so a catalog install without node_modules starts', async () => {
  const offenders: string[] = []
  for (const dir of shippedDirs) {
    for (const file of await shippedSourceFiles(join(root, dir))) {
      const source = await readFile(file, 'utf8')
      for (const match of source.matchAll(importPattern)) {
        if (!isAllowed(match[1])) offenders.push(`${relative(root, file)}: ${match[1]}`)
      }
    }
  }
  assert.deepEqual(offenders, [])
})
