import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Check, X } from 'lucide-react-native';
import { EcrDetailBundle, EcrStatus } from '@/types/qms';

type TargetTab = 'overview' | 'approvals' | 'disposition' | 'checklist' | 'training';

interface StepperNode {
  key: string;
  label: string;
  tab?: TargetTab;
  done: boolean;
  rejected?: boolean;
}

interface WorkflowStepperProps {
  status: EcrStatus;
  bundle?: EcrDetailBundle;
  activeTab?: string;
  onSelectTab?: (tab: TargetTab) => void;
}

export function WorkflowStepper({
  status,
  bundle,
  activeTab,
  onSelectTab,
}: WorkflowStepperProps) {
  const r = bundle?.record;
  const isClosed = status === 'CLOSED';
  const isRejected = status === 'REJECTED';

  const appChecklist = (bundle?.checklist || []).filter(
    (c) => c.applicability === 'APPLICABLE'
  );
  const checklistAllSigned =
    appChecklist.length > 0 &&
    appChecklist.every(
      (c) => !!c.championName && !!c.targetDate && !!c.initials && !!c.implementationDate
    );

  const approvalsAllSigned =
    !!bundle &&
    bundle.approvals.some((a) => a.status === 'APPROVED') &&
    bundle.approvals.every((a) => !a.requiredFlag || a.status === 'APPROVED');

  const hasTrainingPdf =
    bundle?.attachments.some((a) => a.category === 'TRAINING_PDF') ?? false;
  const trainingAllSigned =
    !!bundle &&
    (!r?.trainingApplicable ||
      hasTrainingPdf ||
      (bundle.trainingSignoffs.length > 0 &&
        bundle.trainingSignoffs.every((t) => t.signedFlag)));

  const sec4Done = bundle
    ? (!!r?.leaderEngMgrSignedAt && !!r?.leaderQaMgrSignedAt) ||
      !['DRAFT', 'FEASIBILITY_REVIEW', 'REJECTED'].includes(status)
    : !['DRAFT', 'FEASIBILITY_REVIEW', 'REJECTED'].includes(status);

  const sec5Done = bundle
    ? approvalsAllSigned ||
      !['DRAFT', 'FEASIBILITY_REVIEW', 'PENDING_APPROVAL', 'REJECTED'].includes(status)
    : !['DRAFT', 'FEASIBILITY_REVIEW', 'PENDING_APPROVAL', 'REJECTED'].includes(status);

  const sec67Done = bundle
    ? (!!r?.materialDisposition && r.materialDisposition !== 'NA') ||
      !!r?.cutoffPelPartSrNo?.trim() ||
      !!r?.cutoffDate ||
      ['TRAINING', 'CLOSED'].includes(status)
    : ['TRAINING', 'CLOSED'].includes(status);

  const sec8Done = bundle
    ? checklistAllSigned || ['TRAINING', 'CLOSED'].includes(status)
    : ['TRAINING', 'CLOSED'].includes(status);

  const sec9Done = isClosed || (['TRAINING', 'CLOSED'].includes(status) && trainingAllSigned);

  const nodes: StepperNode[] = [
    { key: 'initiated', label: 'Initiated', tab: 'overview', done: isClosed || status !== 'DRAFT' },
    { key: 'feasibility', label: 'Feasibility', tab: 'overview', done: isClosed || sec4Done },
    {
      key: 'approvals',
      label: 'Approvals',
      tab: 'approvals',
      done: isClosed || sec5Done,
      rejected: isRejected && bundle?.approvals.some((a) => a.status === 'REJECTED'),
    },
    { key: 'cutoff', label: 'Disposition', tab: 'disposition', done: isClosed || sec67Done },
    { key: 'checklist', label: 'Checklist', tab: 'checklist', done: isClosed || sec8Done },
    { key: 'training', label: 'Training', tab: 'training', done: isClosed || sec9Done },
    { key: 'closed', label: 'Closed', done: isClosed },
  ];

  // Active step = first incomplete node (or rejected node)
  let activeIdx = nodes.findIndex((n) => !n.done);
  if (isRejected) {
    const rejIdx = nodes.findIndex((n) => n.rejected);
    if (rejIdx >= 0) activeIdx = rejIdx;
  }

  return (
    <View className="px-4 py-3 border bg-slate-50/90 border-slate-200 rounded-xl">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <View className="flex-row items-start justify-between flex-1 min-w-[640px]">
          {nodes.map((node, idx) => {
            const completed = node.done && !node.rejected;
            const active = !isClosed && idx === activeIdx;
            const rejected = !!node.rejected;
            const unlocked = completed || active;
            const isViewing = !!node.tab && activeTab === node.tab && idx !== 0;

            return (
              <React.Fragment key={node.key}>
                <Pressable
                  disabled={!onSelectTab || !node.tab || !unlocked}
                  onPress={() => node.tab && onSelectTab?.(node.tab)}
                  className="items-center px-1"
                  style={{ minWidth: 74 }}
                >
                  <View
                    className={`w-8 h-8 rounded-full items-center justify-center border-2 ${
                      rejected
                        ? 'bg-red-600 border-red-600'
                        : completed
                        ? 'bg-emerald-600 border-emerald-600'
                        : active
                        ? 'bg-blue-600 border-blue-600 ring-4 ring-blue-100'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    {rejected ? (
                      <X size={14} color="#FFFFFF" />
                    ) : completed ? (
                      <Check size={14} color="#FFFFFF" />
                    ) : (
                      <Text
                        className={`text-xs font-extrabold ${
                          active ? 'text-white' : 'text-slate-400'
                        }`}
                      >
                        {idx + 1}
                      </Text>
                    )}
                  </View>

                  <Text
                    className={`text-[11px] font-bold mt-1.5 text-center ${
                      rejected
                        ? 'text-red-700'
                        : completed
                        ? 'text-emerald-800'
                        : active
                        ? 'text-blue-700'
                        : 'text-slate-400'
                    } ${isViewing ? 'underline' : ''}`}
                    numberOfLines={1}
                  >
                    {node.label}
                  </Text>

                  <Text
                    className={`text-[9px] font-semibold mt-0.5 ${
                      rejected
                        ? 'text-red-600'
                        : completed
                        ? 'text-emerald-600'
                        : active
                        ? 'text-blue-600'
                        : 'text-slate-400'
                    }`}
                  >
                    {rejected
                      ? 'Rejected'
                      : completed
                      ? 'Done'
                      : active
                      ? 'In Progress'
                      : 'Queued'}
                  </Text>
                </Pressable>

                {idx < nodes.length - 1 && (
                  <View className="flex-1 pt-4 px-1">
                    <View
                      className={`h-[2px] w-full rounded-full ${
                        completed ? 'bg-emerald-500' : active ? 'bg-blue-200' : 'bg-slate-200'
                      }`}
                    />
                  </View>
                )}
              </React.Fragment>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}