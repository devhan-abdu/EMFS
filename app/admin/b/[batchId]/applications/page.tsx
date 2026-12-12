import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { AuthzError, requireBatchAccess } from '@/lib/auth/authorize';
import { getAdminApplications } from '@/lib/services/application/application-status';
import { ApplicationManagementView } from '@/components/admin/intake/application-management-view';

type Props = {
  params: Promise<{ batchId: string }>;
};

export default async function BatchApplicationsPage({ params }: Props) {
  const { batchId } = await params;
  let currentUser;
  try {
    currentUser = await requireBatchAccess(batchId);
  } catch (error) {
    if (error instanceof AuthzError) redirect('/admin');
    throw error;
  }

  const applications = await getAdminApplications(batchId, currentUser);

  return (
    <ApplicationManagementView
      applications={applications}
      title="Batch applications"
      description="Review this batch's applicants and membership status."
    />
  );
}

export const metadata: Metadata = {
  title: 'Batch applications — EMFSC Book Shelf Admin',
};
