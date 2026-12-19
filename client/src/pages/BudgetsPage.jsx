import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';

export default function BudgetsPage() {
  return (
    <>
      <PageHeader
        title="Budgets"
        subtitle="Monthly limits per category. Status updates automatically from active subscriptions."
      />
      <div className="card">
        <EmptyState
          icon="wallet"
          title="Budgets are next"
          description="Set a monthly limit per category and see live spend against it."
        />
      </div>
    </>
  );
}
