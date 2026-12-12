export type PaceMemberAdminLoad = {
  profileId: string;
  memberCount: number;
};

export type PaceMemberAllocation = {
  profileId: string;
  paceAdminProfileId: string;
};

export function allocatePaceMembersFairly(
  memberProfileIds: readonly string[],
  adminLoads: readonly PaceMemberAdminLoad[],
): PaceMemberAllocation[] {
  if (new Set(memberProfileIds).size !== memberProfileIds.length) {
    throw new Error('Member profile IDs must be unique.');
  }

  if (
    new Set(adminLoads.map((admin) => admin.profileId)).size !==
    adminLoads.length
  ) {
    throw new Error('Pace Admin profile IDs must be unique.');
  }

  if (
    adminLoads.some(
      (admin) => !Number.isInteger(admin.memberCount) || admin.memberCount < 0,
    )
  ) {
    throw new Error('Pace Admin member counts must be non-negative integers.');
  }

  if (memberProfileIds.length === 0) return [];
  if (adminLoads.length === 0) {
    throw new Error('At least one eligible Pace Admin is required.');
  }

  const loadByAdmin = new Map(
    adminLoads.map((admin) => [admin.profileId, admin.memberCount]),
  );
  const orderedMembers = [...memberProfileIds].sort((a, b) =>
    a.localeCompare(b),
  );

  return orderedMembers.map((profileId) => {
    const [leastLoadedAdmin] = [...loadByAdmin.entries()].sort(
      ([leftId, leftLoad], [rightId, rightLoad]) =>
        leftLoad - rightLoad || leftId.localeCompare(rightId),
    );

    if (!leastLoadedAdmin) {
      throw new Error('At least one eligible Pace Admin is required.');
    }

    const [paceAdminProfileId, load] = leastLoadedAdmin;
    loadByAdmin.set(paceAdminProfileId, load + 1);
    return { profileId, paceAdminProfileId };
  });
}
