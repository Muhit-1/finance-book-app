import { FlashList } from '@shopify/flash-list'
import { useTranslation } from 'react-i18next'
import { Pressable, ScrollView, View } from 'react-native'
import { PinchZoom } from '@/components/PinchZoom'
import { Button, Text } from '@/components/ui'
import type { EngineRow, EngineSummary, EngineTable, TableField } from '@/lib/api/types'
import { columnLetter, fillerRowCount } from '@/lib/grid-letters'
import { cellText, valueText } from '@/lib/table-cards'
import { alignOf, columnWidth, isDefaultColumnName } from '@/lib/table-grid'
import { space, usePalette } from '@/lib/theme'
import { useZoomPref } from '@/lib/useZoomPref'
import { percent, stepZoom, zoomed, ZOOM_MAX, ZOOM_MIN } from '@/lib/zoom'

const ROW_H = 44
const LETTER_H = 22
const NUMBER_W = 48
// a sheet always looks like a sheet: empty rows are drawn under the data until there are this many
export const MIN_ROWS = 24

// A table as a real grid, like a spreadsheet: column letters (A, B, C…) over the names, a number for every row, empty
// rows under the data, and the summary row pinned at the bottom with a button to add one. It scrolls sideways when the
// columns are wider than the screen. Tapping a row opens it; tapping an empty row starts a new one. Pinch (or the
// buttons) makes the text, the columns and the rows bigger or smaller; the zoom is remembered.
export function TableGrid({
  table,
  rows,
  summary,
  currency,
  onOpen,
  onAdd,
  onSummary,
  onEnd,
  refreshing,
  onRefresh,
}: {
  table: EngineTable
  rows: EngineRow[]
  summary: EngineSummary | undefined
  currency: string
  onOpen: (row: EngineRow) => void
  // an empty row was tapped (left out when the person may not add rows)
  onAdd?: () => void
  // the summary row was tapped, or its add button (left out when the person may not change the design)
  onSummary?: () => void
  onEnd: () => void
  refreshing: boolean
  onRefresh: () => void
}) {
  const { t } = useTranslation()
  const p = usePalette()
  const [zoom, setZoom] = useZoomPref('grid-zoom')
  const fields = table.fields
  const numberW = zoomed(NUMBER_W, zoom)
  const rowH = zoomed(ROW_H, zoom)
  const letterH = zoomed(LETTER_H, zoom)
  const widthOf = (f: TableField) => zoomed(columnWidth(f), zoom)
  const width = numberW + fields.reduce((sum, f) => sum + widthOf(f), 0)
  const fontSize = Math.max(8, zoomed(13, zoom))
  const fillers = fillerRowCount(MIN_ROWS, rows.length, false)
  const summaryRows = summary?.rows ?? []

  const cell = (w: number, align: 'left' | 'right' | 'center', text: string, opts: { bold?: boolean; soft?: boolean } = {}) => (
    <View style={{ width: w, paddingHorizontal: 8, justifyContent: 'center' }}>
      <Text variant="small" numberOfLines={1} soft={opts.soft} style={{ textAlign: align, fontWeight: opts.bold ? '700' : '400', fontSize, lineHeight: fontSize * 1.45 }}>
        {text}
      </Text>
    </View>
  )
  const edge = { borderRightWidth: 1, borderRightColor: p.line }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space.sm, paddingHorizontal: space.lg }}>
        <Button kind="ghost" label="−" accessibilityLabel={t('zoom.out')} disabled={zoom <= ZOOM_MIN} onPress={() => setZoom(stepZoom(zoom, -1))} />
        <Text variant="label" soft accessibilityLabel={t('zoom.level', { percent: percent(zoom) })}>
          {percent(zoom)}
        </Text>
        <Button kind="ghost" label="+" accessibilityLabel={t('zoom.in')} disabled={zoom >= ZOOM_MAX} onPress={() => setZoom(stepZoom(zoom, 1))} />
      </View>
      <PinchZoom value={zoom} onChange={setZoom}>
        <ScrollView horizontal style={{ flex: 1 }} contentContainerStyle={{ minWidth: width }}>
          <View style={{ width, flex: 1 }}>
            {/* A, B, C … like a spreadsheet (the screen reader gets the names, not the letters) */}
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', height: letterH, backgroundColor: p.paper, borderBottomWidth: 1, borderBottomColor: p.line }}>
              <View style={{ width: numberW, ...edge }} />
              {fields.map((f, i) => (
                <View key={f.id} style={{ width: widthOf(f), alignItems: 'center', justifyContent: 'center', ...edge }}>
                  <Text variant="small" soft style={{ fontSize: Math.max(8, fontSize - 2) }}>
                    {columnLetter(i)}
                  </Text>
                </View>
              ))}
            </View>
            <View accessibilityRole="header" style={{ flexDirection: 'row', height: rowH, backgroundColor: p.stampSoft, borderBottomWidth: 2, borderBottomColor: p.line }}>
              {cell(numberW, 'center', '', { soft: true })}
              {fields.map((f) => (
                <View key={f.id} style={edge}>
                  {isDefaultColumnName(f.name) ? cell(widthOf(f), alignOf(f.type), t('tablex.nameHint'), { soft: true }) : cell(widthOf(f), alignOf(f.type), f.name, { bold: true })}
                </View>
              ))}
            </View>
            <View style={{ flex: 1 }}>
              <FlashList
                data={rows}
                keyExtractor={(row) => row.id}
                refreshing={refreshing}
                onRefresh={onRefresh}
                onEndReached={onEnd}
                onEndReachedThreshold={0.6}
                renderItem={({ item, index }) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`#${item.number}`}
                    onPress={() => onOpen(item)}
                    style={{ flexDirection: 'row', minHeight: rowH, alignItems: 'center', backgroundColor: index % 2 ? p.paper : p.card, borderBottomWidth: 1, borderBottomColor: p.line }}
                  >
                    {cell(numberW, 'center', String(item.number), { soft: true })}
                    {fields.map((f) => (
                      <View key={f.id}>{cell(widthOf(f), alignOf(f.type), cellText(f, item, currency))}</View>
                    ))}
                  </Pressable>
                )}
                ListFooterComponent={
                  <View>
                    {Array.from({ length: fillers }, (_, i) => (
                      <Pressable
                        key={`filler-${i}`}
                        accessibilityRole="none"
                        accessible={false}
                        importantForAccessibility="no"
                        disabled={!onAdd}
                        onPress={onAdd}
                        style={{ flexDirection: 'row', height: rowH, backgroundColor: p.card, borderBottomWidth: 1, borderBottomColor: p.line }}
                      >
                        <View style={{ width: numberW, alignItems: 'center', justifyContent: 'center', backgroundColor: p.paper, ...edge }}>
                          <Text variant="small" soft style={{ fontSize: Math.max(8, fontSize - 2), opacity: 0.7 }}>
                            {rows.length + i + 1}
                          </Text>
                        </View>
                        {fields.map((f) => (
                          <View key={f.id} style={{ width: widthOf(f), ...edge }} />
                        ))}
                      </Pressable>
                    ))}
                  </View>
                }
              />
            </View>
            {/* the summary row: always in view at the bottom, every cell is a way to change it */}
            <View style={{ borderTopWidth: 2, borderTopColor: p.line, backgroundColor: p.paper }}>
              {summaryRows.map((fn) => (
                <Pressable
                  key={fn.id}
                  accessibilityRole={onSummary ? 'button' : undefined}
                  accessibilityLabel={fn.label}
                  disabled={!onSummary}
                  onPress={onSummary}
                  style={{ flexDirection: 'row', minHeight: rowH, alignItems: 'center', backgroundColor: p.brassRow, borderBottomWidth: 1, borderBottomColor: p.brass }}
                >
                  <View style={{ width: numberW, alignItems: 'center' }}>
                    <Text color={p.stamp} style={{ fontSize: fontSize + 3 }}>
                      Σ
                    </Text>
                  </View>
                  {fields.map((f, i) => {
                    const c = fn.cells[f.id]
                    const text = i === 0 && !c ? fn.label : c ? (c.e ? c.e : valueText(f, c.v, currency)) : ''
                    return <View key={f.id}>{cell(widthOf(f), alignOf(f.type), text, { bold: true })}</View>
                  })}
                </Pressable>
              ))}
              <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: rowH, paddingHorizontal: space.sm }}>
                <Text variant="small" soft style={{ width: numberW }}>
                  {rows.length} {rows.length === 1 ? t('tables.row') : t('tables.rows')}
                </Text>
                {onSummary ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={(table.fnRows ?? []).length === 0 ? t('tablex.addSummary') : t('tablex.changeSummary')}
                    onPress={onSummary}
                    style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 8, borderWidth: 1, borderColor: p.stamp, backgroundColor: p.stampSoft }}
                  >
                    <Text variant="label" color={p.stamp}>
                      Σ {(table.fnRows ?? []).length === 0 ? t('tablex.addSummary') : t('tablex.changeSummary')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>
        </ScrollView>
      </PinchZoom>
    </View>
  )
}
