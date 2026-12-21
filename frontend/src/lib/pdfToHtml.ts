/**
 * Utilities for non-technical template editing:
 * 1. Extract structured HTML (headings, paragraphs, lists, tables, bold/italic) from an uploaded PDF.
 * 2. Sanitize & normalize HTML from the visual editor or pasted Word/Docs text for html-to-pdfmake.
 * 3. Provide plain-English labels & sample values for template placeholders.
 */

export interface PlaceholderMeta {
  key: string;
  label: string;
  sample: string;
}

/** Keep keys in sync with TEMPLATE_PLACEHOLDERS in server/src/services/agreement.service.ts. */
export const PLACEHOLDER_INFO: PlaceholderMeta[] = [
  { key: 'customerName', label: 'Customer name', sample: 'Rahul Verma' },
  { key: 'customerPhone', label: 'Mobile number', sample: '+91 98765 43210' },
  { key: 'customerEmail', label: 'Email', sample: 'rahul.verma@example.com' },
  { key: 'passportNumber', label: 'Passport / ID', sample: 'Z1234567' },
  { key: 'place', label: 'Place', sample: 'Bengaluru' },
  { key: 'packageType', label: 'Package / Service', sample: 'Visa' },
  { key: 'destination', label: 'Destination', sample: 'Canada' },
  { key: 'price', label: 'Price', sample: '25,000.00' },
  { key: 'currency', label: 'Currency', sample: 'INR' },
  { key: 'date', label: 'Date', sample: '21 December 2026' },
  { key: 'notes', label: 'Notes', sample: 'Standard processing' },
  { key: 'agreementId', label: 'Agreement ID', sample: 'SAMPLE-001' },
  { key: 'businessName', label: 'Business name', sample: 'Zoltan Global' },
  { key: 'issuedBy', label: 'Issued by', sample: 'Admin Staff' },
];

export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

export function fillSamplePlaceholders(html: string): string {
  const samples = new Map(PLACEHOLDER_INFO.map((p) => [p.key, p.sample]));
  return html.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => {
    const val = samples.get(key);
    return val !== undefined ? escapeHtml(val) : match;
  });
}

export function stripHtmlForCheck(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface PdfExtractResult {
  html: string;
  pageCount: number;
  emptyPages: number[];
  warnings: string[];
}

export interface RawTextChunk {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  pageWidth: number;
}

interface LineSpan {
  text: string;
  x: number;
  endX: number;
  bold: boolean;
  italic: boolean;
  fontSize: number;
}

interface TextLine {
  y: number;
  pageWidth: number;
  x: number;
  endX: number;
  height: number;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  text: string;
  spans: LineSpan[];
  /** Segments separated by wide horizontal gaps (possible table columns). */
  columns: { x: number; html: string; text: string }[];
}

const FONT_BOLD_RE = /bold|black|heavy|semibold|demi|extrabold|medi(?:um)?|[-_]bd\b|[-_]bx\b/i;
const FONT_ITALIC_RE = /italic|oblique|slanted|[-_]it\b/i;
const FOOTER_RE =
  /^(?:page\s+\d+(?:\s+of\s+\d+)?|electronically\s+signed\s+.+|.*\s·\s(?:agreement|satisfaction\s+letter)\s+\S+)$/i;
const BULLET_RE = /^[•●◦▪‣■□◆◇▸▹*–—-]\s+(.+)$/;
const OL_RE = /^(?:\((\d{1,3})\)|(\d{1,3})[.)])\s+(.+)$/;
const SUBCLAUSE_RE = /^\d+\.\d+(?:\.\d+)*\s+/;

function isBoldFont(name: string): boolean {
  return FONT_BOLD_RE.test(name);
}

function isItalicFont(name: string): boolean {
  return FONT_ITALIC_RE.test(name);
}

function renderSpanHtml(text: string, bold: boolean, italic: boolean): string {
  const escaped = escapeHtml(text);
  if (bold && italic) return `<strong><em>${escaped}</em></strong>`;
  if (bold) return `<strong>${escaped}</strong>`;
  if (italic) return `<em>${escaped}</em>`;
  return escaped;
}

function mergeFormattedRuns(runs: { text: string; bold: boolean; italic: boolean }[]): string {
  const merged: { text: string; bold: boolean; italic: boolean }[] = [];
  for (const r of runs) {
    if (!r.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.bold === r.bold && prev.italic === r.italic) {
      prev.text += r.text;
    } else if (prev && !r.text.trim()) {
      // Keep whitespace attached to the previous style to avoid stray <strong> </strong> tags.
      prev.text += r.text;
    } else {
      merged.push({ ...r });
    }
  }
  return merged
    .map((r) => {
      const lead = r.text.match(/^\s*/)?.[0] ?? '';
      const trail = r.text.match(/\s*$/)?.[0] ?? '';
      const core = r.text.trim();
      if (!core) return r.text;
      return `${lead}${renderSpanHtml(core, r.bold, r.italic)}${trail}`;
    })
    .join('')
    .trim();
}

function groupChunksIntoLines(chunks: RawTextChunk[]): TextLine[] {
  const usable = chunks.filter((c) => c.text.length > 0 && (c.text.trim().length > 0 || c.width > 0));
  if (usable.length === 0) return [];

  // Sort top-to-bottom (higher y first in PDF coordinates), then left-to-right.
  const sorted = [...usable].sort((a, b) => {
    const tol = Math.max(2, Math.min(a.fontSize, b.fontSize) * 0.45);
    if (Math.abs(a.y - b.y) > tol) return b.y - a.y;
    return a.x - b.x;
  });

  const groups: RawTextChunk[][] = [];
  for (const chunk of sorted) {
    const lastGroup = groups[groups.length - 1];
    const ref = lastGroup?.[0];
    if (lastGroup && ref) {
      const tol = Math.max(2.5, Math.min(ref.fontSize, chunk.fontSize) * 0.45);
      if (Math.abs(ref.y - chunk.y) <= tol) {
        lastGroup.push(chunk);
        continue;
      }
    }
    groups.push([chunk]);
  }

  const lines: TextLine[] = [];
  for (const group of groups) {
    group.sort((a, b) => a.x - b.x);
    const first = group[0]!;
    const maxFont = Math.max(...group.map((g) => g.fontSize));
    const spaceThreshold = Math.max(1.5, maxFont * 0.22);
    const columnThreshold = Math.max(18, maxFont * 2.2);

    const spans: LineSpan[] = [];
    const colBuckets: LineSpan[][] = [[]];
    let prevEnd = first.x;

    for (const item of group) {
      const trimmed = item.text;
      if (!trimmed) continue;
      const gap = item.x - prevEnd;
      const startNewCol =
        colBuckets[colBuckets.length - 1]!.length > 0 &&
        trimmed.trim().length > 0 &&
        gap > columnThreshold;

      if (startNewCol) {
        colBuckets.push([]);
      } else if (
        spans.length > 0 &&
        gap > spaceThreshold &&
        !spans[spans.length - 1]!.text.endsWith(' ') &&
        !trimmed.startsWith(' ')
      ) {
        const last = spans[spans.length - 1]!;
        last.text += ' ';
        const lastCol = colBuckets[colBuckets.length - 1]!;
        if (lastCol.length > 0) lastCol[lastCol.length - 1]!.text += ' ';
      }

      const span: LineSpan = {
        text: trimmed,
        x: item.x,
        endX: item.x + Math.max(0, item.width),
        bold: item.bold,
        italic: item.italic,
        fontSize: item.fontSize,
      };
      spans.push(span);
      colBuckets[colBuckets.length - 1]!.push({ ...span });
      prevEnd = Math.max(prevEnd, span.endX);
    }

    const fullText = spans
      .map((s) => s.text)
      .join('')
      .replace(/[ \t]+/g, ' ')
      .trim();
    if (!fullText) continue;

    // Weight font size and bold/italic by non-whitespace character count.
    let totalChars = 0;
    let boldChars = 0;
    let italicChars = 0;
    let sizeSum = 0;
    for (const s of spans) {
      const n = s.text.replace(/\s+/g, '').length;
      if (n === 0) continue;
      totalChars += n;
      if (s.bold) boldChars += n;
      if (s.italic) italicChars += n;
      sizeSum += s.fontSize * n;
    }

    const columns = colBuckets
      .map((bucket) => ({
        x: bucket[0]?.x ?? 0,
        text: bucket
          .map((s) => s.text)
          .join('')
          .replace(/[ \t]+/g, ' ')
          .trim(),
        html: mergeFormattedRuns(bucket),
      }))
      .filter((c) => c.text.length > 0);

    lines.push({
      y: first.y,
      pageWidth: first.pageWidth,
      x: first.x,
      endX: prevEnd,
      height: Math.max(...group.map((g) => g.height || g.fontSize)),
      fontSize: totalChars > 0 ? sizeSum / totalChars : maxFont,
      bold: totalChars > 0 && boldChars / totalChars >= 0.75,
      italic: totalChars > 0 && italicChars / totalChars >= 0.75,
      text: fullText,
      spans,
      columns,
    });
  }

  return lines;
}

function detectBodyFontSize(pages: TextLine[][]): number {
  const counts = new Map<number, number>();
  for (const lines of pages) {
    for (const line of lines) {
      const bucket = Math.round(line.fontSize * 2) / 2;
      if (bucket <= 0) continue;
      counts.set(bucket, (counts.get(bucket) ?? 0) + line.text.length);
    }
  }
  let best = 10.5;
  let bestCount = -1;
  for (const [size, count] of counts) {
    if (count > bestCount) {
      best = size;
      bestCount = count;
    }
  }
  return best;
}

function isCentered(line: TextLine): boolean {
  if (line.pageWidth <= 0) return false;
  const lineWidth = line.endX - line.x;
  if (lineWidth <= 0 || lineWidth > line.pageWidth * 0.78) return false;
  const leftGap = line.x;
  const rightGap = line.pageWidth - line.endX;
  return leftGap > line.pageWidth * 0.14 && Math.abs(leftGap - rightGap) < line.pageWidth * 0.08;
}

function lineInlineHtml(line: TextLine, forceStripOuterBold = false): string {
  const runs = forceStripOuterBold
    ? line.spans.map((s) => ({ ...s, bold: false }))
    : line.spans;
  return mergeFormattedRuns(runs);
}

/**
 * Pure converter from positioned PDF text chunks (grouped by page) into clean HTML suitable for
 * both our visual editor and html-to-pdfmake. Exported separately so it can be unit-tested cleanly.
 */
export function convertPdfPagesToHtml(rawPages: RawTextChunk[][]): {
  html: string;
  emptyPages: number[];
} {
  const emptyPages: number[] = [];
  const linePages: TextLine[][] = [];

  rawPages.forEach((chunks, idx) => {
    const lines = groupChunksIntoLines(chunks).filter((l) => !FOOTER_RE.test(l.text));
    if (lines.length === 0) emptyPages.push(idx + 1);
    linePages.push(lines);
  });

  const bodySize = detectBodyFontSize(linePages);
  const allLines = linePages.flat();
  if (allLines.length === 0) return { html: '', emptyPages };

  const blocks: string[] = [];
  let seenH1 = false;

  // Estimate tight line-to-line step from body-sized lines (lower quartile avoids paragraph/heading gaps inflating it).
  const lineGaps: number[] = [];
  for (const lines of linePages) {
    for (let i = 1; i < lines.length; i++) {
      const prev = lines[i - 1]!;
      const cur = lines[i]!;
      if (prev.fontSize > bodySize * 1.1 || cur.fontSize > bodySize * 1.1) continue;
      const gap = prev.y - cur.y;
      if (gap > bodySize * 0.8 && gap < bodySize * 2.6) lineGaps.push(gap);
    }
  }
  lineGaps.sort((a, b) => a - b);
  const normalLineStep =
    lineGaps.length > 0
      ? Math.min(lineGaps[Math.floor(lineGaps.length * 0.35)]!, bodySize * 1.55)
      : bodySize * 1.35;

  const isHeadingLevel = (line: TextLine, idxInAll: number): 1 | 2 | 0 => {
    if (line.columns.length >= 2) return 0;
    if (BULLET_RE.test(line.text) || SUBCLAUSE_RE.test(line.text)) return 0;
    const len = line.text.length;
    if (line.fontSize >= bodySize * 1.32 && len <= 140) return 1;
    if (
      !seenH1 &&
      idxInAll === 0 &&
      len <= 110 &&
      (isCentered(line) || line.bold) &&
      line.text === line.text.toUpperCase() &&
      /[A-Z]/.test(line.text)
    ) {
      return 1;
    }
    if (line.fontSize >= bodySize * 1.12 && len <= 140) return 2;
    // Short standalone bold line without ending period (like "Applicant details" or "1. Processing Timeline").
    if (line.bold && len <= 90 && !/[.,;]$/.test(line.text) && !/:$/.test(line.text)) {
      return 2;
    }
    return 0;
  };

  for (const lines of linePages) {
    let i = 0;
    while (i < lines.length) {
      const line = lines[i]!;
      const globalIdx = allLines.indexOf(line);

      // 1. Table detection: 2+ consecutive lines with multiple separated columns.
      if (line.columns.length >= 2) {
        const tableRows: TextLine[] = [line];
        let j = i + 1;
        while (j < lines.length && lines[j]!.columns.length >= 2) {
          const vGap = lines[j - 1]!.y - lines[j]!.y;
          if (vGap > normalLineStep * 2.8) break;
          tableRows.push(lines[j]!);
          j++;
        }
        if (tableRows.length >= 2) {
          const colCount = Math.max(...tableRows.map((r) => r.columns.length));
          const rowsHtml = tableRows
            .map((r) => {
              const cells = [];
              for (let c = 0; c < colCount; c++) {
                const cell = r.columns[c];
                const widthStyle = colCount === 2 && c === 0 ? '; width: 35%' : '';
                cells.push(
                  `    <td style="padding: 4pt; border: 1px solid #ccc${widthStyle}">${cell?.html ?? ''}</td>`,
                );
              }
              return `  <tr>\n${cells.join('\n')}\n  </tr>`;
            })
            .join('\n');
          blocks.push(
            `<table style="width: 100%; border-collapse: collapse; font-size: 10.5pt">\n${rowsHtml}\n</table>`,
          );
          i = j;
          continue;
        }
      }

      // 2. Headings.
      const heading = isHeadingLevel(line, globalIdx);
      if (heading === 1 || heading === 2) {
        const align = isCentered(line) ? ' style="text-align: center"' : '';
        const tag = heading === 1 ? 'h1' : 'h2';
        blocks.push(`<${tag}${align}>${lineInlineHtml(line, true)}</${tag}>`);
        if (heading === 1) seenH1 = true;
        i++;
        continue;
      }

      // 3. Bullet list.
      if (BULLET_RE.test(line.text)) {
        const items: string[] = [];
        while (i < lines.length) {
          const cur = lines[i]!;
          const m = cur.text.match(BULLET_RE);
          if (!m) break;
          let itemText = escapeHtml(m[1]!);
          i++;
          // Attach wrapped continuation lines.
          while (i < lines.length) {
            const next = lines[i]!;
            const vGap = lines[i - 1]!.y - next.y;
            if (
              vGap > normalLineStep * 1.45 ||
              BULLET_RE.test(next.text) ||
              OL_RE.test(next.text) ||
              SUBCLAUSE_RE.test(next.text) ||
              next.columns.length >= 2 ||
              isHeadingLevel(next, allLines.indexOf(next)) > 0
            ) {
              break;
            }
            itemText += ` ${lineInlineHtml(next)}`;
            i++;
          }
          items.push(`  <li>${itemText}</li>`);
        }
        blocks.push(`<ul>\n${items.join('\n')}\n</ul>`);
        continue;
      }

      // 4. Numbered list (keep "1.1 ..." clause numbers as normal paragraphs).
      if (!SUBCLAUSE_RE.test(line.text) && OL_RE.test(line.text)) {
        const items: string[] = [];
        while (i < lines.length) {
          const cur = lines[i]!;
          if (SUBCLAUSE_RE.test(cur.text)) break;
          const m = cur.text.match(OL_RE);
          if (!m) break;
          let itemHtml = escapeHtml(m[3]!);
          // Preserve inline bold labels if the item text starts with bold in spans.
          const firstBoldEnd = cur.text.indexOf(':');
          if (firstBoldEnd > 0 && firstBoldEnd < 60 && cur.spans.some((s) => s.bold)) {
            const stripped = lineInlineHtml(cur).replace(/^(?:<strong>)?(?:\(\d{1,3}\)|\d{1,3}[.)])\s*(?:<\/strong>)?\s*/i, '');
            if (stripped.trim()) itemHtml = stripped;
          }
          i++;
          while (i < lines.length) {
            const next = lines[i]!;
            const vGap = lines[i - 1]!.y - next.y;
            if (
              vGap > normalLineStep * 1.45 ||
              (!SUBCLAUSE_RE.test(next.text) && OL_RE.test(next.text)) ||
              SUBCLAUSE_RE.test(next.text) ||
              BULLET_RE.test(next.text) ||
              next.columns.length >= 2 ||
              isHeadingLevel(next, allLines.indexOf(next)) > 0
            ) {
              break;
            }
            itemHtml += ` ${lineInlineHtml(next)}`;
            i++;
          }
          items.push(`  <li>${itemHtml}</li>`);
        }
        blocks.push(`<ol>\n${items.join('\n')}\n</ol>`);
        continue;
      }

      // 5. Regular paragraph (merge wrapped lines within the same paragraph).
      const align = isCentered(line) ? ' style="text-align: center"' : '';
      let paraHtml = lineInlineHtml(line);
      let prevLine = line;
      i++;
      while (i < lines.length) {
        const next = lines[i]!;
        const vGap = prevLine.y - next.y;
        const startsNewBlock =
          vGap > normalLineStep * 1.45 ||
          next.columns.length >= 2 ||
          BULLET_RE.test(next.text) ||
          (!SUBCLAUSE_RE.test(next.text) && OL_RE.test(next.text)) ||
          SUBCLAUSE_RE.test(next.text) ||
          isHeadingLevel(next, allLines.indexOf(next)) > 0 ||
          isCentered(next) !== isCentered(prevLine) ||
          Math.abs(next.fontSize - prevLine.fontSize) > bodySize * 0.15;
        // Also keep single short header-like lines ending without punctuation separate (e.g. "Date: ...").
        const prevLooksStandalone =
          prevLine.text.length < 45 &&
          (/^[A-Za-z][A-Za-z\s/]{1,25}:/.test(prevLine.text) || prevLine.text.endsWith(','));
        if (startsNewBlock || prevLooksStandalone) break;
        paraHtml += ` ${lineInlineHtml(next)}`;
        prevLine = next;
        i++;
      }
      blocks.push(`<p${align}>${paraHtml}</p>`);
    }
  }

  return { html: blocks.join('\n\n'), emptyPages };
}

/**
 * Loads a PDF file in the browser using pdfjs-dist and extracts structured HTML.
 */
export async function extractHtmlFromPdf(file: File | Uint8Array): Promise<PdfExtractResult> {
  const bytes = file instanceof Uint8Array ? file : new Uint8Array(await file.arrayBuffer());
  if (bytes.length === 0) {
    throw new Error('The selected PDF file is empty.');
  }

  const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  GlobalWorkerOptions.workerSrc = workerUrl;

  const task = getDocument({ data: bytes });
  const pdf = await task.promise;
  try {
    const rawPages: RawTextChunk[][] = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const styles = content.styles as Record<string, { fontFamily?: string } | undefined>;
      const chunks: RawTextChunk[] = [];

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const t = item.transform as number[];
        const fontSize = Math.hypot(t[0] ?? 0, t[1] ?? 0) || Math.abs(t[3] ?? 0) || item.height || 10;
        const fontName = item.fontName || '';
        const fontFamily = styles[fontName]?.fontFamily || '';
        const combinedFont = `${fontName} ${fontFamily}`;

        chunks.push({
          text: item.str,
          x: t[4] ?? 0,
          y: t[5] ?? 0,
          width: item.width ?? 0,
          height: item.height || fontSize,
          fontSize,
          bold: isBoldFont(combinedFont),
          italic: isItalicFont(combinedFont),
          pageWidth: viewport.width,
        });
      }
      rawPages.push(chunks);
    }

    const { html, emptyPages } = convertPdfPagesToHtml(rawPages);
    const warnings: string[] = [];
    if (emptyPages.length === pdf.numPages) {
      warnings.push(
        'No readable text was found in this PDF. It looks like a scanned image — please upload a text-based PDF, or type/paste your content into the editor below.',
      );
    } else if (emptyPages.length > 0) {
      warnings.push(
        `Page${emptyPages.length > 1 ? 's' : ''} ${emptyPages.join(', ')} had no readable text (possibly scanned images) and ${emptyPages.length > 1 ? 'were' : 'was'} skipped.`,
      );
    }
    if (html.length > 195_000) {
      warnings.push(
        'This PDF is very long. Please trim it slightly so it fits inside the 200,000-character template limit.',
      );
    }

    return { html, pageCount: pdf.numPages, emptyPages, warnings };
  } finally {
    await task.destroy();
  }
}

const ALLOWED_TAGS = new Set([
  'H1',
  'H2',
  'H3',
  'P',
  'BR',
  'STRONG',
  'EM',
  'U',
  'S',
  'OL',
  'UL',
  'LI',
  'TABLE',
  'THEAD',
  'TBODY',
  'TR',
  'TH',
  'TD',
  'HR',
]);

const DROP_WITH_CONTENT = new Set([
  'SCRIPT',
  'STYLE',
  'META',
  'LINK',
  'TITLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'NOSCRIPT',
  'SVG',
]);

const ALLOWED_STYLE_PROPS = new Set([
  'text-align',
  'margin-top',
  'margin-bottom',
  'padding',
  'border',
  'border-collapse',
  'width',
  'font-size',
  'font-weight',
  'font-style',
  'text-decoration',
]);

function filterInlineStyle(styleAttr: string | null): string {
  if (!styleAttr) return '';
  const kept: string[] = [];
  for (const decl of styleAttr.split(';')) {
    const colon = decl.indexOf(':');
    if (colon <= 0) continue;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    const val = decl.slice(colon + 1).trim();
    if (!prop || !val || !ALLOWED_STYLE_PROPS.has(prop)) continue;
    if (/expression|url\s*\(|javascript:/i.test(val)) continue;
    kept.push(`${prop}: ${val}`);
  }
  return kept.join('; ');
}

function cleanNode(node: Node, outDoc: Document): Node[] {
  if (node.nodeType === Node.TEXT_NODE) {
    return [outDoc.createTextNode(node.textContent ?? '')];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return [];
  }
  const el = node as HTMLElement;
  let tag = el.tagName.toUpperCase();
  if (DROP_WITH_CONTENT.has(tag)) return [];

  // Normalize common browser / Word equivalents.
  if (tag === 'B') tag = 'STRONG';
  if (tag === 'I') tag = 'EM';
  if (tag === 'STRIKE') tag = 'S';
  if (tag === 'DIV') tag = 'P';
  if (tag === 'H4' || tag === 'H5' || tag === 'H6') tag = 'H3';

  const childNodes: Node[] = [];
  for (const child of Array.from(el.childNodes)) {
    childNodes.push(...cleanNode(child, outDoc));
  }

  if (!ALLOWED_TAGS.has(tag)) {
    // Unwrap unknown inline/layout tags like <span> or <font>, keeping bold/italic/underline if present.
    const fontWeight = el.style?.fontWeight;
    const isBoldSpan = fontWeight === 'bold' || Number(fontWeight) >= 600;
    const isItalicSpan = el.style?.fontStyle === 'italic';
    const isUnderlineSpan = el.style?.textDecoration?.includes('underline');
    let wrapped: Node[] = childNodes;
    if (isUnderlineSpan) {
      const u = outDoc.createElement('u');
      wrapped.forEach((n) => u.appendChild(n));
      wrapped = [u];
    }
    if (isItalicSpan) {
      const em = outDoc.createElement('em');
      wrapped.forEach((n) => em.appendChild(n));
      wrapped = [em];
    }
    if (isBoldSpan) {
      const strong = outDoc.createElement('strong');
      wrapped.forEach((n) => strong.appendChild(n));
      wrapped = [strong];
    }
    return wrapped;
  }

  const outEl = outDoc.createElement(tag.toLowerCase());
  const style = filterInlineStyle(el.getAttribute('style'));
  if (style) outEl.setAttribute('style', style);

  if (tag === 'TD' || tag === 'TH') {
    const colspan = el.getAttribute('colspan');
    const rowspan = el.getAttribute('rowspan');
    if (colspan && /^\d+$/.test(colspan) && Number(colspan) > 1) {
      outEl.setAttribute('colspan', colspan);
    }
    if (rowspan && /^\d+$/.test(rowspan) && Number(rowspan) > 1) {
      outEl.setAttribute('rowspan', rowspan);
    }
  }

  if (tag === 'BR' || tag === 'HR') {
    return [outEl];
  }

  for (const c of childNodes) {
    outEl.appendChild(c);
  }
  return [outEl];
}

/**
 * Cleans HTML produced by contentEditable or pasted from Word/Google Docs so it is safe and renders
 * predictably with html-to-pdfmake.
 */
export function normalizeTemplateHtml(rawHtml: string): string {
  if (!rawHtml.trim()) return '';
  const parser = new DOMParser();
  const parsed = parser.parseFromString(rawHtml, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const wrapper = outDoc.createElement('div');
  for (const child of Array.from(parsed.body.childNodes)) {
    for (const cleaned of cleanNode(child, outDoc)) {
      wrapper.appendChild(cleaned);
    }
  }
  return wrapper.innerHTML.trim();
}
