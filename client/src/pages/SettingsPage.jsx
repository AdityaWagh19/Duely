import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" subtitle="Profile and display preferences." />
      <div className="card">
        <EmptyState
          icon="settings"
          title="Settings are next"
          description="Update your name, display currency and renewal alert window."
        />
      </div>
    </>
  );
}
