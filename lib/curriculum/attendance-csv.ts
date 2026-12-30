const FORMULA_PREFIX_RE = /^[=+\-@]/;
const NEEDS_QUOTES_RE = /[",\r\n]/;

/** Escapes a single CSV cell per RFC 4180 and neutralizes spreadsheet formula prefixes. */
export function escapeCsvCell(value: string): string {
  const safe = FORMULA_PREFIX_RE.test(value) ? `'${value}` : value;
  if (!NEEDS_QUOTES_RE.test(safe)) return safe;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatAttendanceStatus(
  submitted: boolean,
  hasLatePermission: boolean,
): 'Submitted' | 'Late permitted' | 'Missed' {
  if (submitted) return 'Submitted';
  if (hasLatePermission) return 'Late permitted';
  return 'Missed';
}

function serializeCsvRows(rows: string[][]): string {
  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

/** Builds an RFC 4180 CSV export for a single attendance week's submissions. */
export function buildWeekAttendanceCsv(params: {
  weekNumber: number;
  attendanceDate: string;
  rows: Array<{
    name: string;
    submitted: boolean;
    hasLatePermission: boolean;
    submittedAt: Date | null;
  }>;
}): string {
  const weekLabel = `Week ${params.weekNumber}`;
  const header = ['Week', 'Date', 'Member', 'Status', 'Submitted At'];
  const dataRows = params.rows.map((row) => [
    weekLabel,
    params.attendanceDate,
    row.name,
    formatAttendanceStatus(row.submitted, row.hasLatePermission),
    row.submittedAt ? row.submittedAt.toISOString() : '',
  ]);

  return serializeCsvRows([header, ...dataRows]);
}

/** Builds an RFC 4180 CSV export of members by published weeks for the current book. */
export function buildBookMatrixCsv(params: {
  bookTitle: string;
  weeks: Array<{
    id: string;
    attendanceNumber: number;
    attendanceDate: string;
  }>;
  members: Array<{
    id: string;
    name: string;
    submittedWeekIds: string[];
    latePermittedWeekIds: string[];
    attended: number;
    totalWeeks: number;
    rate: number | null;
  }>;
}): string {
  const header = [
    'Member',
    ...params.weeks.map(
      (w) => `Week ${w.attendanceNumber} (${w.attendanceDate})`,
    ),
    'Attended',
    'Total Weeks',
    'Rate',
  ];

  const dataRows = params.members.map((member) => {
    const submitted = new Set(member.submittedWeekIds);
    const latePermitted = new Set(member.latePermittedWeekIds);
    const weekCells = params.weeks.map((w) =>
      formatAttendanceStatus(submitted.has(w.id), latePermitted.has(w.id)),
    );
    return [
      member.name,
      ...weekCells,
      String(member.attended),
      String(member.totalWeeks),
      member.rate !== null ? `${member.rate}%` : '',
    ];
  });

  return serializeCsvRows([header, ...dataRows]);
}
