// components/admin/sidebars/GroupSidebar.tsx
'use client';

import {
  LayoutDashboard,
  ClipboardList,
  CalendarCheck,
  Users,
  TrendingUp,
  Settings,
} from 'lucide-react';
import {
  AppSidebar,
  type AdminWorkspaceOption,
  type NavItem,
} from '../admin-shell';

export function GroupSidebar({
  groupId,
  workspaceTitle,
  workspaceOptions,
  user = { name: 'Pace Lead', role: 'Group Admin', avatarInitials: 'PL' },
  signOutAction,
}: {
  groupId: string;
  workspaceTitle?: string;
  workspaceOptions: AdminWorkspaceOption[];
  user?: { name: string; role: string; avatarInitials: string };
  signOutAction: () => Promise<void>;
}) {
  const groupNavItems: NavItem[] = [
    {
      title: 'Overview',
      url: `/admin/g/${groupId}`,
      icon: LayoutDashboard,
    },
    {
      title: 'Tasks',
      url: `/admin/g/${groupId}/task`,
      icon: ClipboardList,
    },
    {
      title: 'Members',
      url: `/admin/g/${groupId}/members`,
      icon: Users,
    },
    {
      title: 'Attendance',
      url: `/admin/g/${groupId}/attendance`,
      icon: CalendarCheck,
    },
    {
      title: 'Progress',
      url: `/admin/g/${groupId}/progress`,
      icon: TrendingUp,
    },
    {
      title: 'Settings & Offsets',
      url: `/admin/g/${groupId}/settings`,
      icon: Settings,
    },
  ];

  return (
    <AppSidebar
      workspaceTitle={workspaceTitle ?? `Group ${groupId.substring(0, 8)}...`}
      workspaceSubTitle="Pace Admin Workspace"
      groupLabel="Reading workspace"
      navItems={groupNavItems}
      workspaceOptions={workspaceOptions}
      user={user}
      signOutAction={signOutAction}
    />
  );
}
