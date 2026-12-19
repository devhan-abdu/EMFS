import { redirect } from 'next/navigation';

export default async function BatchTasksPage({
  params,
}: {
  params: Promise<{ batchId: string }>;
}) {
  const { batchId } = await params;
  redirect(`/admin/b/${batchId}/groups`);
}
