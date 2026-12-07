import type { BottomTabBarProps } from 'expo-router/js-tabs'
import { useRouter } from 'expo-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LayoutAnimation, Pressable, ScrollView, Text as RNText, useWindowDimensions, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { useBusiness } from '@/lib/BusinessContext'
import { initials } from '@/lib/initials'
import { DOCK, dockGeometry } from '@/lib/layout'
import { fontFor, radii, type, usePalette } from '@/lib/theme'
import { useReduceMotion } from '@/lib/useReduceMotion'

// The main menu: a rounded dock that floats above the bottom of the page (a side rail on wide screens). The open tab
// shows its name, the others are icons only. The page fades into its own colour behind the dock, so a list never shows
// around its edges. Sizes come from lib/layout.ts (tested); the look matches other/design-v4/App-Polish-Mock.html.

// The open tab grows and the name fades in; the others slide over. One native layout animation: nothing runs in JS.
const GLIDE = {
  duration: 240,
  create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  update: { type: LayoutAnimation.Types.easeInEaseOut },
  delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
} as const

interface Item {
  key: string
  name: string
  label: string
  focused: boolean
  icon: (color: string) => ReactNode
}

export function Dock({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const p = usePalette()
  const { t } = useTranslation()
  const router = useRouter()
  const { business } = useBusiness()
  const { width } = useWindowDimensions()
  const reduce = useReduceMotion()

  // tabs a person may not see are hidden with `href: null`
  const visible = state.routes.filter((route) => (descriptors[route.key]?.options as { href?: unknown }).href !== null)
  const geometry = dockGeometry(width, insets.bottom, visible.length)

  const items: Item[] = visible.map((route) => {
    const options = descriptors[route.key].options
    const focused = state.routes[state.index]?.key === route.key
    return {
      key: route.key,
      name: route.name,
      label: options.title ?? route.name,
      focused,
      icon: (color) => options.tabBarIcon?.({ focused, color, size: 22 }) ?? null,
    }
  })

  function press(item: Item) {
    const event = emitter.emit({ type: 'tabPress', target: item.key, canPreventDefault: true })
    if (item.focused || event.defaultPrevented) return
    if (!reduce) LayoutAnimation.configureNext(GLIDE)
    navigateToTab(item.key)
  }

  if (geometry.rail) {
    return (
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: geometry.clearLeft }}>
        <View
          accessibilityRole="tablist"
          style={{
            position: 'absolute',
            left: DOCK.railMargin,
            top: insets.top + DOCK.lift,
            bottom: insets.bottom + DOCK.railMargin,
            width: DOCK.rail,
            borderRadius: radii.dock,
            overflow: 'hidden',
            backgroundColor: p.dock,
            borderWidth: 1,
            borderColor: p.dockLine,
            elevation: 6,
          }}
        >
          {/* scrolls when a sideways phone is too short for the badge and every tab */}
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingVertical: DOCK.lift, gap: 6, alignItems: 'center' }}>
          {/* The business first: its badge and its name, a tap switches (the same as on the website's side menu). */}
          {business ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${business.name}. ${t('more.switchBusiness')}`}
              onPress={() => router.push('/business/switch')}
              style={({ pressed }) => ({ width: 60, alignItems: 'center', gap: 4, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: p.dockLine, opacity: pressed ? 0.7 : 1 })}
            >
              <View style={{ width: 40, height: 40, borderRadius: radii.card, alignItems: 'center', justifyContent: 'center', backgroundColor: p.ink }}>
                <RNText allowFontScaling={false} style={{ fontSize: type.label.size, fontFamily: fontFor('800'), color: p.paper }}>
                  {initials(business.name)}
                </RNText>
              </View>
              <RNText allowFontScaling={false} numberOfLines={2} style={{ fontSize: type.small.size, lineHeight: type.small.size + 2, fontFamily: fontFor('700'), color: p.ink, textAlign: 'center' }}>
                {business.name}
              </RNText>
            </Pressable>
          ) : null}
          {items.map((item) => (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: item.focused }}
              onPress={() => press(item)}
              style={({ pressed }) => ({ width: 60, height: 60, borderRadius: radii.sheet, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: item.focused ? p.dockOn : 'transparent', transform: [{ scale: pressed ? 0.94 : 1 }] })}
            >
              {/* the open tab: a soft accent fill and a short bar on the edge of the rail */}
              {item.focused ? <View style={{ position: 'absolute', left: -7, top: 14, bottom: 14, width: 3, borderRadius: radii.round, backgroundColor: p.dockFg }} /> : null}
              {item.icon(item.focused ? p.dockFg : p.inkSoft)}
              <RNText allowFontScaling={false} numberOfLines={1} style={{ fontSize: type.small.size, fontFamily: fontFor(item.focused ? '700' : '500'), color: item.focused ? p.dockFg : p.inkSoft }}>
                {item.label}
              </RNText>
            </Pressable>
          ))}
          </ScrollView>
        </View>
      </View>
    )
  }

  const compact = geometry.size === 'compact'
  return (
    // the outer box takes no room (absolute), so pages run under it; "box-none" lets touches reach the page above the fade
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: geometry.fade }}>
      <PageFade height={geometry.fade} />
      <View
        accessibilityRole="tablist"
        style={{
          position: 'absolute',
          left: geometry.side,
          right: geometry.side,
          bottom: geometry.bottom,
          height: DOCK.height,
          borderRadius: radii.dock,
          paddingHorizontal: compact ? DOCK.padCompact : DOCK.pad,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: items.length < 5 ? 'space-around' : 'space-between',
          backgroundColor: p.dock,
          borderWidth: 1,
          borderColor: p.dockLine,
          elevation: 8,
          shadowColor: p.ink,
          shadowOpacity: 0.16,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
        }}
      >
        {items.map((item) => (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: item.focused }}
            onPress={() => press(item)}
            style={({ pressed }) => ({
              width: item.focused ? geometry.openWidth : geometry.item,
              height: DOCK.item,
              borderRadius: radii.sheet,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: item.focused ? p.dockOn : 'transparent',
              transform: [{ scale: pressed ? 0.94 : 1 }],
            })}
          >
            {item.icon(item.focused ? p.dockFg : p.inkSoft)}
            {item.focused ? (
              <RNText allowFontScaling={false} numberOfLines={1} style={{ marginLeft: 7, fontSize: type.label.size, fontFamily: fontFor('700'), color: p.dockFg }}>
                {item.label}
              </RNText>
            ) : null}
          </Pressable>
        ))}
      </View>
    </View>
  )
}

// The page colour, solid at the bottom and fading to nothing above the dock.
function PageFade({ height }: { height: number }) {
  const p = usePalette()
  return (
    <Svg pointerEvents="none" width="100%" height={height} style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
      <Defs>
        <LinearGradient id="pageFade" x1="0" y1="1" x2="0" y2="0">
          <Stop offset="0" stopColor={p.paper} stopOpacity="1" />
          <Stop offset="0.52" stopColor={p.paper} stopOpacity="1" />
          <Stop offset="1" stopColor={p.paper} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height={height} fill="url(#pageFade)" />
    </Svg>
  )
}
