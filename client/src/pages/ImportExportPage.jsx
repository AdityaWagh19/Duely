import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { downloadCsv, importCsv } from '../api/csv.api';
import Icon from '../components/Icon';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import { useToast } from '../context/ToastContext';
import { getApiError } from '../utils/errors';
import {
  CSV_HEADER_LINE,
  MAX_CSV_BYTES,
  MAX_CSV_ROWS,
  formatFileSize,
  summarizeImport,
  triggerBlobDownload,
  validateCsvFile,
} from '../utils/importExport';

export default function ImportExportPage() {
  const toast = useToast();
  const inputRef = useRef(null);
  const dragDepth = useRef(0);
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const reportTitleId = useId();

  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [report, setReport] = useState(null);
  const [exporting, setExporting] = useState(false);

  function chooseFile(nextFile) {
    if (!nextFile) return;
    const validationError = validateCsvFile(nextFile);
    setImportError('');
    setReport(null);
    if (validationError) {
      setFile(null);
      setFileError(validationError);
      return;
    }
    setFileError('');
    setFile(nextFile);
  }

  function handleInputChange(event) {
    const nextFile = event.target.files && event.target.files[0];
    chooseFile(nextFile);
    // Reset so picking the same file again still fires a change event.
    event.target.value = '';
  }

  function handleDragEnter(event) {
    event.preventDefault();
    if (importing) return;
    dragDepth.current += 1;
    setDragActive(true);
  }

  function handleDragOver(event) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = importing ? 'none' : 'copy';
  }

  function handleDragLeave(event) {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragActive(false);
  }

  function handleDrop(event) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragActive(false);
    if (importing) return;
    const dropped = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (dropped) chooseFile(dropped);
  }

  async function handleImport() {
    if (!file || importing) return;
    const validationError = validateCsvFile(file);
    if (validationError) {
      setFile(null);
      setFileError(validationError);
      return;
    }

    setImporting(true);
    setImportError('');
    setReport(null);
    try {
      const result = await importCsv(file);
      setReport(result);
      setFile(null);
      setFileError('');
      const summary = summarizeImport(result);
      if (summary.tone === 'success') toast.success(summary.title);
      else if (summary.tone === 'warning') toast.info(summary.title);
      else toast.error(summary.title);
    } catch (error) {
      setImportError(getApiError(error).message);
    } finally {
      setImporting(false);
    }
  }

  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    try {
      const { blob, filename } = await downloadCsv();
      triggerBlobDownload(blob, filename);
      toast.success('CSV export downloaded.');
    } catch (error) {
      toast.error(getApiError(error).message);
    } finally {
      setExporting(false);
    }
  }

  const summary = report ? summarizeImport(report) : null;
  const dropzoneTone = dragActive
    ? ' dropzone--active'
    : file
      ? ' dropzone--selected'
      : '';
  const dropzoneTitle = dragActive
    ? 'Drop the CSV file to select it'
    : file
      ? file.name
      : 'Drop your CSV here, or browse';
  const dropzoneHint = file
    ? `${formatFileSize(file.size)} · Click or drop another file to replace it`
    : `UTF-8 CSV · up to ${formatFileSize(MAX_CSV_BYTES)} · up to ${MAX_CSV_ROWS} rows`;

  return (
    <>
      <PageHeader
        title="Import & Export"
        subtitle="Bring your existing stack in as CSV, or take every subscription with you."
      />

      <div className="csv-grid">
        <section className="card csv-card" aria-labelledby="csv-import-heading">
          <div className="card__header">
            <div>
              <h2 id="csv-import-heading" className="card__title">
                Import CSV
              </h2>
              <p className="card__subtitle">
                Add many subscriptions at once. Valid rows are imported; rows with errors are
                skipped and listed for you.
              </p>
            </div>
          </div>

          <div className="csv-stack">
            <label
              className={`dropzone${dropzoneTone}${importing ? ' dropzone--disabled' : ''}`}
              htmlFor={inputId}
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <input
                ref={inputRef}
                id={inputId}
                type="file"
                accept=".csv,text/csv,application/vnd.ms-excel"
                className="sr-only"
                onChange={handleInputChange}
                disabled={importing}
                aria-describedby={`${hintId}${fileError ? ` ${errorId}` : ''}`}
              />
              <span className="dropzone__icon" aria-hidden="true">
                <Icon name={file ? 'check' : 'upload'} size={22} />
              </span>
              <span className="dropzone__title">{dropzoneTitle}</span>
              <span className="dropzone__hint">{dropzoneHint}</span>
            </label>

            {fileError ? (
              <p id={errorId} className="form-error" role="alert">
                {fileError}
              </p>
            ) : null}

            <div className="csv-stack csv-stack--tight">
              <p id={hintId} className="form-hint">
                Required columns: <code>name</code>, <code>category</code>, <code>cost</code>,{' '}
                <code>billingCycle</code>, <code>nextRenewalDate</code>. Column order is flexible;
                unknown columns are ignored.
              </p>
              <p className="form-hint">
                New to the format?{' '}
                <a
                  className="inline-link"
                  href="/duely-import-template.csv"
                  download="duely-import-template.csv"
                >
                  Download template
                </a>
              </p>
            </div>

            <div className="csv-actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={handleImport}
                disabled={!file || importing}
              >
                {importing ? <Spinner size={16} /> : <Icon name="upload" size={17} />}
                {importing ? 'Importing…' : 'Import'}
              </button>
              {file ? (
                <span className="csv-selection" aria-live="polite">
                  {file.name} · {formatFileSize(file.size)}
                </span>
              ) : null}
            </div>

            {importError ? (
              <div className="form-alert" role="alert">
                <Icon name="alert" size={18} />
                <span>{importError}</span>
              </div>
            ) : null}

            <div aria-live="polite">
              {report && summary ? (
                <section
                  className={`import-report import-report--${summary.tone}`}
                  aria-labelledby={reportTitleId}
                >
                  <div className="import-report__header">
                    <span className="import-report__icon" aria-hidden="true">
                      <Icon name={summary.tone === 'success' ? 'check' : 'alert'} size={18} />
                    </span>
                    <div className="import-report__copy">
                      <h3 id={reportTitleId} className="import-report__title">
                        {summary.title}
                      </h3>
                      <p className="import-report__note">{summary.note}</p>
                    </div>
                  </div>

                  <dl className="import-report__stats">
                    <div className="import-stat">
                      <dt>Total rows</dt>
                      <dd>{report.totalRows}</dd>
                    </div>
                    <div
                      className={`import-stat import-stat--success${report.imported === 0 ? ' import-stat--zero' : ''}`}
                    >
                      <dt>Imported</dt>
                      <dd>{report.imported}</dd>
                    </div>
                    <div
                      className={`import-stat import-stat--danger${report.failed.length === 0 ? ' import-stat--zero' : ''}`}
                    >
                      <dt>Failed</dt>
                      <dd>{report.failed.length}</dd>
                    </div>
                  </dl>

                  {report.failed.length > 0 ? (
                    <div className="import-report__failed">
                      <h4 className="import-report__subtitle">Rows that need attention</h4>
                      <div className="import-table-scroll">
                        <table className="import-table">
                          <caption className="sr-only">
                            Failed CSV rows and their validation errors
                          </caption>
                          <thead>
                            <tr>
                              <th scope="col">Row</th>
                              <th scope="col">Errors</th>
                            </tr>
                          </thead>
                          <tbody>
                            {report.failed.map((item) => (
                              <tr key={item.row}>
                                <td className="import-table__row" data-label="Row">
                                  {item.row}
                                </td>
                                <td data-label="Errors">
                                  <ul className="import-errors">
                                    {item.errors.map((message, index) => (
                                      <li key={`${item.row}-${index}`}>{message}</li>
                                    ))}
                                  </ul>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}

                  <div className="import-report__footer">
                    <Link to="/subscriptions" className="btn btn--ghost btn--sm">
                      View subscriptions
                      <Icon name="arrow-right" size={16} />
                    </Link>
                  </div>
                </section>
              ) : null}
            </div>
          </div>
        </section>

        <section className="card csv-card" aria-labelledby="csv-export-heading">
          <div className="card__header">
            <div>
              <h2 id="csv-export-heading" className="card__title">
                Export CSV
              </h2>
              <p className="card__subtitle">
                Download every subscription in a spreadsheet-friendly file. Exports can be
                re-imported into Duely without changes.
              </p>
            </div>
          </div>

          <div className="csv-stack">
            <ul className="csv-points">
              <li>
                <span className="csv-points__icon" aria-hidden="true">
                  <Icon name="check" size={14} />
                </span>
                All of your subscriptions, oldest first
              </li>
              <li>
                <span className="csv-points__icon" aria-hidden="true">
                  <Icon name="check" size={14} />
                </span>
                UTF-8 with BOM and RFC 4180 quoting for Excel, Sheets and Numbers
              </li>
              <li>
                <span className="csv-points__icon" aria-hidden="true">
                  <Icon name="check" size={14} />
                </span>
                Spreadsheet formula characters in text cells are neutralized
              </li>
            </ul>

            <div className="csv-columns">
              <p className="csv-columns__label">Canonical column order</p>
              <code className="csv-columns__code">{CSV_HEADER_LINE}</code>
              <p className="csv-columns__hint">
                Only <code>name</code>, <code>category</code>, <code>cost</code>,{' '}
                <code>billingCycle</code> and <code>nextRenewalDate</code> are required on import;
                the remaining columns are optional.
              </p>
            </div>

            <div className="csv-actions">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={handleExport}
                disabled={exporting}
              >
                {exporting ? <Spinner size={16} /> : <Icon name="download" size={17} />}
                {exporting ? 'Preparing…' : 'Download CSV'}
              </button>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
