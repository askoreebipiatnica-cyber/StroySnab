import * as XLSX from 'xlsx';

export type ExcelTargetField =
  | 'materialName'
  | 'unit'
  | 'quantity'
  | 'supplierName'
  | 'article'
  | 'note';

export interface ExcelColumnMapping {
  materialName: number; // -1 if unmapped
  unit: number;
  quantity: number;
  supplierName: number;
  article: number;
  note: number;
}

export interface ExcelColumnOption {
  index: number;
  letter: string;
  header: string;
  sample: string;
}

export interface ParsedExcelSheet {
  fileName: string;
  sheetName: string;
  headerRowIndex: number;
  columns: ExcelColumnOption[];
  rawRows: any[][];
  mapping: ExcelColumnMapping;
  confidence: {
    headerFound: boolean;
    materialNameDetected: boolean;
  };
}

export interface ImportedRequestRow {
  materialName: string;
  unit: string;
  quantity: number;
  supplierName: string;
  article: string;
  note: string;
}

interface SynonymRule {
  exact: string[];
  contains: string[];
}

const FIELD_RULES: Record<ExcelTargetField, SynonymRule> = {
  materialName: {
    exact: [
      'наименование материала',
      'наименование материалов',
      'наименование',
      'наименование тмц',
      'наименование товара',
      'наименование товаров',
      'наименование позиции',
      'наименование работ',
      'наименование работ и материалов',
      'наименование и техническая характеристика',
      'наименование оборудования',
      'наименование ресурса',
      'материал',
      'материалы',
      'название',
      'название материала',
      'номенклатура',
      'товар',
      'позиция',
      'оборудование',
      'ресурс',
      'изделие',
      'тмц',
      'material',
      'material name',
      'name',
      'item',
      'item name',
      'product',
      'description',
      'title',
    ],
    contains: [
      'наимен',
      'материал',
      'назван',
      'номенклат',
      'товар',
      'позиц',
      'тмц',
      'оборудован',
      'ресурс',
      'material',
      'item name',
      'product',
    ],
  },
  unit: {
    exact: [
      'ед изм',
      'ед. изм.',
      'ед.изм.',
      'ед.изм',
      'ед',
      'ед.',
      'единица измерения',
      'единицы измерения',
      'единица',
      'ед измерения',
      'ед. измерения',
      'изм',
      'unit',
      'units',
      'uom',
    ],
    contains: ['ед изм', 'ед.изм', 'единиц', 'измерен', 'unit', 'uom'],
  },
  quantity: {
    exact: [
      'кол-во',
      'кол во',
      'количество',
      'кол',
      'кол.',
      'к-во',
      'объем',
      'обьем',
      'заказ',
      'требуется',
      'qty',
      'quantity',
      'count',
      'amount',
    ],
    contains: ['кол-во', 'кол во', 'колич', 'к-во', 'объем', 'обьем', 'qty', 'quantity'],
  },
  supplierName: {
    exact: [
      'поставщик',
      'производитель',
      'контрагент',
      'бренд',
      'марка',
      'завод',
      'supplier',
      'vendor',
      'manufacturer',
      'brand',
    ],
    contains: ['поставщ', 'производ', 'контраг', 'бренд', 'supplier', 'vendor'],
  },
  article: {
    exact: [
      'артикул',
      'арт',
      'арт.',
      'код',
      'код товара',
      'код тмц',
      'код ресурса',
      'маркировка',
      'гост',
      'sku',
      'article',
      'code',
      'part number',
    ],
    contains: ['артикул', 'арт.', 'маркиров', 'код товар', 'код ресурс', 'sku', 'article'],
  },
  note: {
    exact: [
      'примечание',
      'примечания',
      'прим',
      'прим.',
      'комментарий',
      'комментарии',
      'доп инфо',
      'дополнительно',
      'note',
      'notes',
      'comment',
      'comments',
      'remarks',
    ],
    contains: ['примеч', 'коммент', 'note', 'comment', 'remark'],
  },
};

const SUMMARY_ROW_PREFIXES = [
  'итого',
  'итог',
  'всего',
  'total',
  'subtotal',
  'сумма',
  'составил',
  'утвердил',
  'согласовано',
  'подпись',
  'руководитель',
  'директор',
  'прораб',
];

function normalizeHeader(raw: unknown): string {
  return String(raw ?? '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'():;,/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function columnIndexToLetter(index: number): string {
  let n = index;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

function scoreHeaderForField(normHeader: string, field: ExcelTargetField): number {
  if (!normHeader) return 0;
  // Avoid matching plain index column ("№", "№ п/п") as anything else
  if (normHeader === '№' || normHeader === '№ п п' || normHeader === 'n' || normHeader === '#') {
    return 0;
  }

  const rule = FIELD_RULES[field];
  if (rule.exact.includes(normHeader)) {
    return 100;
  }

  // Exact match ignoring dots/hyphens
  const compact = normHeader.replace(/[.\-_]/g, ' ').replace(/\s+/g, ' ').trim();
  for (const exactPhrase of rule.exact) {
    const compactExact = exactPhrase.replace(/[.\-_]/g, ' ').replace(/\s+/g, ' ').trim();
    if (compact === compactExact) {
      return 95;
    }
  }

  // Substring match (prefer longer/more specific token)
  for (const token of rule.contains) {
    if (normHeader.includes(token) || compact.includes(token)) {
      // Prevent "код бюджета" or "шифр" from matching article unless clear
      if (field === 'article' && (normHeader.includes('бюджет') || normHeader.includes('шифр'))) {
        continue;
      }
      // Prevent "наименование поставщика" from matching materialName
      if (field === 'materialName' && normHeader.includes('поставщ')) {
        continue;
      }
      // Prevent "примечание к поставщику" from overriding supplier
      if (field === 'supplierName' && normHeader.includes('примеч')) {
        continue;
      }
      return 70;
    }
  }

  return 0;
}

function matchColumnsForRow(row: any[]): { mapping: ExcelColumnMapping; matchedCount: number; totalScore: number } {
  const fields: ExcelTargetField[] = [
    'materialName',
    'unit',
    'quantity',
    'supplierName',
    'article',
    'note',
  ];

  const mapping: ExcelColumnMapping = {
    materialName: -1,
    unit: -1,
    quantity: -1,
    supplierName: -1,
    article: -1,
    note: -1,
  };

  // Build candidate (field, colIndex, score) tuples and assign greedily by highest score
  const candidates: Array<{ field: ExcelTargetField; colIndex: number; score: number }> = [];
  for (let colIdx = 0; colIdx < row.length; colIdx++) {
    const norm = normalizeHeader(row[colIdx]);
    if (!norm) continue;
    for (const field of fields) {
      const score = scoreHeaderForField(norm, field);
      if (score > 0) {
        candidates.push({ field, colIndex: colIdx, score });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.colIndex - b.colIndex);

  const usedCols = new Set<number>();
  let matchedCount = 0;
  let totalScore = 0;

  for (const cand of candidates) {
    if (mapping[cand.field] !== -1) continue;
    if (usedCols.has(cand.colIndex)) continue;
    mapping[cand.field] = cand.colIndex;
    usedCols.add(cand.colIndex);
    matchedCount++;
    totalScore += cand.score;
  }

  return { mapping, matchedCount, totalScore };
}

export function cleanImportedText(raw: unknown): string {
  const str = String(raw ?? '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Strip spreadsheet formula prefixes if present
  if (/^[=+]/.test(str)) {
    return str.replace(/^[=+]+/, '').trim();
  }
  return str;
}

export function parseImportedQuantity(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : 0;
  }
  const str = String(raw ?? '')
    .replace(/\u00A0/g, ' ')
    .trim();
  if (!str) return 0;

  // Handle "1 250,5" or "12,5 шт"
  const cleaned = str
    .replace(/\s+/g, '')
    .replace(',', '.');
  const match = cleaned.match(/-?\d+(\.\d+)?/);
  if (!match) return 0;
  const num = parseFloat(match[0]);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function isRowEmpty(row: any[]): boolean {
  return !row || row.every((cell) => cleanImportedText(cell) === '');
}

function isSummaryOrNoiseRow(row: any[], materialText: string): boolean {
  const normMat = normalizeHeader(materialText);
  if (normMat && SUMMARY_ROW_PREFIXES.some((prefix) => normMat === prefix || normMat.startsWith(prefix + ' '))) {
    return true;
  }
  // Check first cell as well (e.g. "Итого:" in column A)
  const firstNorm = normalizeHeader(row[0]);
  if (firstNorm && SUMMARY_ROW_PREFIXES.some((prefix) => firstNorm === prefix || firstNorm.startsWith(prefix + ' '))) {
    return true;
  }
  return false;
}

export function parseExcelWorkbook(buffer: ArrayBuffer, fileName: string): ParsedExcelSheet {
  const wb = XLSX.read(buffer, { type: 'array' });
  if (!wb.SheetNames || wb.SheetNames.length === 0) {
    throw new Error('Файл Excel не содержит листов');
  }

  // Pick the first non-empty sheet
  let chosenSheetName = wb.SheetNames[0];
  let matrix: any[][] = [];

  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json<any[]>(ws, {
      header: 1,
      defval: '',
      raw: true,
    });
    if (rows.some((r) => !isRowEmpty(r))) {
      chosenSheetName = name;
      matrix = rows;
      break;
    }
  }

  if (matrix.length === 0) {
    throw new Error('Выбранный файл Excel пуст');
  }

  // Scan first 15 non-empty rows to find the true table header row
  let bestHeaderIdx = -1;
  let bestMatchedCount = 0;
  let bestScore = 0;
  let bestMapping: ExcelColumnMapping = {
    materialName: -1,
    unit: -1,
    quantity: -1,
    supplierName: -1,
    article: -1,
    note: -1,
  };

  let scannedNonEmpty = 0;
  let firstNonEmptyIdx = -1;

  for (let r = 0; r < matrix.length && scannedNonEmpty < 15; r++) {
    const row = matrix[r];
    if (isRowEmpty(row)) continue;
    if (firstNonEmptyIdx === -1) firstNonEmptyIdx = r;
    scannedNonEmpty++;

    const { mapping, matchedCount, totalScore } = matchColumnsForRow(row);
    if (
      matchedCount > bestMatchedCount ||
      (matchedCount === bestMatchedCount && totalScore > bestScore)
    ) {
      bestMatchedCount = matchedCount;
      bestScore = totalScore;
      bestHeaderIdx = r;
      bestMapping = mapping;
    }
  }

  const headerFound = bestMatchedCount >= 1 && bestHeaderIdx !== -1;
  const headerRowIndex = headerFound ? bestHeaderIdx : Math.max(0, firstNonEmptyIdx);
  const headerRow = matrix[headerRowIndex] || [];
  const dataRows = matrix.slice(headerRowIndex + 1).filter((r) => !isRowEmpty(r));

  // Determine widest column count across header + first 20 data rows
  let colCount = headerRow.length;
  for (let i = 0; i < Math.min(20, dataRows.length); i++) {
    if (dataRows[i].length > colCount) {
      colCount = dataRows[i].length;
    }
  }

  const columns: ExcelColumnOption[] = [];
  for (let c = 0; c < colCount; c++) {
    const headerText = cleanImportedText(headerRow[c]);
    let sample = '';
    for (let r = 0; r < Math.min(10, dataRows.length); r++) {
      const val = cleanImportedText(dataRows[r]?.[c]);
      if (val) {
        sample = val;
        break;
      }
    }
    if (!headerText && !sample) continue;
    columns.push({
      index: c,
      letter: columnIndexToLetter(c),
      header: headerText || `Колонка ${columnIndexToLetter(c)}`,
      sample,
    });
  }

  return {
    fileName,
    sheetName: chosenSheetName,
    headerRowIndex,
    columns,
    rawRows: dataRows,
    mapping: bestMapping,
    confidence: {
      headerFound,
      materialNameDetected: bestMapping.materialName !== -1,
    },
  };
}

export function buildImportedRows(
  sheet: ParsedExcelSheet,
  mapping: ExcelColumnMapping
): ImportedRequestRow[] {
  const result: ImportedRequestRow[] = [];
  const headerRowNormMat =
    mapping.materialName >= 0
      ? normalizeHeader(sheet.columns.find((c) => c.index === mapping.materialName)?.header)
      : '';

  for (const row of sheet.rawRows) {
    if (isRowEmpty(row)) continue;

    const materialName =
      mapping.materialName >= 0 ? cleanImportedText(row[mapping.materialName]) : '';
    const unitRaw = mapping.unit >= 0 ? cleanImportedText(row[mapping.unit]) : '';
    const quantity =
      mapping.quantity >= 0 ? parseImportedQuantity(row[mapping.quantity]) : 0;
    const supplierName =
      mapping.supplierName >= 0 ? cleanImportedText(row[mapping.supplierName]) : '';
    const article = mapping.article >= 0 ? cleanImportedText(row[mapping.article]) : '';
    const note = mapping.note >= 0 ? cleanImportedText(row[mapping.note]) : '';

    // Skip repeated header row inside the table body
    if (headerRowNormMat && normalizeHeader(materialName) === headerRowNormMat && quantity === 0) {
      continue;
    }

    // Skip summary rows ("Итого", "Всего", signature lines)
    if (isSummaryOrNoiseRow(row, materialName)) {
      continue;
    }

    // Require at least a material name OR meaningful quantity/note
    if (!materialName && quantity === 0 && !note && !article) {
      continue;
    }

    // Skip pure section title rows where materialName is empty
    if (!materialName) {
      continue;
    }

    result.push({
      materialName,
      unit: unitRaw || 'шт',
      quantity,
      supplierName,
      article,
      note,
    });
  }

  return result;
}

/**
 * Estimates a generous Excel row height (in pt) for wrapped text so that
 * Cyrillic text is never clipped in Excel, LibreOffice, or Google Sheets.
 */
function estimateWrappedRowHeight(
  cells: Array<{ text: string; colWidth: number }>,
  lineHeight = 16,
  minHeight = 26,
  verticalPadding = 10
): number {
  let maxLines = 1;
  for (const cell of cells) {
    const raw = String(cell.text ?? '');
    if (!raw) continue;
    // Cyrillic characters are slightly wider than Latin averages; keep safe margin
    const effectiveCharsPerLine = Math.max(8, Math.floor(cell.colWidth * 0.82));
    const paragraphs = raw.split(/\r?\n/);
    let totalLines = 0;
    for (const p of paragraphs) {
      totalLines += Math.max(1, Math.ceil(p.length / effectiveCharsPerLine));
    }
    if (totalLines > maxLines) {
      maxLines = totalLines;
    }
  }
  return Math.max(minHeight, maxLines * lineHeight + verticalPadding);
}

/**
 * Builds a finished, print-ready Excel request template (.xlsx) ArrayBuffer
 * with explicit grid borders, header styling, text wrapping, generous row heights,
 * pre-bordered blank entry rows, and unit dropdown hints.
 */
export async function buildRequestTemplateBuffer(): Promise<ArrayBuffer> {
  const ExcelJSModule = await import('exceljs');
  const ExcelJS: any = (ExcelJSModule as any).default ?? ExcelJSModule;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Снаб-Эксперт';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Заявка', {
    views: [{ state: 'frozen', ySplit: 3, showGridLines: true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '1:3',
    },
  });

  const colDefs = [
    { key: 'index', width: 7 },
    { key: 'materialName', width: 48 },
    { key: 'unit', width: 13 },
    { key: 'quantity', width: 13 },
    { key: 'supplierName', width: 24 },
    { key: 'article', width: 18 },
    { key: 'note', width: 34 },
  ];
  sheet.columns = colDefs;

  const colCount = colDefs.length;

  // Row 1: Document Title Banner
  sheet.mergeCells(1, 1, 1, colCount);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = 'ЗАЯВКА НА ПОСТАВКУ МАТЕРИАЛОВ И ТМЦ';
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  sheet.getRow(1).height = 30;

  // Row 2: Helpful subtitle / hint
  sheet.mergeCells(2, 1, 2, colCount);
  const subtitleCell = sheet.getCell(2, 1);
  subtitleCell.value =
    'Заполните позиции ниже. Строки 1–2 приведены для примера — их можно удалить или заменить на свои материалы.';
  subtitleCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
  subtitleCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  subtitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  sheet.getRow(2).height = 24;

  // Borders for title banner
  for (let c = 1; c <= colCount; c++) {
    sheet.getCell(1, c).border = {
      top: { style: 'medium', color: { argb: 'FF334155' } },
      left: c === 1 ? { style: 'medium', color: { argb: 'FF334155' } } : undefined,
      right: c === colCount ? { style: 'medium', color: { argb: 'FF334155' } } : undefined,
    };
    sheet.getCell(2, c).border = {
      bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
      left: c === 1 ? { style: 'medium', color: { argb: 'FF334155' } } : undefined,
      right: c === colCount ? { style: 'medium', color: { argb: 'FF334155' } } : undefined,
    };
  }

  // Row 3: Table Header Row
  const headers = [
    '№',
    'Наименование материала',
    'Ед. изм.',
    'Кол-во',
    'Поставщик',
    'Артикул',
    'Примечание',
  ];
  const headerRow = sheet.getRow(3);
  headerRow.values = headers;
  headerRow.height = 34;

  for (let c = 1; c <= colCount; c++) {
    const cell = headerRow.getCell(c);
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: c === 1 || c === 3 || c === 4 ? 'center' : 'left',
      wrapText: true,
    };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF0F172A' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      left: { style: c === 1 ? 'medium' : 'thin', color: { argb: c === 1 ? 'FF0F172A' : 'FF475569' } },
      right: {
        style: c === colCount ? 'medium' : 'thin',
        color: { argb: c === colCount ? 'FF0F172A' : 'FF475569' },
      },
    };
  }

  // Rows 4-5: Demo example rows (fully visible with wrapText + calculated height)
  const demoRows: Array<[number, string, string, number, string, string, string]> = [
    [
      1,
      'Арматура рифленая А500С d12 мм, длина 11,7 м (пример — замените на свою позицию)',
      'т',
      5.5,
      'МеталлСервис',
      'ARM-A500C-12',
      'Разгрузка краном на объекте до 17:00, пропуск оформить заранее',
    ],
    [
      2,
      'Кабель силовой медный ВВГнг(А)-LS 3х2,5 ГОСТ (пример — можно удалить)',
      'м',
      250,
      'ЭлектроСнаб',
      'VVG-LS-3x2.5',
      'Поставка в бухтах по 100 м, приложить сертификат качества',
    ],
  ];

  const totalDataRows = 25; // Pre-formatted bordered rows 1..25 (Excel rows 4..28)
  const firstDataRowNum = 4;
  const lastDataRowNum = firstDataRowNum + totalDataRows - 1;

  for (let i = 0; i < totalDataRows; i++) {
    const excelRowNum = firstDataRowNum + i;
    const row = sheet.getRow(excelRowNum);
    const demo = demoRows[i];
    const isDemo = Boolean(demo);

    if (demo) {
      row.values = demo;
      row.height = estimateWrappedRowHeight(
        demo.map((val, idx) => ({ text: String(val ?? ''), colWidth: colDefs[idx].width })),
        17,
        36,
        12
      );
    } else {
      row.values = [i + 1, '', '', null, '', '', ''];
      row.height = 26;
    }

    const isLastRow = excelRowNum === lastDataRowNum;
    const zebraFill = isDemo
      ? 'FFF0F9FF' // Subtle light sky tint for demo examples
      : i % 2 === 1
      ? 'FFFAFAFC' // Very subtle zebra tint for readability
      : 'FFFFFFFF';

    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c);
      cell.font = {
        name: 'Calibri',
        size: 10.5,
        italic: isDemo && (c === 2 || c === 7),
        color: { argb: isDemo ? 'FF334155' : 'FF0F172A' },
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraFill } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 1 || c === 3 ? 'center' : c === 4 ? 'right' : 'left',
        wrapText: true,
      };
      if (c === 4) {
        cell.numFmt = '#,##0.##';
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF94A3B8' } },
        bottom: {
          style: isLastRow ? 'medium' : 'thin',
          color: { argb: isLastRow ? 'FF334155' : 'FF94A3B8' },
        },
        left: {
          style: c === 1 ? 'medium' : 'thin',
          color: { argb: c === 1 ? 'FF334155' : 'FF94A3B8' },
        },
        right: {
          style: c === colCount ? 'medium' : 'thin',
          color: { argb: c === colCount ? 'FF334155' : 'FF94A3B8' },
        },
      };
    }

    // Add gentle Excel dropdown validation for unit column (non-blocking so custom units still work)
    row.getCell(3).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"шт,м,пог.м,м2,м3,кг,т,л,упак,рул,компл,поддон"'],
      showErrorMessage: false,
    };
  }

  // Sheet 2: Styled Guide Sheet ("Инструкция")
  const guideSheet = workbook.addWorksheet('Инструкция', {
    views: [{ showGridLines: true }],
  });
  guideSheet.columns = [
    { key: 'step', width: 8 },
    { key: 'text', width: 86 },
  ];

  guideSheet.mergeCells(1, 1, 1, 2);
  const guideTitle = guideSheet.getCell(1, 1);
  guideTitle.value = 'ПАМЯТКА ПО ЗАПОЛНЕНИЮ ШАБЛОНА ЗАЯВКИ';
  guideTitle.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  guideTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  guideTitle.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
  guideSheet.getRow(1).height = 32;

  const guideSteps: Array<[string, string]> = [
    [
      '1',
      'Заполняйте позиции на первом листе «Заявка». Строки-примеры (№ 1 и № 2, выделенные голубым фоном) можно удалить или заменить на ваши материалы.',
    ],
    [
      '2',
      'Обязательная колонка — «Наименование материала». Пустые строки без наименования при загрузке в систему автоматически пропускаются.',
    ],
    [
      '3',
      'В колонке «Ед. изм.» доступен выпадающий список (шт, м, пог.м, м2, м3, кг, т, л, упак, рул, компл, поддон), но при необходимости можно ввести свою единицу вручную.',
    ],
    [
      '4',
      'Количество указывайте числом — подходят и целые, и дробные значения (например: 12,5 или 250).',
    ],
    [
      '5',
      'Если позиций больше 25 — просто продолжайте заполнять строки ниже, система считает весь лист автоматически.',
    ],
    [
      '6',
      'Для загрузки файла откройте «Новая заявка» в системе и нажмите иконку «Импорт из Excel» в правом верхнем углу формы.',
    ],
  ];

  guideSteps.forEach(([num, text], idx) => {
    const rNum = idx + 2;
    const r = guideSheet.getRow(rNum);
    r.values = [num, text];
    r.height = estimateWrappedRowHeight(
      [
        { text: num, colWidth: 8 },
        { text, colWidth: 86 },
      ],
      17,
      30,
      12
    );

    const isLast = idx === guideSteps.length - 1;
    for (let c = 1; c <= 2; c++) {
      const cell = r.getCell(c);
      cell.font = {
        name: 'Calibri',
        size: 10.5,
        bold: c === 1,
        color: { argb: 'FF0F172A' },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 1 ? 'center' : 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF94A3B8' } },
        bottom: {
          style: isLast ? 'medium' : 'thin',
          color: { argb: isLast ? 'FF334155' : 'FF94A3B8' },
        },
        left: { style: c === 1 ? 'medium' : 'thin', color: { argb: c === 1 ? 'FF334155' : 'FF94A3B8' } },
        right: { style: c === 2 ? 'medium' : 'thin', color: { argb: c === 2 ? 'FF334155' : 'FF94A3B8' } },
      };
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return buffer instanceof ArrayBuffer
    ? buffer
    : buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
}

/**
 * Generates and downloads a finished, styled Excel request template (.xlsx)
 * that is guaranteed to be 100% auto-recognized by parseExcelWorkbook().
 */
export async function downloadRequestTemplate(): Promise<void> {
  const buffer = await buildRequestTemplateBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Шаблон_заявки.xlsx';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}


