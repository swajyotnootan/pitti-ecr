import React from 'react';
import { Text, View } from 'react-native';

const STATUS_MAP: Record<string, { bg: string; text: string; label: string }> = {
  DRAFT: { bg: 'bg-slate-100 border-slate-300', text: 'text-slate-700', label: 'Draft' },
  FEASIBILITY_REVIEW: { bg: 'bg-amber-50 border-amber-300', text: 'text-amber-800', label: 'Feasibility Review' },
  PENDING_APPROVAL: { bg: 'bg-indigo-50 border-indigo-300', text: 'text-indigo-800', label: 'Pending Approval' },
  IMPLEMENTATION: { bg: 'bg-sky-50 border-sky-300', text: 'text-sky-800', label: 'Implementation' },
  TRAINING: { bg: 'bg-purple-50 border-purple-300', text: 'text-purple-800', label: 'Training Signoff' },
  CLOSED: { bg: 'bg-emerald-50 border-emerald-300', text: 'text-emerald-800', label: 'Closed & Verified' },
  REJECTED: { bg: 'bg-red-50 border-red-300', text: 'text-red-800', label: 'Rejected' },
  APPLICABLE: { bg: 'bg-emerald-50 border-emerald-300', text: 'text-emerald-800', label: 'Applicable ✓' },
  NA: { bg: 'bg-slate-100 border-slate-200', text: 'text-slate-500', label: 'N.A.' },
  APPROVED: { bg: 'bg-emerald-50 border-emerald-300', text: 'text-emerald-800', label: 'Signed ✓' },
  PENDING: { bg: 'bg-amber-50 border-amber-300', text: 'text-amber-800', label: 'Pending' },
  NOT_APPLICABLE: { bg: 'bg-slate-100 border-slate-200', text: 'text-slate-500', label: 'Open / N.A.' },
  ACTIVE: { bg: 'bg-emerald-50 border-emerald-300', text: 'text-emerald-800', label: 'Active Rev' },
  OBSOLETE: { bg: 'bg-red-50 border-red-300', text: 'text-red-800', label: 'Obsolete (Eng Only)' },
  EFFECTIVE: { bg: 'bg-emerald-50 border-emerald-300', text: 'text-emerald-800', label: 'Effective ✓' },
  NOT_EFFECTIVE: { bg: 'bg-red-50 border-red-300', text: 'text-red-800', label: 'Not Effective' },
};

export function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_MAP[status] || {
    bg: 'bg-slate-100 border-slate-300',
    text: 'text-slate-700',
    label: status,
  };
  return (
    <View className={`px-2.5 py-1 rounded-full border self-start ${cfg.bg}`}>
      <Text className={`text-xs font-semibold ${cfg.text}`}>{cfg.label}</Text>
    </View>
  );
}
