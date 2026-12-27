import type { PluginPermission } from '@/shared/stores/pluginsStore'
import { useTranslation } from 'react-i18next'
import { TbAlertTriangle, TbCheck } from 'react-icons/tb'
import { permissionText } from '../utils/permissionText'
import { cn, Typography } from '@heroui/react'

const RISK_STYLE = {
  normal: 'bg-surface',
  risky: 'bg-warning/10',
  dangerous: 'bg-danger/10',
}
const RISK_ICON_COLOR = { normal: 'text-muted', risky: 'text-warning', dangerous: 'text-danger' }

// One box per risk level, worst first, which is the order the backend sends them in.
export const PluginPermissions = ({
  permissions,
}: {
  permissions: Pick<PluginPermission, 'permission' | 'risk'>[]
}) => {
  const { t } = useTranslation()

  return (
    <div className='flex flex-col gap-3'>
      {(['dangerous', 'risky', 'normal'] as const).map(risk => {
        const group = permissions.filter(permission => permission.risk === risk)
        if (group.length === 0) return null
        const Icon = risk === 'normal' ? TbCheck : TbAlertTriangle
        return (
          <ul
            key={risk}
            className={cn('flex flex-col gap-3 rounded-2xl px-4 py-3.5', RISK_STYLE[risk])}
          >
            {group.map(({ permission }) => {
              const { key, values, hintKey } = permissionText(permission)
              return (
                <li key={permission} className='flex items-start gap-3'>
                  <Icon className={cn('mt-0.5 shrink-0', RISK_ICON_COLOR[risk])} fontSize={18} />
                  <div className='min-w-0'>
                    <Typography className='wrap-break-word' type='body-sm' weight='medium'>
                      {t(key, values)}
                    </Typography>
                    {hintKey && (
                      <Typography color='muted' type='body-xs'>
                        {t(hintKey)}
                      </Typography>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )
      })}
    </div>
  )
}
