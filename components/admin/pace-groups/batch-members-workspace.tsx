'use client';

import type { ReactNode } from 'react';
import { History, UserCheck, Users } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export function BatchMembersWorkspace({
  batchName,
  placementContent,
  delegationContent,
  historyContent,
}: {
  batchId: string;
  batchName: string;
  placementContent: ReactNode;
  delegationContent: ReactNode;
  historyContent?: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Members & placements
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {batchName} · member roster, pace groups, and admin assignments
          </p>
        </div>
        {historyContent && (
          <Sheet>
            <SheetTrigger
              render={
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 gap-2 self-start text-xs sm:self-auto"
                />
              }
            >
              <History className="size-4 text-muted-foreground" />
              <span>Move history</span>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="flex h-dvh w-full flex-col gap-0 p-0 sm:max-w-md"
            >
              <SheetHeader className="shrink-0 border-b border-border px-6 py-4">
                <SheetTitle className="text-base font-medium">
                  Placement & move history
                </SheetTitle>
              </SheetHeader>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
                {historyContent}
              </div>
            </SheetContent>
          </Sheet>
        )}
      </div>

      <Tabs defaultValue="placement" className="w-full">
        <TabsList className="h-auto w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="placement" className="gap-2 px-4 py-2">
            <Users className="size-4" />
            Group placements
          </TabsTrigger>
          <TabsTrigger value="delegation" className="gap-2 px-4 py-2">
            <UserCheck className="size-4" />
            Admin delegation
          </TabsTrigger>
        </TabsList>

        <TabsContent value="placement" className="mt-6">
          {placementContent}
        </TabsContent>

        <TabsContent value="delegation" className="mt-6">
          {delegationContent}
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default BatchMembersWorkspace;
