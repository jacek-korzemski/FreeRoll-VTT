/**
 * Składa wbudowany widget mode_2 "Kości 3D": wkleja three.min.js inline do dice3d.src.html
 * (ramka widgetu ma CSP bez zewnętrznych skryptów, więc biblioteka musi siedzieć w pliku).
 *
 * Usage:
 *   node scripts/build-dice3d.mjs
 *
 * Czyta tables/mode_2/widgets-src/dice3d/{dice3d.src.html,three.min.js}
 * i zapisuje tables/mode_2/widgets/dice3d.html (plik wynikowy jest w repo).
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC_DIR = path.join(ROOT, 'tables', 'mode_2', 'widgets-src', 'dice3d')
const OUT = path.join(ROOT, 'tables', 'mode_2', 'widgets', 'dice3d.html')
const MARKER = '<!--@three-->'

const src = fs.readFileSync(path.join(SRC_DIR, 'dice3d.src.html'), 'utf8')
const three = fs.readFileSync(path.join(SRC_DIR, 'three.min.js'), 'utf8')

if (!src.includes(MARKER)) throw new Error(`Brak znacznika ${MARKER} w dice3d.src.html`)
if (/<\/script/i.test(three)) throw new Error('three.min.js zawiera </script')

fs.writeFileSync(OUT, src.replace(MARKER, () => `<script>\n${three}\n</script>`))
console.log(`Zapisano ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`)
