import type { Plugin, PluginSetting } from '@/shared/stores/pluginsStore'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input, ListBox, Select, toast } from '@heroui/react'
import { InputField } from '@/shared/components/InputField'
import { SettingsRow } from '@/shared/components/SettingsRow'
import { ToggleSwitch } from '@/shared/components/ToggleSwitch'
import { invoke } from '@/shared/utils/invoke'

type SettingValue = boolean | number | string

interface SettingControlProps {
  setting: PluginSetting
  value: SettingValue
  onChange: (value: SettingValue) => void
}

const SettingControl = ({ setting, value, onChange }: SettingControlProps) => {
  const [text, setText] = useState(String(value))

  switch (setting.type) {
    case 'switch':
      return <ToggleSwitch isSelected={value === true} onChange={onChange} />
    case 'number':
      return (
        <InputField
          ariaLabel={setting.title}
          maxValue={setting.max ?? undefined}
          minValue={setting.min ?? undefined}
          value={Number(value)}
          onCommit={onChange}
        />
      )
    case 'text':
      // Saved on leaving the field, not on every letter: the plugin acts on each change.
      return (
        <Input
          aria-label={setting.title}
          className='w-72'
          value={text}
          onBlur={() => text !== value && onChange(text)}
          onChange={event => setText(event.target.value)}
        />
      )
    case 'select':
      return (
        <Select.Root
          aria-label={setting.title}
          className='w-52 shrink-0'
          selectedKey={String(value)}
          onSelectionChange={key => onChange(String(key))}
        >
          <Select.Trigger>
            <Select.Value className='truncate' />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox items={setting.options.map(({ value: id, label }) => ({ id, label }))}>
              {option => (
                <ListBox.Item id={option.id}>
                  {option.label}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              )}
            </ListBox>
          </Select.Popover>
        </Select.Root>
      )
  }
}

interface PluginSettingsProps {
  plugin: Plugin
  account: string | null
}

// The settings a plugin lists in its manifest, drawn by the app so they look and work like its own.
// Their text comes from the plugin, so it isn't translated here.
export const PluginSettings = ({ plugin, account }: PluginSettingsProps) => {
  const { t } = useTranslation()
  const { id, settings } = plugin.manifest
  const [values, setValues] = useState<Record<string, SettingValue> | null>(null)

  const call = useCallback(
    <T,>(method: string, params: object = {}) =>
      invoke<T>('plugin_call', { pluginId: id, account, method, params }),
    [id, account],
  )

  useEffect(() => {
    let cancelled = false
    call<Record<string, SettingValue>>('settings.all')
      .then(all => !cancelled && setValues(all))
      .catch(error => toast.danger(t('dashboard.plugins.actionFailed', { error: String(error) })))
    return () => {
      cancelled = true
    }
  }, [call, t])

  const save = async (key: string, value: SettingValue) => {
    const previous = values?.[key]
    setValues(current => ({ ...current, [key]: value }))
    try {
      await call('settings.set', { key, value })
    } catch (error) {
      if (previous !== undefined) setValues(current => ({ ...current, [key]: previous }))
      toast.danger(t('dashboard.plugins.actionFailed', { error: String(error) }))
    }
  }

  if (!values) return null
  return (
    <div className='flex flex-col gap-4'>
      {settings.map((setting, index) => (
        <SettingsRow
          key={setting.key}
          description={setting.description}
          showDivider={index < settings.length - 1}
          title={setting.title}
        >
          <SettingControl
            setting={setting}
            value={values[setting.key] ?? setting.default}
            onChange={value => save(setting.key, value)}
          />
        </SettingsRow>
      ))}
    </div>
  )
}
