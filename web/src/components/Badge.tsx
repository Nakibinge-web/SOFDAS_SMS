import React from 'react';

type BadgeTone = 'slate' | 'emerald' | 'amber' | 'rose' | 'blue' | 'indigo';

const TONE_CLASSES: Record<BadgeTone, string> = {
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  blue: 'bg-sky-50 text-sky-700 border-sky-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
};

export function statusTone(status: string): BadgeTone {
  switch (status?.toLowerCase()) {
    case 'active':
    case 'present':
    case 'came_in':
    case 'paid':
    case 'published':
    case 'enrolled':
    case 'approved':
    case 'a':
      return 'emerald';
    case 'partial':
    case 'late':
    case 'auto_reset_missed_out':
    case 'auto_reset':
    case 'ongoing':
    case 'pending':
    case 'under_review':
    case 'on_leave':
    case 'b':
    case 'c':
      return 'amber';
    case 'inactive':
    case 'absent':
    case 'revoked':
    case 'unmatched':
    case 'unpaid':
    case 'suspended':
    case 'terminated':
    case 'rejected':
    case 'withdrawn':
    case 'f':
      return 'rose';
    case 'excused':
    case 'gone_out':
    case 'biometric':
    case 'scheduled':
    case 'completed':
    case 'teaching':
    case 'teaching_staff':
    case 'full_time':
      return 'blue';
    case 'non_teaching':
    case 'non_teaching_staff':
    case 'part_time':
      return 'indigo';
    default:
      return 'slate';
  }
}

export function Badge({
  children,
  tone = 'slate',
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}
