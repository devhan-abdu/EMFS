import type { Metadata } from 'next';
import { requireSuperAdmin } from '@/lib/auth/authorize';
import { getAdminApplications } from '@/lib/services/application/application-status';
import { ApplicationManagementView } from '@/components/admin/intake/application-management-view';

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
