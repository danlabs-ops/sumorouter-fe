/**
 * Invoices for paid orders, built in the browser and handed to the print
 * dialog, where "Save as PDF" downloads them. Nothing leaves the page.
 */

export interface InvoiceData {
  number: string
  /** When it was paid (ISO). */
  date: string
  billedTo: { name: string; email: string }
  seller: { name: string; url: string }
  item: { title: string; detail?: string }
  /** The item's own amount, when a fee comes on top of it; else the total. */
  itemAmount?: string
  /** A payment channel's processing fee, as its own line. */
  fee?: { label: string; amount: string }
  /** The total paid. */
  amount: string
  method: string
}

export interface InvoiceLabels {
  title: string
  number: string
  date: string
  billedTo: string
  description: string
  amount: string
  total: string
  method: string
  paid: string
  footer: string
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function invoiceHtml(d: InvoiceData, l: InvoiceLabels, lang: string) {
  const date = new Date(d.date).toLocaleString(lang, { dateStyle: 'long', timeStyle: 'short' })
  const host = d.seller.url.replace(/^https?:\/\//, '').replace(/\/$/, '')
  return `<!doctype html>
<html lang="${esc(lang)}"><head><meta charset="utf-8">
<title>${esc(`${l.title} ${d.number}`)}</title>
<style>
  /* The page margin is zero on purpose: the print dialog's "Margins" choice can override @page, which left the text at the paper's edge,
     and a zero margin also keeps the browser's own header and footer (date, title, address) off the page. The room comes from the padding. */
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { font: 13px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #111; margin: 0; padding: 18mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111; padding-bottom: 16px; }
  .brand { font-size: 20px; font-weight: 700; }
  .muted { color: #666; }
  h1 { margin: 0; font-size: 26px; letter-spacing: .08em; text-align: right; }
  .paid { display: inline-block; margin-top: 6px; padding: 2px 10px; border: 1.5px solid #15803d; color: #15803d; border-radius: 4px; font-weight: 700; font-size: 12px; letter-spacing: .1em; }
  .meta { display: flex; justify-content: space-between; gap: 24px; margin: 24px 0; }
  .label { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #666; margin-bottom: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #666; border-bottom: 1px solid #ccc; padding: 8px 0; }
  td { padding: 12px 0; border-bottom: 1px solid #eee; vertical-align: top; }
  .r { text-align: right; }
  .total td { border-bottom: none; border-top: 2px solid #111; font-weight: 700; font-size: 15px; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  footer { margin-top: 40px; font-size: 11px; color: #666; }
</style></head>
<body>
  <div class="top">
    <div><div class="brand">${esc(d.seller.name)}</div><div class="muted">${esc(host)}</div></div>
    <div style="text-align:right"><h1>${esc(l.title.toUpperCase())}</h1><span class="paid">${esc(l.paid.toUpperCase())}</span></div>
  </div>
  <div class="meta">
    <div>
      <div class="label">${esc(l.billedTo)}</div>
      ${d.billedTo.name ? `<div><strong>${esc(d.billedTo.name)}</strong></div>` : ''}
      <div>${esc(d.billedTo.email)}</div>
    </div>
    <div class="r">
      <div class="label">${esc(l.number)}</div><div class="mono">${esc(d.number)}</div>
      <div class="label" style="margin-top:8px">${esc(l.date)}</div><div>${esc(date)}</div>
      <div class="label" style="margin-top:8px">${esc(l.method)}</div><div>${esc(d.method)}</div>
    </div>
  </div>
  <table>
    <thead><tr><th>${esc(l.description)}</th><th class="r">${esc(l.amount)}</th></tr></thead>
    <tbody>
      <tr><td><div>${esc(d.item.title)}</div>${d.item.detail ? `<div class="muted">${esc(d.item.detail)}</div>` : ''}</td><td class="r mono">${esc(d.itemAmount ?? d.amount)}</td></tr>
      ${d.fee ? `<tr><td>${esc(d.fee.label)}</td><td class="r mono">${esc(d.fee.amount)}</td></tr>` : ''}
      <tr class="total"><td>${esc(l.total)}</td><td class="r mono">${esc(d.amount)}</td></tr>
    </tbody>
  </table>
  <footer>${esc(l.footer)}</footer>
</body></html>`
}

/** Opens the print dialog on the invoice; its title becomes the suggested PDF file name. */
export function printInvoice(html: string) {
  document.getElementById(FRAME_ID)?.remove()
  const frame = document.createElement('iframe')
  frame.id = FRAME_ID
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  document.body.appendChild(frame)
  const win = frame.contentWindow
  const doc = frame.contentDocument
  if (!win || !doc) {
    frame.remove()
    return
  }
  doc.open()
  doc.write(html)
  doc.close()
  // The browser takes the PDF name from the top document's title, so borrow it while printing.
  const prevTitle = document.title
  document.title = doc.title
  // The frame stays until the next invoice: removing it while the dialog is open can cancel it.
  setTimeout(() => {
    win.focus()
    try {
      win.print() // blocks until the dialog closes
    } finally {
      document.title = prevTitle
    }
  }, 50)
}

const FRAME_ID = 'invoice-print-frame'
