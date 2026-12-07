import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { Card, Row, Text } from '@/components/ui'
import { dismiss, stripKey, welcomeKey } from '@/lib/start'
import { radii, space, usePalette } from '@/lib/theme'
import { useDismissed } from '@/lib/useDismissed'
import { Icon, type IconName } from '@/components/Icon'

export type StartChoice = 'upload' | 'templates' | 'blank'

function Choice({ icon, title, body, onPress }: { icon: IconName; title: string; body: string; onPress: () => void }) {
  const p = usePalette()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}>
      <Card>
        <Row>
          <View style={{ width: 40, height: 40, borderRadius: radii.control, backgroundColor: p.stampSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={icon} size="md" color={p.stamp} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="heading">{title}</Text>
            <Text variant="small" soft>
              {body}
            </Text>
          </View>
        </Row>
      </Card>
    </Pressable>
  )
}

// The first thing a business nobody has touched shows on Home: three ways in, once.
export function WelcomeCards({ businessId, onChoose }: { businessId: string; onChoose: (choice: StartChoice) => void }) {
  const { t } = useTranslation()
  const [closed, close] = useDismissed(welcomeKey(businessId))
  if (closed !== false) return null
  const choose = (choice: StartChoice) => {
    // once a way in was chosen there is nothing left to welcome
    void dismiss(stripKey(businessId))
    close()
    onChoose(choice)
  }
  return (
    <View accessibilityLabel={t('start.title')} style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text variant="heading">{t('start.title')}</Text>
          <Text soft variant="small">
            {t('start.intro')}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('start.hide')} hitSlop={12} onPress={close}>
          <Text variant="small" soft style={{ textDecorationLine: 'underline' }}>
            {t('start.hide')}
          </Text>
        </Pressable>
      </Row>
      <Choice icon="upload" title={t('start.upload')} body={t('start.uploadBody')} onPress={() => choose('upload')} />
      <Choice icon="table" title={t('start.template')} body={t('start.templateBody')} onPress={() => choose('templates')} />
      <Choice icon="plus" title={t('start.blank')} body={t('start.blankBody')} onPress={() => choose('blank')} />
    </View>
  )
}

// One thin line in the Cash book of a business nobody has touched. It never pushes the list down much.
export function StartStrip({ businessId, onUpload, onTemplates }: { businessId: string; onUpload: () => void; onTemplates: () => void }) {
  const { t } = useTranslation()
  const p = usePalette()
  const [closed, close] = useDismissed(stripKey(businessId))
  if (closed !== false) return null
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm, backgroundColor: p.stampSoft, borderRadius: radii.control, paddingHorizontal: space.md, minHeight: 44 }}>
      <Text variant="small">{t('start.strip')}</Text>
      <Pressable accessibilityRole="button" hitSlop={10} onPress={onUpload}>
        <Text variant="small" color={p.stamp} style={{ fontWeight: '700', textDecorationLine: 'underline' }}>
          {t('start.uploadIt')}
        </Text>
      </Pressable>
      <Text variant="small" soft>
        {t('start.or')}
      </Text>
      <Pressable accessibilityRole="button" hitSlop={10} onPress={onTemplates}>
        <Text variant="small" color={p.stamp} style={{ fontWeight: '700', textDecorationLine: 'underline' }}>
          {t('start.useTemplate')}
        </Text>
      </Pressable>
      <View style={{ flex: 1 }} />
      <Pressable accessibilityRole="button" accessibilityLabel={t('start.close')} hitSlop={12} onPress={close}>
        <Icon name="close" size="md" color={p.inkSoft} />
      </Pressable>
    </View>
  )
}
