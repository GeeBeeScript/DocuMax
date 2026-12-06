import { demoSamples, money, ratePercent, type DemoKind, type ResolvedDocument } from "./samples";

/**
 * HTML for a demo sample document; the worker prints it to PDF (worker/processors/demo.ts). The wording is the
 * contract with the demo extraction model (lib/demo/model.ts): "Issue date …", "Due …", "Bill to: …" and the
 * "DocuMax demo sample …" marker.
 */

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function sampleDocumentHtml(kind: DemoKind, doc: ResolvedDocument): string {
  const { sample } = doc;
  const set = demoSamples(kind);
  const entity = sample.entity === null ? null : set.entities[sample.entity];
  const title = sample.documentType === "receipt" ? "Receipt" : "Invoice";
  const rows = doc.lines
    .map(
      (l) =>
        `<tr><td>${escape(l.description)}</td><td class="r">${escape(l.quantity)}</td>` +
        `<td class="r">${money(l.unit)}</td><td class="r">${money(l.amount)}</td></tr>`,
    )
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  body{font-family:Helvetica,Arial,sans-serif;color:#111;margin:0;padding:8px 4px;font-size:13px}
  h1{margin:0 0 4px;font-size:24px} h2{margin:28px 0 6px;font-size:18px}
  table{border-collapse:collapse;width:100%;margin-top:16px} th,td{padding:8px;border-bottom:1px solid #ddd;text-align:left}
  th{border-bottom:2px solid #111} .r{text-align:right} .totals{margin-top:20px;text-align:right;line-height:1.7}
  .muted{color:#666} .marker{margin-top:40px;color:#999;font-size:10px}
</style></head><body>
  <h1>${escape(sample.supplier.name)}</h1>
  <p class="muted">${escape(sample.supplier.address)}${sample.supplier.taxId ? ` · Tax ID ${escape(sample.supplier.taxId)}` : ""}</p>
  <h2>${title} ${escape(sample.number)}</h2>
  <p>Issue date ${doc.issueDate}${doc.dueDate ? ` · Due ${doc.dueDate}` : ""}</p>
  ${entity ? `<p>Bill to: ${escape(entity.clientName ?? set.orgName)} · ${escape(entity.name)}, ${escape(entity.address)}</p>` : ""}
  <table><tr><th>Description</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Amount (USD)</th></tr>${rows}</table>
  <div class="totals">Subtotal ${money(doc.subtotal)}<br>Tax ${ratePercent(sample.taxRateBp)}% ${money(doc.tax)}<br><b>Total due USD ${money(doc.printedTotal)}</b></div>
  <p class="marker">DocuMax demo sample ${sample.id} · fictional data</p>
</body></html>`;
}
