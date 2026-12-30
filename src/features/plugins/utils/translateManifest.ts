import type { PluginManifest, PluginTranslation } from '@/shared/stores/pluginsStore'

type Translations = Record<string, PluginTranslation>

// `de-DE` first, then `de` for a developer who doesn't tell them apart.
const pick = (translations: Translations, language: string) =>
  translations[language] ?? translations[language.split('-')[0]]

interface Described {
  name: string
  originalName?: string
  description: string
  translations: Translations
}

// All there is to translate of a listed plugin.
export const translateListed = <T extends Described>(plugin: T, language: string) => {
  const { name, description } = pick(plugin.translations, language) ?? {}
  return {
    ...plugin,
    name: name ?? plugin.name,
    // So people can still tell which plugin somebody means who sees it in another language
    originalName: name && name !== plugin.name ? plugin.name : undefined,
    description: description ?? plugin.description,
  }
}

// The parts of a plugin the app draws, in the user's language where its developer has translated them.
export function translateManifest(manifest: PluginManifest, language: string) {
  const translation = pick(manifest.translations, language)
  if (!translation) return manifest
  return {
    ...translateListed(manifest, language),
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
