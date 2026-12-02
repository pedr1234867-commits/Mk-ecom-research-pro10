import { EnrichedProduct } from '../types';

export const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  PKR: 'Rs ',
  GBP: '£',
  EUR: '€',
  AED: 'AED ',
  CNY: '¥',
  CAD: 'CA$',
};

export function formatMoney(
  usdAmount: number | null | undefined,
  currency = 'USD',
  rates: Record<string, number> = { USD: 1 }
): string {
  if (usdAmount === null || usdAmount === undefined || Number.isNaN(usdAmount)) {
    return '—';
  }
  const rate = rates[currency] || 1;
  const converted = usdAmount * rate;
  const sym = CURRENCY_SYMBOLS[currency] || '$';
  const sign = converted < 0 ? '-' : '';
  const absVal = Math.abs(converted);

  if (currency === 'PKR') {
    return `${sign}${sym}${Math.round(absVal).toLocaleString()}`;
  }
  return `${sign}${sym}${absVal.toFixed(2)}`;
}

export function formatCompactMoney(
  usdAmount: number | null | undefined,
  currency = 'USD',
  rates: Record<string, number> = { USD: 1 }
): string {
  if (usdAmount === null || usdAmount === undefined || Number.isNaN(usdAmount)) {
    return '—';
  }
  const rate = rates[currency] || 1;
  const converted = usdAmount * rate;
  const sym = CURRENCY_SYMBOLS[currency] || '$';
  const sign = converted < 0 ? '-' : '';
  const absVal = Math.abs(converted);

  if (absVal >= 1_000_000) {
    return `${sign}${sym}${(absVal / 1_000_000).toFixed(2)}M`;
  }
  if (absVal >= 10_000) {
    return `${sign}${sym}${(absVal / 1_000).toFixed(1)}K`;
  }
  if (currency === 'PKR') {
    return `${sign}${sym}${Math.round(absVal).toLocaleString()}`;
  }
  return `${sign}${sym}${absVal.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function buildExportRows(products: EnrichedProduct[]) {
  const headers = [
    'Title',
    'Brand',
    'Platform',
    'Category',
    'ASIN',
    'Winning Score (/100)',
    'Saturation Level',
    'Selling Price (USD)',
    'Price Status',
    'Supplier Cost (USD)',
    'Supplier Status',
    'Landed Cost (USD)',
    'Total Fees (USD)',
    'Unit Net Profit (USD)',
    'Margin (%)',
    'ROI (%)',
    'Break-Even Price (USD)',
    'BSR',
    'Est. Monthly Sales (Units)',
    'Est. Monthly Revenue (USD)',
    'Est. Yearly Net Profit (USD)',
    'Authenticity Risk Level',
    'Risk Score',
    'Verdict',
    'Product URL',
    'Notes',
  ];

  const rows = products.map((p) => {
    const f = p.financials;
    const bsr = p.bsrDemand;
    const win = p.winning;
    return [
      p.title,
      p.brand || '',
      p.platform,
      f.categoryLabel || p.category || '',
      p.asin || '',
      win?.winningScore ?? '',
      win?.saturation?.label ?? '',
      f.inputs.sellingPrice.value ?? '',
      f.inputs.sellingPrice.status,
      f.inputs.supplierCost.value ?? '',
      f.inputs.supplierCost.status,
      f.inputs.landedUnitCost.value ?? '',
      f.active.totalFees.value ?? '',
      f.active.netProfit.value ?? '',
      f.active.marginPct.value ?? '',
      f.active.roiPct.value ?? '',
      f.active.breakEvenPrice.value ?? '',
      bsr?.bsr.value ?? '',
      bsr?.monthlyUnits.value ?? '',
      bsr?.monthlyRevenue.value ?? '',
      bsr?.yearlyProfit.value ?? '',
      p.authenticity.level,
      p.authenticity.riskScore,
      p.review.verdict,
      p.url || '',
      p.notes || '',
    ];
  });

  return { headers, rows };
}

export function exportProductsToCsv(products: EnrichedProduct[]): string {
  const { headers, rows } = buildExportRows(products);

  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  // Prepend UTF-8 BOM so Microsoft Excel preserves all characters cleanly
  return '\uFEFF' + [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\r\n');
}

export function exportProductsToExcel(products: EnrichedProduct[]): string {
  const { headers, rows } = buildExportRows(products);

  const xmlEscape = (val: unknown) =>
    String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const headerCells = headers
    .map((h) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${xmlEscape(h)}</Data></Cell>`)
    .join('');

  const bodyRows = rows
    .map((r) => {
      const cells = r
        .map((v) => {
          const isNum = typeof v === 'number' && Number.isFinite(v);
          return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${xmlEscape(v)}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Header">
      <Font ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0F172A" ss:Pattern="Solid"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="Saved Products">
    <Table>
      <Row>${headerCells}</Row>
      ${bodyRows}
    </Table>
  </Worksheet>
</Workbook>`;
}
