import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { ICON_STROKE, iconSize, usePalette } from '@/lib/theme'

// One icon family for the whole app: thin line, round ends, a 24 grid (the same drawings as the design mock). Drawn here
// with react-native-svg, so there is no icon font to load and every icon takes the colour of the text next to it.

type Shape = { d: string } | { rect: [x: number, y: number, w: number, h: number, r: number] } | { dot: [cx: number, cy: number, r: number] }

const p = (d: string): Shape => ({ d })

export const ICONS = {
  home: [p('M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z')],
  wallet: [
    p('M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1'),
    p('M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4'),
  ],
  table: [{ rect: [3, 3, 18, 18, 3] }, p('M3 9h18M3 15h18M9 3v18')],
  file: [p('M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z'), p('M14 3v5h5M9 13h6M9 17h6')],
  more: [{ rect: [3, 3, 7.5, 7.5, 2] }, { rect: [13.5, 3, 7.5, 7.5, 2] }, { rect: [3, 13.5, 7.5, 7.5, 2] }, { rect: [13.5, 13.5, 7.5, 7.5, 2] }],
  dots: [{ dot: [5, 12, 1.3] }, { dot: [12, 12, 1.3] }, { dot: [19, 12, 1.3] }],
  search: [{ dot: [11, 11, 7] }, p('m20 20-3.6-3.6')],
  plus: [p('M12 5v14M5 12h14')],
  close: [p('M6 6l12 12M18 6 6 18')],
  right: [p('m9 6 6 6-6 6')],
  down: [p('m6 9 6 6 6-6')],
  left: [p('m15 6-6 6 6 6')],
  bell: [p('M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9'), p('M10.3 21a1.94 1.94 0 0 0 3.4 0')],
  help: [p('M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.8-.9L3 21l2-5.2a8.4 8.4 0 1 1 16-4.3z')],
  lock: [{ rect: [4, 11, 16, 10, 2.5] }, p('M8 11V7a4 4 0 0 1 8 0v4')],
  palette: [p('M12 3a9 9 0 0 0 0 18 2 2 0 0 0 2-2v-1.2a2 2 0 0 1 2-2H18a3 3 0 0 0 3-3A9 9 0 0 0 12 3z'), { dot: [7.8, 11, 1] }, { dot: [10.5, 7.2, 1] }, { dot: [15, 7.8, 1] }],
  users: [p('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'), { dot: [9, 7, 4] }, p('M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8')],
  download: [p('M12 3v12m0 0-4-4m4 4 4-4'), p('M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2')],
  upload: [p('M12 15V3m0 0L8 7m4-4 4 4'), p('M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2')],
  phone: [{ rect: [6, 2, 12, 20, 3] }, p('M11 18h2')],
  shield: [p('M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z'), p('m9 12 2 2 4-4')],
  logout: [p('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4'), p('m16 17 5-5-5-5M21 12H9')],
  in: [p('M17 7 7 17M17 17H7V7')],
  out: [p('M7 17 17 7M7 7h10v10')],
  scan: [p('M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2'), p('M7 12h10')],
  check: [p('m5 12.5 4.5 4.5L19 7.5')],
  trend: [p('m3 17 6-6 4 4 8-8'), p('M15 7h6v6')],
  building: [{ rect: [4, 3, 16, 18, 2.5] }, p('M9 7h2M13 7h2M9 11h2M13 11h2M10 21v-4h4v4')],
  filter: [p('M3 5h18l-7 8.5V20l-4 2v-8.5z')],
  link: [p('M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1'), p('M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1')],
  edit: [p('M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z'), p('m13.5 6.5 4 4')],
  trash: [p('M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3')],
  calendar: [{ rect: [3, 5, 18, 16, 3] }, p('M3 10h18M8 3v4M16 3v4')],
  recent: [p('M3 12a9 9 0 1 0 3-6.7L3 8'), p('M3 3v5h5M12 7v5l3 2')],
} satisfies Record<string, Shape[]>

export type IconName = keyof typeof ICONS

/** A line icon in the colour of the text next to it (or `color`). Decorative: the button or row around it carries the label. */
export function Icon({ name, size = 'md', color }: { name: IconName; size?: keyof typeof iconSize; color?: string }) {
  const palette = usePalette()
  const px = iconSize[size]
  const tint = color ?? palette.ink
  return (
    <Svg width={px} height={px} viewBox="0 0 24 24" fill="none" stroke={tint} strokeWidth={ICON_STROKE} strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden importantForAccessibility="no">
      {ICONS[name].map((shape: Shape, i) =>
        'd' in shape ? (
          <Path key={i} d={shape.d} />
        ) : 'rect' in shape ? (
          <Rect key={i} x={shape.rect[0]} y={shape.rect[1]} width={shape.rect[2]} height={shape.rect[3]} rx={shape.rect[4]} />
        ) : (
          // a dot with a small radius is drawn filled; a large one (the search lens, a head) is an outline
          <Circle key={i} cx={shape.dot[0]} cy={shape.dot[1]} r={shape.dot[2]} fill={shape.dot[2] <= 1.5 ? tint : 'none'} />
        ),
      )}
    </Svg>
  )
}
