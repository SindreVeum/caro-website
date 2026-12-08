import boards from './boards.json'

/* Images are generated into public/img from assets/ by `npm run images`. */
const img = (path: string) => `img/${path}`
const frames = (name: string, count: number) => Array.from({ length: count }, (_, i) => img(`garments/${name}-${i + 1}.webp`))

export const IMAGES = {
  cvPlaque: img('cv-plaque.webp'),
  socialCarousel: img('social-carousel.webp'),
}

export const HERO = {
  src: img('hero.webp'),
  width: 1672,
  height: 941,
}

export type Page = { src: string; width: number; height: number }

export type Project = {
  heading: string
  pages: Page[]
  /** flip-book frames shown in the corner while the project is open */
  garment?: readonly string[]
  /** frames of the garment as it flies from the scene into the corner: first is how it hangs
      in the scene, last matches the corner; several frames make it turn toward you on the way */
  flight?: readonly string[]
  cornerScale?: number
}

const esmodFrames = frames('esmod', 4)
const cycloneFrames = frames('cyclone', 3)
// side view -> front, cut from one sheet by `npm run images`
const turn = (name: string, count = 3) => Array.from({ length: count }, (_, i) => img(`garments/${name}-turn-${i + 1}.webp`))

export const PROJECTS = {
  esmod: {
    heading: 'ESMOD FINAL PROJECT — GRADUATION COLLECTION',
    pages: boards.esmod,
    garment: esmodFrames,
    // the dress as it hangs in the room (hem on the floor) -> the product shot in the corner
    flight: turn('esmod', 2),
    cornerScale: 1.25,
  },
  livyBloom: {
    heading: 'LIVY — BLOOM GARDEN',
    pages: boards.livyBloom,
    garment: frames('bloom', 3),
    flight: turn('bloom'),
  },
  livyCyclone: {
    heading: 'LIVY — CYCLONE',
    pages: boards.livyCyclone,
    garment: cycloneFrames,
    flight: turn('cyclone'),
  },
  livyJoline: {
    heading: 'LIVY — JOLINE',
    pages: boards.livyJoline,
    garment: frames('joline', 3),
    // side -> 3/4 -> front
    flight: turn('joline'),
  },
  cvmindmap: {
    heading: 'CV & MINDMAP',
    pages: boards.cvmindmap,
  },
} satisfies Record<string, Project>

export type ProjectId = keyof typeof PROJECTS

export type HeroGarment = {
  project: ProjectId
  label: string
  /** position in % of the photo (height follows the image) */
  x: number
  y: number
  w: number
  /** hangs inside the wardrobe, so it's toned down to match the shade */
  inside?: boolean
}

export const HERO_GARMENTS: HeroGarment[] = [
  { project: 'esmod', label: 'ESMOD Final Project', x: 27.27, y: 24.13, w: 25.34 },
  { project: 'livyCyclone', label: 'LIVY — Cyclone', x: 43.1, y: 37.44, w: 10.9, inside: true },
  { project: 'livyJoline', label: 'LIVY — Joline', x: 45.2, y: 37.44, w: 12.2, inside: true },
  { project: 'livyBloom', label: 'LIVY — Bloom Garden', x: 48.05, y: 37.44, w: 9.96, inside: true },
]

/** the cut-out layered on the empty-room photo: the first frame of the project's flight, so lifting
    it off and putting it back is seamless */
export const sceneImage = (g: HeroGarment) => (PROJECTS[g.project] as Project).flight![0]

export const CAROUSEL_CORNER_FRAMES = Array.from({ length: 4 }, (_, i) => img(`carousel/${i + 1}.webp`))

function shuffle<T>(arr: readonly T[]): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const SOCIAL_PHOTOS = shuffle(Array.from({ length: 23 }, (_, i) => img(`social/${String(i + 1).padStart(2, '0')}.webp`)))
