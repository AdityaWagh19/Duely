import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CSV_COLUMNS,
  CSV_HEADER_LINE,
  MAX_CSV_BYTES,
  MAX_CSV_ROWS,
  formatFileSize,
  summarizeImport,
  triggerBlobDownload,
  validateCsvFile,
} from '../utils/importExport';

function fileLike(overrides = {}) {
  return {
    name: 'subscriptions.csv',
    type: 'text/csv',
    size: 1024,
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('validateCsvFile', () => {
  it('accepts a CSV file with a compatible MIME type and size within limits', () => {
    expect(validateCsvFile(fileLike())).toBe('');
    expect(validateCsvFile(fileLike({ name: 'EXPORT.CSV' }))).toBe('');
    expect(validateCsvFile(fileLike({ type: 'text/csv; charset=utf-8' }))).toBe('');
    expect(validateCsvFile(fileLike({ type: 'application/vnd.ms-excel' }))).toBe('');
    expect(validateCsvFile(fileLike({ type: 'application/csv' }))).toBe('');
    expect(validateCsvFile(fileLike({ type: 'text/x-csv' }))).toBe('');
    expect(validateCsvFile(fileLike({ size: MAX_CSV_BYTES }))).toBe('');
  });

  it('rejects a missing file', () => {
    expect(validateCsvFile(null)).toBe('Choose a CSV file to import.');
    expect(validateCsvFile(undefined)).toBe('Choose a CSV file to import.');
  });

  it('rejects non-.csv filenames and names without an extension', () => {
    expect(validateCsvFile(fileLike({ name: 'subscriptions.xlsx' }))).toBe(
      'Only .csv files are accepted.',
    );
    expect(validateCsvFile(fileLike({ name: 'subscriptions' }))).toBe(
      'Only .csv files are accepted.',
    );
    expect(validateCsvFile(fileLike({ name: '' }))).toBe('Only .csv files are accepted.');
  });

  it('rejects files larger than 1 MB or empty files', () => {
    expect(validateCsvFile(fileLike({ size: MAX_CSV_BYTES + 1 }))).toBe(
      'CSV file must be 1 MB or smaller.',
    );
    expect(validateCsvFile(fileLike({ size: 0 }))).toBe('The selected CSV file is empty.');
  });

  it('rejects unknown or missing MIME types', () => {
    expect(validateCsvFile(fileLike({ type: 'application/pdf' }))).toBe(
      'File must have a CSV-compatible content type.',
    );
    expect(validateCsvFile(fileLike({ type: 'text/plain' }))).toBe(
      'File must have a CSV-compatible content type.',
    );
    expect(validateCsvFile(fileLike({ type: '' }))).toBe(
      'File must have a CSV-compatible content type.',
    );
    expect(validateCsvFile(fileLike({ type: undefined }))).toBe(
      'File must have a CSV-compatible content type.',
    );
  });
});

describe('formatFileSize', () => {
  it('formats bytes, kilobytes and megabytes', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(1024)).toBe('1.0 KB');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(1024 * 1024)).toBe('1.0 MB');
  });

  it('returns an empty string for invalid sizes', () => {
    expect(formatFileSize(-1)).toBe('');
    expect(formatFileSize('abc')).toBe('');
    expect(formatFileSize(undefined)).toBe('');
  });
});

describe('summarizeImport', () => {
  it('reports full success with a singular/plural title', () => {
    expect(summarizeImport({ totalRows: 1, imported: 1, failed: [] })).toMatchObject({
      tone: 'success',
      title: 'Imported 1 subscription',
    });
    expect(summarizeImport({ totalRows: 3, imported: 3, failed: [] })).toMatchObject({
      tone: 'success',
      title: 'Imported 3 subscriptions',
    });
  });

  it('reports partial success with the number of skipped rows', () => {
    const summary = summarizeImport({
      totalRows: 5,
      imported: 2,
      failed: [{ row: 3, errors: ['x'] }, { row: 5, errors: ['y'] }, { row: 6, errors: ['z'] }],
    });
    expect(summary).toEqual({
      tone: 'warning',
      title: 'Imported 2 of 5 rows',
      note: '3 rows were skipped. Fix the errors below and re-upload only the failed rows.',
    });
    expect(
      summarizeImport({ totalRows: 2, imported: 1, failed: [{ row: 2, errors: ['x'] }] }),
    ).toMatchObject({
      tone: 'warning',
      title: 'Imported 1 of 2 rows',
      note: '1 row was skipped. Fix the errors below and re-upload only the failed rows.',
    });
  });

  it('reports a failed import when nothing was imported', () => {
    expect(
      summarizeImport({ totalRows: 2, imported: 0, failed: [{ row: 2, errors: ['x'] }] }),
    ).toEqual({
      tone: 'danger',
      title: 'No rows were imported',
      note: 'All 2 rows had errors. Fix them in your CSV and upload it again.',
    });
  });

  it('tolerates a malformed report', () => {
    expect(summarizeImport(null)).toMatchObject({ tone: 'danger' });
    expect(summarizeImport({})).toMatchObject({ tone: 'danger' });
  });
});

describe('triggerBlobDownload', () => {
  it('creates an object URL, clicks a hidden anchor, cleans up and revokes', () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => 'blob:duely-export');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });

    const anchor = {
      href: '',
      download: '',
      rel: '',
      style: { display: '' },
      click: vi.fn(),
      remove: vi.fn(),
    };
    const appendChild = vi.fn();
    vi.stubGlobal('document', {
      createElement: vi.fn(() => anchor),
      body: { appendChild },
    });

    const blob = new Blob(['a,b\n']);
    const url = triggerBlobDownload(blob, 'duely-subscriptions.csv');

    expect(url).toBe('blob:duely-export');
    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(document.createElement).toHaveBeenCalledWith('a');
    expect(anchor.href).toBe('blob:duely-export');
    expect(anchor.download).toBe('duely-subscriptions.csv');
    expect(anchor.style.display).toBe('none');
    expect(appendChild).toHaveBeenCalledWith(anchor);
    expect(anchor.click).toHaveBeenCalledTimes(1);
    expect(anchor.remove).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:duely-export');
  });
});

describe('import template', () => {
  it('exists in public/, uses the canonical header and has two valid example rows', () => {
    const template = readFileSync(
      new URL('../../public/duely-import-template.csv', import.meta.url),
      'utf8',
    );
    const lines = template.trim().split(/\r?\n/);
    expect(lines[0]).toBe(CSV_HEADER_LINE);
    expect(CSV_COLUMNS).toHaveLength(11);
    expect(lines).toHaveLength(3);
    const rows = lines.slice(1).map((line) => line.split(','));
    for (const row of rows) {
      expect(row).toHaveLength(11);
      expect(Number(row[3])).toBeGreaterThanOrEqual(0);
      expect(['monthly', 'quarterly', 'yearly']).toContain(row[4]);
      expect(row[5]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number(row[6])).toBeGreaterThanOrEqual(1);
    }
    expect(rows.map((row) => row[4]).sort()).toEqual(['quarterly', 'yearly']);
  });

  it('keeps documented client limits in sync with the server contract', () => {
    expect(MAX_CSV_BYTES).toBe(1024 * 1024);
    expect(MAX_CSV_ROWS).toBe(500);
  });
});
