import Svg, { G, Rect } from 'react-native-svg'

// The Finance Books mark: a clay tile holding a small sheet of four cells, one of them filled in (the same drawing as
// the website's Seal). The brand's own colours, the same in every theme, so they are written here and nowhere else.
export function LogoMark({ size = 64 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityElementsHidden importantForAccessibility="no">
      <Rect width="100" height="100" rx="22" fill="#a8431f" />
      <Rect x="21" y="21" width="25" height="25" rx="5" fill="#ffffff" />
      <G fill="#ffffff" opacity="0.45">
        <Rect x="54" y="21" width="25" height="25" rx="5" />
        <Rect x="21" y="54" width="25" height="25" rx="5" />
        <Rect x="54" y="54" width="25" height="25" rx="5" />
      </G>
    </Svg>
  )
}
