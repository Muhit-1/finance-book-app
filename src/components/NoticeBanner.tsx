import { View } from 'react-native'
import { useNotice } from '@/lib/api/support'
import { space } from '@/lib/theme'
import { ErrorNote, Note } from './ui'

// The announcement and the maintenance message the admin panel can set. Nothing shows when there is none, and a failed
// check shows nothing either (the banner is never worth an error).
export function NoticeBanner() {
  const { data } = useNotice()
  if (!data || (!data.announcement && !data.maintenance)) return null
  return (
    <View style={{ gap: space.sm }}>
      {data.maintenance ? <Note tone="warn" message={data.maintenance} /> : null}
      {data.announcement ? (
        data.announcement.level === 'critical' ? <ErrorNote message={data.announcement.text} /> : <Note tone={data.announcement.level === 'warning' ? 'warn' : 'info'} message={data.announcement.text} />
      ) : null}
    </View>
  )
}
