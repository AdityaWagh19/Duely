import { useState } from 'react';
import { downloadCsv } from '../api/csv.api';
import Icon from '../components/Icon';
import Spinner from '../components/Spinner';
import { useToast } from '../context/ToastContext';
import { getApiError } from '../utils/errors';
import { CSV_HEADER_LINE, triggerBlobDownload } from '../utils/importExport';

export default function CsvExportPanel() {
  const toast = useToast();
  const [exporting, setExporting] = useState(false);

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

  return (
    <section className="card csv-card" aria-labelledby="csv-export-heading">
      <div className="card__header">
        <div>
          <h2 id="csv-export-heading" className="card__title">
            Export every subscription
          </h2>
          <p className="card__subtitle">
            Download your full list in a spreadsheet-friendly file. Exports can be re-imported into
            Duely without any changes.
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
          <p className="csv-columns__label">Column order</p>
          <code className="csv-columns__code">{CSV_HEADER_LINE}</code>
          <p className="csv-columns__hint">
            Only <code>name</code>, <code>category</code>, <code>cost</code>,{' '}
            <code>billingCycle</code> and <code>nextRenewalDate</code> are required on import. The
            rest are optional.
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
  );
}
