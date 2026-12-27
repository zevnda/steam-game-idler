// Copy of the app's src/shared/components/pro/GoProModal/preloadImages.ts

// Kept for as long as the page is open: a picture still in use can be shown again at once, while one the
// browser has let go of may have to be asked for again.
const loaded = new Map<string, HTMLImageElement>()

/**
 * Loads pictures that aren't on the page yet, so they're there from the first frame once they are.
 * Resolves when all of them are ready, or failed: a missing one shouldn't hold anything up.
 */
export async function preloadImages(sources: string[]) {
  await Promise.all(
    sources.map(async src => {
      let image = loaded.get(src)
      if (!image) {
        image = new window.Image()
        image.src = src
        loaded.set(src, image)
      }
      await image.decode().catch(() => undefined)
    }),
  )
}
