export const MAX_CSV_BYTES = 1024 * 1024;
export const MAX_CSV_ROWS = 500;

export const CSV_COLUMNS = Object.freeze([
  'name',
  'vendor',
  'category',
  'cost',
  'billingCycle',
  'nextRenewalDate',
  'seats',
  'autoRenew',
  'status',
  'owner',
  'notes',
]);

export const CSV_MIME_TYPES = Object.freeze([
  'text/csv',
  'application/csv',
  'text/x-csv',
  'application/vnd.ms-excel',
]);

const CSV_MIME_SET = new Set(CSV_MIME_TYPES);

export const CSV_HEADER_LINE = CSV_COLUMNS.join(',');

export function validateCsvFile(file) {
  if (!file) return 'Choose a CSV file to import.';
  const name = typeof file.name === 'string' ? file.name : '';
  if (!name.toLowerCase().endsWith('.csv')) return 'Only .csv files are accepted.';
  if (typeof file.size === 'number' && file.size > MAX_CSV_BYTES) {
    return 'CSV file must be 1 MB or smaller.';
  }
  if (typeof file.size === 'number' && file.size === 0) {
    return 'The selected CSV file is empty.';
  }
  const mime =
    typeof file.type === 'string' ? file.type.split(';')[0].trim().toLowerCase() : '';
  if (!CSV_MIME_SET.has(mime)) return 'File must have a CSV-compatible content type.';
  return '';
}

export function formatFileSize(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return '';
  if (value < 1024) return `${Math.round(value)} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function plural(count, singular, pluralForm = `${singular}s`) {
  return count === 1 ? singular : pluralForm;
}

/**
 * Turns an import report ({ totalRows, imported, failed }) into display copy
 * for the report panel: a tone plus headline and supporting note.
 */
export function summarizeImport(report) {
  const totalRows = Number.isFinite(Number(report?.totalRows)) ? Number(report.totalRows) : 0;
  const imported = Number.isFinite(Number(report?.imported)) ? Number(report.imported) : 0;
  const failed = Array.isArray(report?.failed) ? report.failed : [];
  const failedCount = failed.length;

  if (imported === 0) {
    return {
      tone: 'danger',
      title: 'No rows were imported',
      note:
        failedCount > 0
          ? `All ${totalRows} ${plural(totalRows, 'row')} had errors. Fix them in your CSV and upload it again.`
          : 'Nothing was imported. Check the file and try again.',
    };
  }

  if (failedCount === 0) {
    return {
      tone: 'success',
      title: `Imported ${imported} ${plural(imported, 'subscription')}`,
      note: 'Your dashboard, budgets and renewal alerts are up to date. Rows that fell before today were advanced automatically.',
    };
  }

  const skipped = Math.max(totalRows - imported, 0);
  return {
    tone: 'warning',
    title: `Imported ${imported} of ${totalRows} ${plural(totalRows, 'row')}`,
    note: `${skipped} ${plural(skipped, 'row was', 'rows were')} skipped. Fix the errors below and re-upload only the failed rows.`,
  };
}

/** Starts a browser download for a Blob and releases the object URL afterwards. */
export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return url;
}
