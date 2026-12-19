import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Your subscription burn at a glance." />
      <div className="card">
        <EmptyState
          icon="trend"
          title="Dashboard is next"
          description="Metrics, spend by category, upcoming renewals and budgets will appear here once the dashboard view is wired."
        />
      </div>
    </>
  );
}
