const { createCanvas, loadImage } = require("@napi-rs/canvas")
const GIFEncoder = require("gifencoder")
const fs = require("fs")

// list of SimpleIcons slugs (https://simpleicons.org/)
const ICON_SLUGS = [
	"figma",
	"python",
	"c",
	"make",
	"lua",
	"git",
	"GNUbash",

	"react",
	"html5",
	"css",
	"javascript",
	"typescript",
	"vite",

	"nodedotjs",
	"postgresql",
	"mysql",

	"docker",
	"githubActions",

	"linux",
]

const CANVAS_WIDTH = 400
const CANVAS_HEIGHT = 460
const SPHERE_RADIUS = 175
const BASE_ICON_SIZE = 65 // this affects the size of the rendered
const CDN_ICON_SIZE = 800 // this affects the quality of the rendered icons
const TOTAL_FRAMES = 90
const OUTPUT_FILE = "../../assets/icon-orb-animation.gif"

/**
 * Distribute icons on a 3D sphere using the Fibonacci sphere algorithm
 */
function createSpherePoints(images) {
	const n = images.length
	const phi = Math.PI * (3 - Math.sqrt(5))

	return images.map((img, i) => {
		const y = 1 - (i / (n - 1)) * 2
		const radius = Math.sqrt(1 - y * y)
		const theta = phi * i

		return {
			x: Math.cos(theta) * radius,
			y: y,
			z: Math.sin(theta) * radius,
			img,
		}
	})
}

/**
 * Fetch icons from Simple Icons CDN
 */
async function loadIcons(slugs) {
	console.log("Fetching icons...")
	const loadPromises = slugs.map(async (slug) => {
		try {
			return await loadImage(`https://cdn.simpleicons.org/${slug}?viewbox=auto&size=${CDN_ICON_SIZE}`)
		} catch (error) {
			console.warn(`Failed to fetch icon: ${slug}`)
			return null
		}
	})

	const results = await Promise.all(loadPromises)
	return results.filter((img) => img !== null)
}

async function renderOrbGif() {
	const images = await loadIcons(ICON_SLUGS)
	const points = createSpherePoints(images)

	const canvas = createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT)
	const ctx = canvas.getContext("2d")

	// setup GIF encoder and write stream
	const encoder = new GIFEncoder(CANVAS_WIDTH, CANVAS_HEIGHT)
	const writeStream = fs.createWriteStream(OUTPUT_FILE)

	// promise that resolves when the file is fully written to disk
	const fileFinished = new Promise((resolve, reject) => {
		writeStream.on("finish", resolve)
		writeStream.on("error", reject)
	})

	encoder.createReadStream().pipe(writeStream)
	encoder.start()
	encoder.setRepeat(0)
	encoder.setDelay(33)
	encoder.setTransparent(0x000000)

	console.log("Rendering frames...")

	for (let frame = 0; frame < TOTAL_FRAMES; frame++) {
		ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

		const angleY = (frame / TOTAL_FRAMES) * Math.PI * 2
		const tiltX = 0.2

		const transformed = points.map((p) => {
			const x1 = p.x * Math.cos(angleY) + p.z * Math.sin(angleY)
			const z1 = -p.x * Math.sin(angleY) + p.z * Math.cos(angleY)

			const y2 = p.y * Math.cos(tiltX) - z1 * Math.sin(tiltX)
			const z2 = p.y * Math.sin(tiltX) + z1 * Math.cos(tiltX)

			return { x: x1, y: y2, z: z2, img: p.img }
		})

		transformed.sort((a, b) => a.z - b.z)

		transformed.forEach((p) => {
			const depthFactor = (p.z + 1) / 2
			const scale = 0.4 + depthFactor * 0.7
			const alpha = 0.25 + depthFactor * 0.75

			const screenX = CANVAS_WIDTH / 2 + p.x * SPHERE_RADIUS
			const screenY = CANVAS_HEIGHT / 2 + p.y * SPHERE_RADIUS
			const drawSize = BASE_ICON_SIZE * scale

			ctx.save()
			ctx.globalAlpha = alpha
			ctx.drawImage(p.img, screenX - drawSize / 2, screenY - drawSize / 2, drawSize, drawSize)
			ctx.restore()
		})

		encoder.addFrame(ctx)
	}

	encoder.finish()

	await fileFinished
	console.log(`Saved GIF to ${OUTPUT_FILE}`)
	process.exit(0)
}

renderOrbGif()
