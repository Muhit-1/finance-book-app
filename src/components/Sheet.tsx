import { useEffect, useState, type ReactNode } from 'react'
import { Animated, Easing, KeyboardAvoidingView, Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { radii, space, usePalette } from '@/lib/theme'
import { useReduceMotion } from '@/lib/useReduceMotion'
import { Button, Text } from './ui'

// A panel that rises from the bottom: for choices, short forms and filters that should not take a whole screen. The page
// behind dims while the panel rises (two separate moves, both on the phone's native animation layer, so it stays smooth).
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const p = usePalette()
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const reduce = useReduceMotion()
  // 0 = hidden, 1 = fully open. The panel stays on screen while it is still going down.
  const [progress] = useState(() => new Animated.Value(0))
  const [closed, setClosed] = useState(!visible)

  useEffect(() => {
    Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: reduce ? 1 : visible ? 280 : 220,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (visible) setClosed(false)
      else if (finished) setClosed(true)
    })
  }, [visible, reduce, progress])

  if (!visible && closed) return null
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View style={{ flex: 1, opacity: progress }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} style={{ flex: 1, backgroundColor: p.scrim }} />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          style={{
            backgroundColor: p.card,
            borderTopLeftRadius: radii.sheet,
            borderTopRightRadius: radii.sheet,
            maxHeight: '85%',
            paddingBottom: insets.bottom + space.md,
            transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }],
          }}
        >
          <View style={{ padding: space.lg, paddingBottom: space.sm }}>
            {title ? <Text variant="heading" accessibilityRole="header">{title}</Text> : null}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, paddingTop: space.sm, gap: space.md }}>
            {children}
            <Button kind="ghost" label={t('common.close')} onPress={onClose} />
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
