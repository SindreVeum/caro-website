// Builds web-ready images in public/img from the originals in assets/.
// Run with `npm run images` whenever an original changes.
import sharp from 'sharp'
import { existsSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

const OUT = 'public/img'
// Drive files are named asset-<hash>.<ext>; other files in assets/ are referenced by their full name
const src = (f) => `assets/${/^[0-9a-f]{10}\./.test(f) ? `asset-${f}` : f}`
const webp = { quality: 82, alphaQuality: 90, effort: 5 }

// board strips: pages separated by fully transparent gaps
const BOARDS = {
  esmod: 'fc16e87112.png',
  livyCyclone: 'livy-cyclone-board.png',
  livyBloom: 'af37a9df7b.png',
  livyJoline: 'livy-joline-board.png',
  cvmindmap: 'cv-mindmap.png',
}

// output path -> [source, resize]
const SINGLES = {
  // the hero scene: empty room, garments are layered on top as cut-outs
  'hero.webp': ['bakground-caro.png'],
  'cv-plaque.webp': ['f1379c86f9.png'],
  'social-carousel.webp': ['0421561489.webp'],
  'carousel/1.webp': ['658e73e05f.png'],
  'carousel/2.webp': ['1587c35645.png'],
  'carousel/3.webp': ['7874ba2f19.png'],
  'carousel/4.webp': ['1696793614.png'],
  'garments/esmod-1.webp': ['a00ba0f944.png', { height: 800 }],
  'garments/esmod-2.webp': ['c532b76808.png', { height: 800 }],
  'garments/esmod-3.webp': ['90a488924b.png', { height: 800 }],
  'garments/esmod-4.webp': ['1b5f341df0.png', { height: 800 }],
  'garments/cyclone-1.webp': ['8065a75bd6.png', { height: 800 }],
  'garments/cyclone-2.webp': ['2b0a5bd266.png', { height: 800 }],
  'garments/cyclone-3.webp': ['935e3defdf.png', { height: 800 }],
  'garments/bloom-1.webp': ['e3d578b3ca.png', { height: 800 }],
  'garments/bloom-2.webp': ['601d1dcdc3.png', { height: 800 }],
  'garments/bloom-3.webp': ['bc06a269db.png', { height: 800 }],
  'garments/bloom-still.webp': ['ac84d67364.png', { height: 800 }],
  'garments/joline-1.webp': ['joline-front.png', { height: 800 }],
}

// turn sheets: one image with the views side by side, split into frames that turn side -> front.
// Frames are ordered by width (the side view is the narrowest, the front the widest) unless `order`
// lists the sheet's views (left to right, from 0) side -> front. `side` is an optional separate
// image of the side view, put first once it exists. Frames share one canvas, pinned at the hanger
// hook, framed like `match` (the front cut-out used elsewhere) so the turn ends exactly on it.
// `sideLength` shortens only the hanging view vertically, keeping its width, hook and shared canvas.
// `cuts` writes single views of the sheet to their own files, on the same canvas.
const TURNS = {
  bloom: { sheet: 'black garmet 1.png', match: 'ac84d67364.png', sideLength: 0.8 },
  // the dress as it hangs in the room (hem on the floor) -> the product shot in the corner
  esmod: { sheet: 'a00ba0f944.png', match: 'a00ba0f944.png', side: 'esmod-scene.png' },
  cyclone: { sheet: 'black garmet 2.png', match: '8065a75bd6.png', sideLength: 0.8 },
  // the sheet has no edge-on view, so that one is a separate image
  joline: {
    sheet: 'joline-turn.png',
    match: 'joline-front.png',
    order: [0, 1],
    side: 'joline-side.png',
    sideLength: 0.8,
    cuts: { 'garments/joline-2.webp': 0, 'garments/joline-3.webp': 2 },
  },
}

const SOCIAL = [
  '7c2251534f.jpg', '9efcd42b30.jpg', 'bd6591c000.jpg', '8f10ebdfdd.jpg', 'b5d081e9b3.jpg', 'f13f4c2d33.jpg',
  '1aaf11add2.jpg', '8f1e73a148.jpg', '22f554e449.jpg', '66d993fd25.jpg', 'b839d20ad8.jpg', '8d1e3adfc0.jpg',
  '938517c59f.jpg', 'd05608db88.jpg', 'e52092390b.jpg', '4d6cb5f8d3.jpg', '062626cb31.jpg', 'c9eae92245.jpg',
  '954393eb3c.jpg', '883cc189a6.jpg', '37fc46384f.jpg', '5f81a787e9.jpg', '8d1f8f0a1e.jpg',
]
SOCIAL.forEach((f, i) => { SINGLES[`social/${String(i + 1).padStart(2, '0')}.webp`] = [f, { width: 480 }] })

async function save(pipeline, out) {
  await mkdir(dirname(`${OUT}/${out}`), { recursive: true })
  return pipeline.webp(webp).toFile(`${OUT}/${out}`)
}

/** Cuts a board strip into its pages, sharing one vertical crop so pages keep their relative size. */
async function splitBoard(name, file) {
  const { data, info } = await sharp(src(file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height, channels } = info
  const opaque = (x, y) => data[(y * width + x) * channels + 3] > 8
  const filled = new Uint8Array(width)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) if (opaque(x, y)) filled[x] = 1
  }

  const runs = []
  for (let x = 0; x < width; x++) {
    if (!filled[x]) continue
    const last = runs.at(-1)
    if (last && x - last.end <= 12) last.end = x // bridge hairline gaps inside a page
    else runs.push({ start: x, end: x })
  }
  const kept = runs.filter((r) => r.end - r.start >= 100)

  // vertical crop: the tallest unbroken band of rows across the pages, so stray marks
  // above or below the boards (separated by empty rows) don't stretch it
  const bands = []
  for (let y = 0; y < height; y++) {
    let any = false
    for (const { start, end } of kept) for (let x = start; x <= end && !any; x++) any = opaque(x, y)
    if (!any) continue
    const last = bands.at(-1)
    if (last && y - last.end <= 12) last.end = y
    else bands.push({ start: y, end: y })
  }
  const band = bands.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a))
  const top = band.start, bottom = band.end

  const pages = []
  for (const { start, end } of kept) {
    const out = `boards/${name}-${pages.length + 1}.webp`
    const region = { left: start, top, width: end - start + 1, height: bottom - top + 1 }
    await save(sharp(src(file)).extract(region), out)
    pages.push({ src: `img/${out}`, width: region.width, height: region.height })
  }
  return pages
}

const ALPHA = 8 // ignore near-invisible stray pixels

async function alphaOf(file) {
  const { data, info } = await sharp(src(file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const at = (x, y) => data[(y * info.width + x) * info.channels + 3]
  return { at, width: info.width, height: info.height }
}

function bbox({ at, height }, x0, x1) {
  let top = height, bottom = -1, left = x1, right = x0
  for (let y = 0; y < height; y++) {
    for (let x = x0; x <= x1; x++) {
      if (at(x, y) <= ALPHA) continue
      if (y < top) top = y
      if (y > bottom) bottom = y
      if (x < left) left = x
      if (x > right) right = x
    }
  }
  return { left, top, right, bottom }
}

/** The separate views in a sheet, left to right, each with its file, alpha and hanger hook tip. */
async function viewsOf(file) {
  const a = await alphaOf(file)
  const runs = []
  for (let x = 0; x < a.width; x++) {
    let filled = false
    for (let y = 0; y < a.height && !filled; y++) filled = a.at(x, y) > ALPHA
    const last = runs.at(-1)
    if (filled && last && x - last.end <= 12) last.end = x
    else if (filled) runs.push({ start: x, end: x })
  }
  const views = runs.filter((v) => v.end - v.start >= 30)
  for (const v of views) {
    v.file = file
    v.a = a
    v.box = bbox(a, v.start, v.end)
    // hook tip: centre of the topmost solid row
    for (let y = 0; y < a.height && v.hook === undefined; y++) {
      const xs = []
      for (let x = v.start; x <= v.end; x++) if (a.at(x, y) > 60) xs.push(x)
      if (xs.length) v.hook = { x: xs.reduce((s, x) => s + x, 0) / xs.length, y }
    }
  }
  return views
}

const crop = (v) => sharp(src(v.file)).extract({
  left: v.box.left, top: v.box.top, width: v.box.right - v.box.left + 1, height: v.box.bottom - v.box.top + 1,
})

async function splitTurn(name, { sheet, match, order, side, sideLength = 1, cuts = {} }) {
  const sheetViews = await viewsOf(sheet)
  const kept = order
    ? order.map((i) => sheetViews[i])
    : sheetViews.slice().sort((p, q) => (p.end - p.start) - (q.end - q.start))
  // a side view drawn separately goes first, once the file exists
  if (side && existsSync(src(side))) kept.unshift((await viewsOf(side))[0])

  // scale and place so the front view lands exactly on the matching cut-out
  const m = await alphaOf(match)
  const mb = bbox(m, 0, m.width - 1)
  const front = kept.at(-1)
  const fb = front.box
  // draw at the output height (800) even when `match` is smaller, so sharper views keep their detail
  const up = Math.max(1, 800 / m.height)
  const width = Math.round(m.width * up), height = Math.round(m.height * up)
  const scale = up * (mb.bottom - mb.top) / (fb.bottom - fb.top)
  const hook = { x: up * mb.left + (front.hook.x - fb.left) * scale, y: up * mb.top + (front.hook.y - fb.top) * scale }

  /** a view drawn onto the shared canvas, pinned at the hook */
  const place = async (v, length = 1) => {
    const b = v.box
    // views from another file are drawn at their own scale: give them the front view's height
    const s = v.file === front.file ? scale : scale * (fb.bottom - fb.top) / (b.bottom - b.top)
    const w = b.right - b.left + 1
    const resize = { width: Math.round(w * s) }
    if (length !== 1) Object.assign(resize, { height: Math.round((b.bottom - b.top + 1) * s * length), fit: 'fill' })
    const piece = await crop(v).resize(resize).png().toBuffer()
    const left = Math.round(hook.x - (v.hook.x - b.left) * s)
    const top = Math.round(hook.y - (v.hook.y - b.top) * s * length)
    const canvas = await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: piece, left, top }]).png().toBuffer()
    return sharp(canvas).resize({ height: 800 })
  }

  const frames = kept // side -> front
  await Promise.all(frames.map(async (v, i) => save(await place(v, i === 0 ? sideLength : 1), `garments/${name}-turn-${i + 1}.webp`)))
  // single views of the sheet on the same canvas, e.g. corner flip-book frames that keep the front's size
  await Promise.all(Object.entries(cuts).map(async ([out, i]) => save(await place(sheetViews[i]), out)))
  return frames.length
}

await rm(OUT, { recursive: true, force: true })

for (const [name, turn] of Object.entries(TURNS)) {
  console.log(`${name}: ${await splitTurn(name, turn)} turn frames`)
}

const manifest = {}
for (const [name, file] of Object.entries(BOARDS)) {
  manifest[name] = await splitBoard(name, file)
  console.log(`${name}: ${manifest[name].length} pages`)
}
await writeFile('src/boards.json', JSON.stringify(manifest, null, 2) + '\n')

await Promise.all(Object.entries(SINGLES).map(([out, [file, resize]]) =>
  save(sharp(src(file)).resize({ ...resize, withoutEnlargement: true }), out)))
console.log(`${Object.keys(SINGLES).length} images`)
