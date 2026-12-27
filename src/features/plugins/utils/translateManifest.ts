import type { PluginManifest, PluginTranslation } from '@/shared/stores/pluginsStore'

type Translations = Record<string, PluginTranslation>

// `de-DE` first, then `de` for a developer who doesn't tell them apart.
const pick = (translations: Translations, language: string) =>
  translations[language] ?? translations[language.split('-')[0]]

// A listed plugin only has its description to translate.
export const translateDescription = <T extends { description: string; translations: Translations }>(
  plugin: T,
  language: string,
) => ({
  ...plugin,
  description: pick(plugin.translations, language)?.description ?? plugin.description,
})

// The parts of a plugin the app draws, in the user's language where its developer has translated them.
// Its name stays as it is, since that's how people recognise it.
export function translateManifest(manifest: PluginManifest, language: string) {
  const translation = pick(manifest.translations, language)
  if (!translation) return manifest
  return {
    ...translateDescription(manifest, language),
    pages: manifest.pages.map(page => ({
      ...page,
      title: translation.pages[page.id] ?? page.title,
    })),
    settings: manifest.settings.map(setting => {
      const text = translation.settings[setting.key]
      if (!text) return setting
      const translated = {
        ...setting,
        title: text.title ?? setting.title,
        description: text.description ?? setting.description,
      }
      return translated.type === 'select'
        ? {
            ...translated,
            options: translated.options.map(option => ({
              ...option,
              label: text.options[option.value] ?? option.label,
            })),
          }
        : translated
    }),
  }
}
