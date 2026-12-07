import AsyncStorage from '@react-native-async-storage/async-storage'
import { Stack, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type LayoutChangeEvent, Pressable, View } from 'react-native'
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler'
import Svg, { G, Line, Polygon, Text as SvgText } from 'react-native-svg'
import { Sheet } from '@/components/Sheet'
import { Button, Card, Loading, Text } from '@/components/ui'
import { useTables } from '@/lib/api/tables'
import { useBusiness } from '@/lib/BusinessContext'
import { arrowHead, BOX_H, BOX_W, buildMap, edgeEnds } from '@/lib/connections'
import { clampZoom, fitView, nodeAt, parseLayout, withLayout, zoomAt, Z_MAX, Z_MIN, Z_STEP, type MapView, type SavedLayout } from '@/lib/connections-view'
import { space, usePalette } from '@/lib/theme'
import { percent } from '@/lib/zoom'

const layoutKey = (businessId: string) => `connections-layout:v1:${businessId}`

type Drag = { kind: 'node'; id: string; originX: number; originY: number; zoom: number } | { kind: 'pan'; originX: number; originY: number }

// How the sheets connect: a blue arrow for every link column, a gold dashed arrow from every sheet that posts to the
// Cash book. It is a canvas: drag a box to move it (it stays where you put it), drag the background to move around,
// pinch or use + and − to zoom, Fit to see everything, tap a box to open it. "List" says the same in words.
export default function Connections() {
  const { t } = useTranslation()
  const { business } = useBusiness()
  const { data: tables, isLoading } = useTables(business?.id)
  if (isLoading || !business) return <Loading />
  return <Canvas businessId={business.id} tables={tables ?? []} title={t('connections.title')} />
}

function Canvas({ businessId, tables, title }: { businessId: string; tables: NonNullable<ReturnType<typeof useTables>['data']>; title: string }) {
  const { t } = useTranslation()
  const p = usePalette()
  const router = useRouter()
  const map = useMemo(() => buildMap(tables), [tables])
  const [moved, setMoved] = useState<SavedLayout>({})
  const [view, setView] = useState<MapView>({ x: 20, y: 20, z: 1 })
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [showList, setShowList] = useState(false)
  const nodes = useMemo(() => withLayout(map.nodes, moved), [map.nodes, moved])
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])
  const named = useMemo(() => new Map(tables.map((x) => [x.id, x.name])), [tables])

  // the latest values, for the gesture callbacks (they must not see an old copy)
  const latest = useRef({ nodes, view, moved })
  useEffect(() => {
    latest.current = { nodes, view, moved }
  })
  const drag = useRef<Drag | null>(null)
  const started = useRef(false)
  const pinchStart = useRef<MapView | null>(null)

  function onLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout
    setSize({ w: width, h: height })
    // first time the canvas has a size: put the saved boxes back, and show everything
    if (!started.current && width > 0) {
      started.current = true
      void AsyncStorage.getItem(layoutKey(businessId))
        .then((raw) => {
          const saved = parseLayout(raw)
          setMoved(saved)
          setView(fitView(withLayout(map.nodes, saved), width, height))
        })
        .catch(() => setView(fitView(map.nodes, width, height)))
    }
  }

  const open = (id: string, ledger: boolean) => {
    if (ledger) router.navigate('/cashbook')
    else router.push({ pathname: '/table/[id]', params: { id } })
  }

  function finishDrag() {
    const d = drag.current
    drag.current = null
    if (d?.kind === 'node') void AsyncStorage.setItem(layoutKey(businessId), JSON.stringify(latest.current.moved)).catch(() => undefined)
  }

  const pan = usePanGesture({
    runOnJS: true,
    testID: 'connections-pan',
    minDistance: 4,
    onBegin: (event) => {
      const { nodes: list, view: v } = latest.current
      const hit = nodeAt(list, v, event.x, event.y)
      drag.current = hit ? { kind: 'node', id: hit.id, originX: hit.x, originY: hit.y, zoom: v.z } : { kind: 'pan', originX: v.x, originY: v.y }
    },
    onUpdate: (event) => {
      const d = drag.current
      if (!d) return
      if (d.kind === 'pan') setView((current) => ({ ...current, x: d.originX + event.translationX, y: d.originY + event.translationY }))
      else {
        // kept at once as well as in state, so the end of the drag saves exactly what the last update drew
        const next = { ...latest.current.moved, [d.id]: { x: d.originX + event.translationX / d.zoom, y: d.originY + event.translationY / d.zoom } }
        latest.current.moved = next
        setMoved(next)
      }
    },
    // the end of a drag (or its cancelling): a moved box stays where it was left, also next time
    onDeactivate: () => finishDrag(),
    onFinalize: () => finishDrag(),
  })
  const pinch = usePinchGesture({
    runOnJS: true,
    testID: 'connections-pinch',
    // zoom is measured from where the pinch began, so the spot between the fingers stays between them
    onUpdate: (event) => {
      const start = (pinchStart.current ??= latest.current.view)
      setView(zoomAt(start, event.scale, event.focalX, event.focalY))
    },
    onFinalize: () => {
      pinchStart.current = null
    },
  })
  const tap = useTapGesture({
    runOnJS: true,
    testID: 'connections-tap',
    maxDeltaX: 8,
    maxDeltaY: 8,
    onActivate: (event) => {
      const { nodes: list, view: v } = latest.current
      const hit = nodeAt(list, v, event.x, event.y)
      if (hit) open(hit.id, hit.ledger)
    },
  })
  const gesture = useSimultaneousGestures(pan, pinch, tap)

  const zoomBy = (factor: number) => setView((current) => zoomAt(current, factor, size.w / 2, size.h / 2))

  const links = map.edges.filter((e) => e.kind === 'link')
  const posts = map.edges.filter((e) => e.kind === 'post')
  // the picture is as big as the boxes need, wherever they were dragged
  const bx = Math.min(0, ...nodes.map((n) => n.x)) - 120
  const by = Math.min(0, ...nodes.map((n) => n.y)) - 120
  const bw = Math.max(map.width, ...nodes.map((n) => n.x + BOX_W)) - bx + 120
  const bh = Math.max(map.height, ...nodes.map((n) => n.y + BOX_H)) - by + 120
  let shift = 0

  return (
    <View style={{ flex: 1, backgroundColor: p.paper }}>
      <Stack.Screen options={{ headerShown: true, title }} />
      <GestureDetector gesture={gesture}>
        <View
          onLayout={onLayout}
          accessibilityLabel={t('connections.canvasLabel')}
          style={{ flex: 1, overflow: 'hidden' }}
        >
          <View style={{ position: 'absolute', left: 0, top: 0, width: 1, height: 1, transform: [{ translateX: view.x }, { translateY: view.y }, { scale: view.z }], transformOrigin: 'top left' }}>
            <Svg width={bw} height={bh} viewBox={`${bx} ${by} ${bw} ${bh}`} style={{ position: 'absolute', left: bx, top: by }} pointerEvents="none">
              {map.edges.map((edge) => {
                const a = byId.get(edge.from)
                const b = byId.get(edge.to)
                if (!a || !b) return null
                const post = edge.kind === 'post'
                const e = edgeEnds(a, b, post ? ((shift++ % 3) - 1) * 10 : 0)
                const color = post ? p.brass : p.stamp
                const head = arrowHead(e.x1, e.y1, e.x2, e.y2).map(([x, y]) => `${x},${y}`).join(' ')
                return (
                  <G key={edge.id}>
                    <Line x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke={color} strokeWidth={2} strokeDasharray={post ? '6 4' : undefined} />
                    <Polygon points={head} fill={color} />
                    <SvgText x={e.mx} y={e.my - 5} fontSize={10.5} fontWeight="bold" fill={color} stroke={p.paper} strokeWidth={4} textAnchor="middle">
                      {edge.label}
                    </SvgText>
                  </G>
                )
              })}
            </Svg>
            {nodes.map((n) => (
              <View
                key={n.id}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: n.x,
                  top: n.y,
                  width: BOX_W,
                  height: BOX_H,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 9,
                  borderWidth: n.ledger ? 2 : 1,
                  borderColor: n.ledger ? p.brass : p.line,
                  borderTopWidth: 5,
                  borderTopColor: n.color,
                  backgroundColor: p.card,
                }}
              >
                <Text variant="small" numberOfLines={1} style={{ fontWeight: '700', fontSize: 13 }}>
                  {n.name}
                </Text>
                <Text variant="small" soft numberOfLines={1} style={{ fontSize: 11 }}>
                  {n.ledger ? t('connections.ledger') : `${n.rows} ${n.rows === 1 ? t('tables.row') : t('tables.rows')} · ${n.columns} ${t('connections.columns')}`}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </GestureDetector>

      <View pointerEvents="none" style={{ position: 'absolute', left: space.md, top: space.md, flexDirection: 'row', gap: space.md, flexWrap: 'wrap', maxWidth: '70%', backgroundColor: p.card, borderRadius: 8, borderWidth: 1, borderColor: p.line, paddingHorizontal: space.md, paddingVertical: space.sm }}>
        <Text variant="small" soft>
          <Text variant="small" color={p.stamp}>▬ </Text>
          {t('connections.legendLink')}
        </Text>
        <Text variant="small" soft>
          <Text variant="small" color={p.brass}>┅ </Text>
          {t('connections.legendPost')}
        </Text>
      </View>

      <View style={{ position: 'absolute', right: space.md, bottom: space.md, flexDirection: 'row', alignItems: 'center', gap: space.xs, backgroundColor: p.card, borderRadius: 10, borderWidth: 1, borderColor: p.line, padding: space.xs }}>
        <Button kind="ghost" label="−" accessibilityLabel={t('connections.zoomOut')} disabled={view.z <= Z_MIN} onPress={() => zoomBy(1 / Z_STEP)} />
        <Text variant="label" soft accessibilityLabel={t('zoom.level', { percent: percent(view.z) })}>
          {percent(clampZoom(view.z))}
        </Text>
        <Button kind="ghost" label="+" accessibilityLabel={t('connections.zoomIn')} disabled={view.z >= Z_MAX} onPress={() => zoomBy(Z_STEP)} />
        <Button kind="ghost" label={t('connections.fit')} onPress={() => setView(fitView(nodes, size.w, size.h))} />
        <Button kind="ghost" label={t('connections.list')} onPress={() => setShowList(true)} />
      </View>

      <Sheet visible={showList} onClose={() => setShowList(false)} title={t('connections.list')}>
        <Text variant="label" soft>
          {t('connections.sheets')}
        </Text>
        {nodes.map((n) => (
          <Pressable key={n.id} accessibilityRole="button" accessibilityLabel={n.name} onPress={() => { setShowList(false); open(n.id, n.ledger) }} style={{ minHeight: 48, justifyContent: 'center' }}>
            <Text>{n.name}</Text>
          </Pressable>
        ))}
        <Text variant="label" soft>
          {t('connections.links')}
        </Text>
        {links.length === 0 ? <Text soft>{t('connections.noLinks')}</Text> : null}
        {links.map((e) => (
          <Card key={e.id}>
            <Text>{t('connections.linkLine', { from: named.get(e.from) ?? '', column: e.label, to: named.get(e.to) ?? '' })}</Text>
          </Card>
        ))}
        <Text variant="label" soft>
          {t('posting.title')}
        </Text>
        {posts.length === 0 ? <Text soft>{t('connections.noPosts')}</Text> : null}
        {posts.map((e) => (
          <Card key={e.id}>
            <Text>{t('connections.postLine', { from: named.get(e.from) ?? '', when: e.label })}</Text>
          </Card>
        ))}
      </Sheet>
    </View>
  )
}
