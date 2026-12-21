import { describe, expect, it } from 'vitest';
import {
  convertPdfPagesToHtml,
  fillSamplePlaceholders,
  PLACEHOLDER_INFO,
  stripHtmlForCheck,
  type RawTextChunk,
} from '../pdfToHtml';

const chunk = (
  text: string,
  x: number,
  y: number,
  overrides: Partial<RawTextChunk> = {},
): RawTextChunk => ({
  text,
  x,
  y,
  width: text.length * 5.2,
  height: 10.5,
  fontSize: 10.5,
  bold: false,
  italic: false,
  pageWidth: 595,
  ...overrides,
});

describe('convertPdfPagesToHtml', () => {
  it('detects centered headings, sub-headings, bold spans, and joins wrapped lines', () => {
    const page: RawTextChunk[] = [
      chunk('TRAVEL AGREEMENT', 210, 780, { fontSize: 18, bold: true, width: 175 }),
      chunk('1. Processing Timeline', 50, 740, { fontSize: 12, bold: true, width: 130 }),
      chunk('1.1 The standard processing time for visa', 50, 718, { width: 250 }),
      chunk('services shall be 35 working days.', 50, 703, { width: 220 }),
      chunk('Note:', 50, 675, { bold: true, width: 28 }),
      chunk('Bring original passport & ID.', 82, 675, { width: 150 }),
      chunk('Page 1 of 2', 260, 30, { fontSize: 8, width: 50 }),
    ];

    const { html, emptyPages } = convertPdfPagesToHtml([page]);
    expect(emptyPages).toEqual([]);
    expect(html).toContain('<h1 style="text-align: center">TRAVEL AGREEMENT</h1>');
    expect(html).toContain('<h2>1. Processing Timeline</h2>');
    expect(html).toContain('<p>1.1 The standard processing time for visa services shall be 35 working days.</p>');
    expect(html).toContain('<p><strong>Note:</strong> Bring original passport &amp; ID.</p>');
    expect(html).not.toContain('Page 1 of 2');
  });

  it('detects 2-column table rows and preserves bold labels', () => {
    const page: RawTextChunk[] = [
      chunk('Customer Name', 50, 700, { bold: true, width: 85 }),
      chunk('Rahul Verma', 250, 700, { width: 70 }),
      chunk('Passport Number', 50, 680, { bold: true, width: 95 }),
      chunk('Z1234567', 250, 680, { width: 55 }),
    ];

    const { html } = convertPdfPagesToHtml([page]);
    expect(html).toContain('<table');
    expect(html).toContain('<strong>Customer Name</strong>');
    expect(html).toContain('Rahul Verma');
    expect(html).toContain('<strong>Passport Number</strong>');
    expect(html).toContain('Z1234567');
  });

  it('converts bullet and numbered lists while keeping subclauses as paragraphs', () => {
    const page: RawTextChunk[] = [
      chunk('Requirements:', 50, 760, { bold: true, width: 70 }),
      chunk('• Valid passport copy', 60, 740, { width: 110 }),
      chunk('• Bank statements for 6 months', 60, 725, { width: 155 }),
      chunk('1. Review application carefully', 50, 695, { width: 160 }),
      chunk('2. Submit missing documents', 50, 680, { width: 145 }),
      chunk('1.1 Subclause stays a paragraph', 50, 650, { width: 160 }),
    ];

    const { html } = convertPdfPagesToHtml([page]);
    expect(html).toContain('<ul>');
    expect(html).toContain('<li>Valid passport copy</li>');
    expect(html).toContain('<li>Bank statements for 6 months</li>');
    expect(html).toContain('<ol>');
    expect(html).toContain('<li>Review application carefully</li>');
    expect(html).toContain('<li>Submit missing documents</li>');
    expect(html).toContain('<p>1.1 Subclause stays a paragraph</p>');
  });

  it('reports empty pages (e.g. scanned image PDFs)', () => {
    const { html, emptyPages } = convertPdfPagesToHtml([[], [chunk('Hello world', 50, 700)]]);
    expect(emptyPages).toEqual([1]);
    expect(html).toBe('<p>Hello world</p>');
  });
});

describe('placeholder helpers', () => {
  it('fills known placeholders with sample data and leaves unknown tags visible', () => {
    const out = fillSamplePlaceholders('<p>{{customerName}} · {{unknownTag}}</p>');
    expect(out).toBe('<p>Rahul Verma · {{unknownTag}}</p>');
  });

  it('includes all 14 template placeholders', () => {
    expect(PLACEHOLDER_INFO.map((p) => p.key)).toEqual([
      'customerName',
      'customerPhone',
      'customerEmail',
      'passportNumber',
      'place',
      'packageType',
      'destination',
      'price',
      'currency',
      'date',
      'notes',
      'agreementId',
      'businessName',
      'issuedBy',
    ]);
  });

  it('strips html tags and nbsp entities when checking if editor is empty', () => {
    expect(stripHtmlForCheck('<p><br></p>')).toBe('');
    expect(stripHtmlForCheck('<p>&nbsp;  </p>')).toBe('');
    expect(stripHtmlForCheck('<!-- comment --><h1>Hi</h1>')).toBe('Hi');
  });
});
