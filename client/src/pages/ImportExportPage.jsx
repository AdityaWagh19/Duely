import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';

export default function ImportExportPage() {
  return (
    <>
      <PageHeader title="Import & Export" subtitle="Move your subscriptions in and out as CSV." />
      <div className="card">
        <EmptyState
          icon="upload"
          title="CSV import and export are next"
          description="Upload a CSV with per-row validation or download all subscriptions."
        />
      </div>
    </>
  );
}
