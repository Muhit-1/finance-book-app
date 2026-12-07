import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { formatDay, formatMoney } from '@/lib/format'
import { paymentRows, type PaymentDetails, type PreviewLine } from '@/lib/invoice-preview'
import { Text } from './ui'

const lines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

// the paper is always white with dark print, like the PDF, whatever the phone's theme
const INK = '#1a1a1a'
const SOFT = '#444444'
const FAINT = '#b3b9c6'

// The invoice as it will print (the layout of the PDF the server makes), redrawn on every key pressed. Everything is
// sized from the width of the page, so it is the same page on a small phone and on a tablet.
export function InvoicePreview({
  business,
  client,
  number,
  issueDate,
  dueDate,
  terms,
  items,
  subtotal,
  currency,
  payment,
}: {
  business: { name: string; logoUrl?: string | null; address?: string | null; contactEmail?: string | null; website?: string | null }
  client: { name: string; address: string } | null
  number: string
  issueDate: string
  dueDate: string
  terms: string
  items: PreviewLine[]
  subtotal: number
  currency: string
  payment: PaymentDetails
}) {
  const { t } = useTranslation()
  const [width, setWidth] = useState(0)
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)
  const pay = paymentRows(payment)
  // one unit is a hundredth of the page width: the text is 2.3 units, the margins 6
  const u = (width || 320) / 100
  // (the paper keeps the printed page's plain sans-serif, not the app's typeface: it must look like the PDF)
  const text = { fontFamily: 'sans-serif', color: INK, fontSize: Math.max(8, 2.6 * u), lineHeight: Math.max(11, 3.7 * u) }
  const soft = { ...text, color: SOFT }
  const day = (value: string) => (value ? formatDay(value) : '')
  const faint = (words: string) => <Text style={{ ...text, color: FAINT, fontStyle: 'italic' }}>{words}</Text>
  const shownLogo = business.logoUrl && /^data:image\/(png|jpe?g|webp|gif);base64,/.test(business.logoUrl) ? business.logoUrl : null

  return (
    <View onLayout={onLayout} accessibilityLabel={t('preview.label')} style={{ width: '100%', maxWidth: 640, alignSelf: 'center' }}>
      <View style={{ backgroundColor: '#ffffff', padding: 6 * u, minHeight: width * 1.2, borderRadius: 4, elevation: 3, shadowColor: '#0f2a4a', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 2 } }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2 * u }}>
          <View style={{ flex: 1 }}>
            {shownLogo ? <Image accessibilityIgnoresInvertColors source={{ uri: shownLogo }} resizeMode="contain" style={{ height: 11 * u, width: 34 * u, marginBottom: 1.6 * u }} /> : null}
            <Text style={{ ...text, fontWeight: '700', fontSize: 3 * u }}>{business.name}</Text>
            {lines(business.address ?? '').map((line) => (
              <Text key={line} style={soft}>{line}</Text>
            ))}
            {business.contactEmail ? <Text style={soft}>{business.contactEmail}</Text> : null}
            {business.website ? <Text style={soft}>{business.website}</Text> : null}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ ...text, fontSize: 6 * u, lineHeight: 7.5 * u, fontWeight: '300' }}>{t('preview.invoice')}</Text>
            {number ? <Text style={soft}># {number}</Text> : faint(t('preview.number'))}
            <Text style={{ ...text, fontWeight: '600', marginTop: 2.6 * u }}>{t('preview.balanceDue')}</Text>
            <Text style={{ ...text, fontWeight: '700', fontSize: 3.4 * u }}>{formatMoney(subtotal, currency)}</Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 5 * u, gap: 2 * u }}>
          <View style={{ flex: 1 }}>
            <Text style={soft}>{t('preview.billTo')}</Text>
            {client ? (
              <>
                <Text style={{ ...text, fontWeight: '700' }}>{client.name}</Text>
                {lines(client.address).map((line) => (
                  <Text key={line} style={soft}>{line}</Text>
                ))}
              </>
            ) : (
              faint(t('preview.chooseClient'))
            )}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            {[
              [t('preview.invoiceDate'), day(issueDate)],
              [t('preview.terms'), terms],
              [t('preview.dueDate'), day(dueDate)],
            ].map(([label, value]) => (
              <View key={label} style={{ flexDirection: 'row', gap: 1.5 * u }}>
                <Text style={soft}>{label}</Text>
                <Text style={text}>{value}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={{ marginTop: 4.2 * u }}>
          <View style={{ flexDirection: 'row', backgroundColor: '#2d2d2d', padding: 1.4 * u }}>
            <Text style={{ ...text, color: '#ffffff', fontWeight: '600', width: 5 * u }}>#</Text>
            <Text style={{ ...text, color: '#ffffff', fontWeight: '600', flex: 1 }}>{t('invoices.description')}</Text>
            <Text style={{ ...text, color: '#ffffff', fontWeight: '600', width: 9 * u, textAlign: 'right' }}>{t('preview.qty')}</Text>
            <Text style={{ ...text, color: '#ffffff', fontWeight: '600', width: 17 * u, textAlign: 'right' }}>{t('invoices.rate')}</Text>
            <Text style={{ ...text, color: '#ffffff', fontWeight: '600', width: 19 * u, textAlign: 'right' }}>{t('preview.amount')}</Text>
          </View>
          {items.length === 0 ? (
            <View style={{ padding: 1.4 * u }}>
              {faint(t('preview.addLine'))}
            </View>
          ) : null}
          {items.map((item, index) => (
            <View key={index} style={{ flexDirection: 'row', padding: 1.4 * u, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#e0e0e0' }}>
              <Text style={{ ...text, width: 5 * u }}>{index + 1}</Text>
              <View style={{ flex: 1 }}>{item.description ? <Text style={text}>{item.description}</Text> : faint(t('preview.item'))}</View>
              <Text style={{ ...text, width: 9 * u, textAlign: 'right' }}>{item.quantity}</Text>
              <Text style={{ ...text, width: 17 * u, textAlign: 'right' }}>{formatMoney(item.rate, currency)}</Text>
              <Text style={{ ...text, width: 19 * u, textAlign: 'right' }}>{formatMoney(item.amount, currency)}</Text>
            </View>
          ))}
        </View>

        <View style={{ marginTop: 1 * u }}>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', padding: 0.9 * u, gap: 3 * u }}>
            <Text style={text}>{t('preview.subTotal')}</Text>
            <Text style={{ ...text, width: 24 * u, textAlign: 'right' }}>{formatMoney(subtotal, currency)}</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', padding: 0.9 * u, gap: 3 * u, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#cccccc' }}>
            <Text style={{ ...text, fontWeight: '700' }}>{t('invoices.total')}</Text>
            <Text style={{ ...text, fontWeight: '700', width: 24 * u, textAlign: 'right' }}>{formatMoney(subtotal, currency)}</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', padding: 0.9 * u, gap: 3 * u, backgroundColor: '#f0f0f0' }}>
            <Text style={{ ...text, fontWeight: '700' }}>{t('preview.balanceDue')}</Text>
            <Text style={{ ...text, fontWeight: '700', width: 24 * u, textAlign: 'right' }}>{formatMoney(subtotal, currency)}</Text>
          </View>
        </View>

        <View style={{ marginTop: 5 * u }}>
          <Text style={text}>{t('preview.thanks')}</Text>
          {pay.length > 0 ? (
            <>
              <Text style={{ ...text, fontWeight: '700', marginTop: 2 * u }}>{t('preview.paymentDetails')}</Text>
              {pay.map((row) => (
                <Text key={row.label} style={{ ...text, color: '#333333' }}>
                  {row.label}: {row.value}
                </Text>
              ))}
            </>
          ) : null}
        </View>
      </View>
    </View>
  )
}
