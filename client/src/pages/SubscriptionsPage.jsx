import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';

export default function SubscriptionsPage() {
  return (
    <>
      <PageHeader title="Subscriptions" subtitle="Every tool you pay for, in one list." />
      <div className="card">
        <EmptyState
          icon="subscriptions"
          title="Subscriptions are next"
          description="Search, filters, sorting, pagination and add/edit/delete will live here."
        />
      </div>
    </>
  );
}
