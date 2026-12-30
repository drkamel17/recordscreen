import sharp from 'sharp'
import fs from 'node:fs/promises'
import path from 'node:path'

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 48 48">
  <defs>
    <linearGradient id="kamel-grad" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
      <stop stop-color="#8db6ff" />
      <stop offset="0.55" stop-color="#4d86f7" />
      <stop offset="1" stop-color="#3ec9b5" />
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="44" height="44" rx="13.5" fill="url(#kamel-grad)" />
  <rect
    x="2.75"
    y="2.75"
    width="42.5"
    height="42.5"
    rx="12.9"
    fill="none"
    stroke="#ffffff"
    stroke-opacity="0.28"
    stroke-width="1.5"
  />
  <circle
    cx="24"
    cy="24"
    r="10.6"
    fill="none"
    stroke="#ffffff"
    stroke-width="3.4"
    stroke-linecap="round"
    stroke-dasharray="53 14"
    transform="rotate(-48 24 24)"
  />
  <circle cx="24" cy="24" r="3.6" fill="#ffffff" />
  <circle cx="35.5" cy="13" r="1.5" fill="#ffffff" fill-opacity="0.85" />
</svg>`

async function run() {
  const buildDir = path.resolve('build')
  await fs.mkdir(buildDir, { recursive: true })

  // 512x512 icon for builder
  await sharp(Buffer.from(svg))
    .resize(512, 512)
    .png()
    .toFile(path.join(buildDir, 'icon.png'))

  // 256x256 icon
  await sharp(Buffer.from(svg))
    .resize(256, 256)
    .png()
    .toFile(path.join(buildDir, '256x256.png'))

  console.log('Icons generated successfully in build/')
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
