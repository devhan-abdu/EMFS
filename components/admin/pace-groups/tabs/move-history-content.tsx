import { MoveHistoryPanel } from '@/components/admin/pace-groups/move-history-panel';
import { getBatchMoveHistory } from '@/lib/services/pace-groups/placement';

export async function MoveHistoryContent({ batchId }: { batchId: string }) {
  const initialHistory = await getBatchMoveHistory({
    batchId,
    page: 1,
    limit: 20,
  });
  return <MoveHistoryPanel batchId={batchId} initialHistory={initialHistory} />;
}
