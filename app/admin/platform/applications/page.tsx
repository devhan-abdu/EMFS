import type { Metadata } from 'next';
import { requireSuperAdmin } from '@/lib/auth/authorize';
import { getAdminApplications } from '@/lib/services/admin/application-status';
import { ApplicationManagementView } from '@/components/admin/application-management-view';

export default async function PlatformApplicationsPage() {
  const currentUser = await requireSuperAdmin();
  const applications = await getAdminApplications(undefined, currentUser);

  return (
    <ApplicationManagementView
      applications={applications}
      title="All applications"
      description="Review applicants and track membership status across all batches."
    />
  );
}

export const metadata: Metadata = {
  title: 'All applications — EMFSC Book Shelf Admin',
  description:
    'Review applicants and track membership status across all reading batches.',
};
