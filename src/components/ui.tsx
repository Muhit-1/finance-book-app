import { useRouter, type Href } from 'expo-router'
import type { ReactNode } from 'react'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text as RNText,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { mixHex } from '@/lib/theme/mix'
import { useTranslation } from 'react-i18next'
import { Icon, type IconName } from '@/components/Icon'
import { formatMoney } from '@/lib/format'
import { CONTENT_MAX_WIDTH, gutter, sizeClass } from '@/lib/layout'
import { useDockSpace } from '@/lib/DockSpace'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { fontFor, MIN_TOUCH, radii, space, type, usePalette, useTheme } from '@/lib/theme'

// The building blocks every screen is made of. Sizes, corners and space come from the rulebook (lib/theme/tokens.ts):
// a screen picks a variant, it does not pick a number.

type Variant = 'display' | 'title' | 'heading' | 'body' | 'small' | 'label'

// Every word is IBM Plex Sans (figures: IBM Plex Mono, `mono`), like the website. A custom font has one family per
// weight on Android, so the weight (the variant's, or one a screen passes in `style`) becomes the family here and
// `fontWeight` is not passed on. A style that names its own `fontFamily` (the invoice paper) keeps both as written.
export function Text({ variant = 'body', soft, mono, color, style, ...rest }: { variant?: Variant; soft?: boolean; mono?: boolean; color?: string } & React.ComponentProps<typeof RNText>) {
  const { palette: p, textScale } = useTheme()
  const t = type[variant]
  const { fontWeight, fontFamily, ...flat } = StyleSheet.flatten([{ fontWeight: t.weight, fontSize: t.size * textScale, lineHeight: t.line * textScale, color: color ?? (soft ? p.inkSoft : p.ink) }, style]) as TextStyle
  const font = fontFamily ? { fontFamily, fontWeight } : { fontFamily: fontFor(fontWeight, mono) }
  return <RNText maxFontSizeMultiplier={1.6} accessibilityRole={variant === 'title' ? 'header' : undefined} {...rest} style={[flat, font]} />
}

export function Screen({
  children,
  scroll = true,
  refreshing,
  onRefresh,
  padded = true,
  top = false,
}: {
  children: ReactNode
  scroll?: boolean
  refreshing?: boolean
  onRefresh?: () => void
  padded?: boolean
  /** a page with no header and outside the tabs (sign-in, a modal): start below the status bar */
  top?: boolean
}) {
  const p = usePalette()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const dock = useDockSpace()
  const side = gutter(sizeClass(width))
  const base: ViewStyle = { flex: 1, backgroundColor: p.paper }
  // a tab page keeps clear of the floating dock; a big screen does not stretch a page across its whole width
  const bottom = Math.max(insets.bottom + space.xl, dock.clearBottom)
  const above = top ? insets.top : 0
  if (!scroll) return <View style={[base, padded && { padding: side }, top && { paddingTop: (padded ? side : 0) + above }]}>{children}</View>
  return (
    <ScrollView
      style={base}
      contentContainerStyle={[padded && { padding: side }, top && { paddingTop: (padded ? side : 0) + above }, { paddingBottom: bottom, gap: space.md, maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} /> : undefined}
    >
      {children}
    </ScrollView>
  )
}

// A card has the website's very light wash: the card colour fading a little towards the theme's tint, corner to corner.
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = usePalette()
  const wash = mixHex(p.card, p.stampSoft, 0.5)
  return (
    <View style={[{ backgroundColor: p.card, borderColor: p.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.card, padding: space.lg, gap: space.sm, overflow: 'hidden' }, style]}>
      <Svg pointerEvents="none" width="100%" height="100%" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="cardWash" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={p.card} />
            <Stop offset="1" stopColor={wash} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#cardWash)" />
      </Svg>
      {children}
    </View>
  )
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  loading,
  accessibilityLabel,
  icon,
}: {
  label: string
  onPress: () => void
  kind?: 'primary' | 'ghost' | 'danger'
  disabled?: boolean
  loading?: boolean
  accessibilityLabel?: string
  /** drawn before the label */
  icon?: ReactNode
}) {
  const p = usePalette()
  // a disabled main button turns grey (not just faded), so it cannot be mistaken for a ready one
  const grey = Boolean(disabled) && kind === 'primary'
  const bg = grey ? p.line : kind === 'primary' ? p.stamp : kind === 'danger' ? p.rust : 'transparent'
  const fg = grey ? p.inkSoft : kind === 'ghost' ? p.stamp : p.onStamp
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: Boolean(disabled || loading) }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        { minHeight: MIN_TOUCH, borderRadius: radii.control, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: space.sm + space.xs / 2, paddingHorizontal: space.lg, opacity: disabled && !grey ? 0.5 : pressed ? 0.9 : 1, transform: [{ scale: pressed && !grey ? 0.97 : 1 }] },
        kind === 'ghost' && { borderWidth: 1, borderColor: p.line },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon}
          <Text color={fg} style={{ fontWeight: '700' }}>{label}</Text>
        </>
      )}
    </Pressable>
  )
}

export function TextField({ label, error, ...rest }: { label: string; error?: string | null } & TextInputProps) {
  const { palette: p, textScale } = useTheme()
  return (
    <View style={{ gap: space.xs }}>
      <Text variant="label" soft>{label}</Text>
      <TextInput
        maxFontSizeMultiplier={1.6}
        accessibilityLabel={label}
        placeholderTextColor={p.inkSoft}
        {...rest}
        style={[{ minHeight: MIN_TOUCH, borderWidth: 1, borderColor: error ? p.rust : p.line, borderRadius: radii.control, paddingHorizontal: space.md, color: p.ink, backgroundColor: p.card, fontSize: type.body.size * textScale, fontFamily: fontFor('400') }, rest.style]}
      />
      {error ? <Text variant="small" color={p.rust}>{error}</Text> : null}
    </View>
  )
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  const p = usePalette()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(selected) }}
      // the chip looks 40 high; the touch area is the 48 that Android asks for
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={onPress}
      style={{ minHeight: 36, paddingHorizontal: space.md, borderRadius: radii.control, justifyContent: 'center', borderWidth: 1, borderColor: selected ? p.stamp : p.line, backgroundColor: selected ? p.stampSoft : p.card }}
    >
      <Text variant="label" color={selected ? p.stamp : p.ink}>{label}</Text>
    </Pressable>
  )
}

export function Money({ value, currency, tone, variant = 'body' }: { value: number; currency: string; tone?: 'in' | 'out' | 'plain'; variant?: Variant }) {
  const p = usePalette()
  const color = tone === 'in' ? p.green : tone === 'out' ? p.rust : p.ink
  return <Text variant={variant} color={color} mono style={{ fontWeight: '600' }}>{formatMoney(value, currency)}</Text>
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', padding: space.xl, gap: space.sm }}>
      <Text variant="heading" style={{ textAlign: 'center' }}>{title}</Text>
      {body ? <Text soft style={{ textAlign: 'center' }}>{body}</Text> : null}
      {action}
    </View>
  )
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const p = usePalette()
  const { t } = useTranslation()
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: p.rustSoft, borderRadius: radii.control, padding: space.md, gap: space.sm }}>
      <Text color={p.rust}>{message}</Text>
      {onRetry ? <Button kind="ghost" label={t('common.retry')} onPress={onRetry} /> : null}
    </View>
  )
}

export function Loading() {
  const p = usePalette()
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl }}>
      <ActivityIndicator color={p.stamp} />
    </View>
  )
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.sm }, style]}>{children}</View>
}

export function LinkRow({ label, hint, href, onPress, icon }: { label: string; hint?: string; href?: Href; onPress?: () => void; icon?: IconName }) {
  const p = usePalette()
  const router = useRouter()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => (href ? router.push(href) : onPress?.())}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, paddingVertical: space.sm, backgroundColor: pressed ? p.stampSoft : 'transparent', borderRadius: radii.control })}
    >
      {icon ? (
        <View style={{ width: 40, height: 40, borderRadius: radii.control, backgroundColor: p.stampSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size="md" color={p.stamp} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text>{label}</Text>
        {hint ? <Text variant="small" soft>{hint}</Text> : null}
      </View>
      <Icon name="right" size="md" color={p.inkSoft} />
    </Pressable>
  )
}

/** a label with an on/off switch */
export function SwitchRow({ label, hint, value, onValueChange, disabled }: { label: string; hint?: string; value: boolean; onValueChange: (value: boolean) => void; disabled?: boolean }) {
  const p = usePalette()
  return (
    <View style={{ minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
      <View style={{ flex: 1 }}>
        <Text>{label}</Text>
        {hint ? <Text variant="small" soft>{hint}</Text> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ true: p.stamp, false: p.line }}
      />
    </View>
  )
}

/** a small coloured tag: a status, "waiting", "locked" */
export function Pill({ label, tone = 'plain' }: { label: string; tone?: 'plain' | 'good' | 'bad' | 'warn' | 'info' }) {
  const p = usePalette()
  const colors = {
    plain: { bg: p.line, fg: p.inkSoft },
    good: { bg: p.greenSoft, fg: p.green },
    bad: { bg: p.rustSoft, fg: p.rust },
    warn: { bg: p.brassRow, fg: p.brass },
    info: { bg: p.stampSoft, fg: p.stamp },
  }[tone]
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: colors.bg, borderRadius: radii.round, paddingHorizontal: space.sm, paddingVertical: space.xs / 2 }}>
      <Text variant="small" color={colors.fg} style={{ fontWeight: '600' }}>{label}</Text>
    </View>
  )
}

/** a small heading above a group of cards */
export function SectionTitle({ children }: { children: string }) {
  return <Text variant="label" soft accessibilityRole="header" style={{ marginTop: space.md, textTransform: 'uppercase' }}>{children}</Text>
}

/** a quiet message in a tinted box (not an error) */
export function Note({ message, tone = 'info' }: { message: string; tone?: 'info' | 'warn' }) {
  const p = usePalette()
  return (
    <View style={{ backgroundColor: tone === 'warn' ? p.brassRow : p.stampSoft, borderRadius: radii.control, padding: space.md }}>
      <Text variant="small" color={tone === 'warn' ? p.brass : p.stamp}>{message}</Text>
    </View>
  )
}
