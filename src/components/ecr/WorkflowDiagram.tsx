import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import {
  ArrowDown,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FilePlus2,
  RotateCcw,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react-native';
import { EcrDetailBundle, EcrStatus } from '@/types/qms';

interface WorkflowDiagramProps {
  bundle: EcrDetailBundle;
  onJumpTab?: (tab: 'overview' | 'checklist' | 'approvals' | 'training' | 'docs') => void;
}

const STAGE_ORDER: EcrStatus[] = [
  'DRAFT',
  'FEASIBILITY_REVIEW',
  'PENDING_APPROVAL',
  'IMPLEMENTATION',
  'TRAINING',
  'CLOSED',
];

export function WorkflowDiagram({ bundle, onJumpTab }: WorkflowDiagramProps) {
  const r = bundle.record;
  const currentIdx = STAGE_ORDER.indexOf(r.status);
  const isRejected = r.status === 'REJECTED';

  const approvedSlots = bundle.approvals.filter((a) => a.status === 'APPROVED');
  const rejectedSlots = bundle.approvals.filter((a) => a.status === 'REJECTED');
  const pendingRequiredSlots = bundle.approvals.filter(
    (a) => a.requiredFlag && a.status === 'PENDING'
  );

  const applicableChecklist = bundle.checklist.filter((c) => c.applicability === 'APPLICABLE');
  const completedChecklist = applicableChecklist.filter(
    (c) => !!c.championName && !!c.targetDate && !!c.initials && !!c.implementationDate
  );

  const nodes: {
    id: string;
    stepNum: string;
    title: string;
    owner: string;
    actorLog: string;
    timestamp?: string;
    state: 'done' | 'active' | 'rejected' | 'pending';
    icon: typeof FilePlus2;
    targetTab: 'overview' | 'checklist' | 'approvals' | 'training' | 'docs';
  }[] = [
    {
      id: 'initiate',
      stepNum: '01',
      title: 'Initiate ECR',
      owner: 'MARKETING / QUALITY (Initiator)',
      actorLog: `Created by ${r.originatorName} via ${r.intakeChannel.replace(/_/g, ' ')} — ${r.changeSource}`,
      timestamp: r.issueDate,
      state: 'done',
      icon: FilePlus2,
      targetTab: 'overview',
    },
    {
      id: 'define',
      stepNum: '02',
      title: 'Define Change Type & Reason',
      owner: 'QA',
      actorLog: `${bundle.changeTypeNames.length ? bundle.changeTypeNames.join(', ') : 'Change type not selected'}${r.changeReason ? ` • Reason: ${r.changeReason}` : ''}`,
      timestamp: r.issueDate,
      state: bundle.changeTypeNames.length ? 'done' : 'active',
      icon: ClipboardCheck,
      targetTab: 'overview',
    },
    {
      id: 'description',
      stepNum: '03',
      title: 'Description of Change & Explanation',
      owner: 'QA',
      actorLog: r.changeDescription
        ? r.changeDescription.slice(0, 110) + (r.changeDescription.length > 110 ? '…' : '')
        : 'Description pending',
      timestamp: r.targetImplementationDate,
      state: r.changeDescription ? 'done' : 'active',
      icon: FilePlus2,
      targetTab: 'overview',
    },
    {
      id: 'feasibility',
      stepNum: '04',
      title: 'Feasibility Review & Permission to Proceed',
      owner: 'CFT — ECR Leader / Engineering Manager',
      actorLog:
        r.leaderEngMgrName || r.leaderQaMgrName
          ? `Reviewed by ${[r.leaderEngMgrName, r.leaderQaMgrName].filter(Boolean).join(' & ')}${r.engineeringAlertGenerated ? ' • Alert raised' : ''}${r.customerApprovalRequired ? ' • Customer approval required' : ''}`
          : r.feasibilityComments || 'Awaiting technical & cost impact review',
      timestamp: r.feasibilityDate,
      state:
        r.status === 'FEASIBILITY_REVIEW'
          ? 'active'
          : isRejected
          ? 'rejected'
          : currentIdx > 1
          ? 'done'
          : 'pending',
      icon: Users,
      targetTab: 'overview',
    },
    {
      id: 'approval',
      stepNum: '05',
      title: 'Cross-Functional Approval to Proceed',
      owner: 'GM / Quality Mgr / Eng Mgr / Sales Mgr / Purchase Mgr (conditional)',
      actorLog:
        rejectedSlots.length > 0
          ? `Rejected by ${rejectedSlots.map((s) => `${s.approverName} (${s.departmentTitle})`).join(', ')}`
          : approvedSlots.length > 0
          ? `Signed by: ${approvedSlots.map((s) => `${s.approverName} [${s.departmentTitle}]`).join(' • ')}`
          : `${pendingRequiredSlots.length} required signature(s) pending`,
      timestamp: approvedSlots[0]?.signedAt?.slice(0, 10),
      state: isRejected
        ? 'rejected'
        : r.status === 'PENDING_APPROVAL'
        ? 'active'
        : currentIdx > 2
        ? 'done'
        : 'pending',
      icon: ShieldCheck,
      targetTab: 'approvals',
    },
    {
      id: 'disposition',
      stepNum: '06',
      title: 'Material Disposition (WIP)',
      owner: 'PRODUCTION',
      actorLog:
        r.materialDisposition && r.materialDisposition !== 'NA'
          ? `WIP: ${r.materialDisposition.replace(/_/g, ' ')}${r.dispositionOtherText ? ` (${r.dispositionOtherText})` : ''}`
          : 'Awaiting Production disposition',
      timestamp: r.cutoffDate,
      state:
        r.materialDisposition && r.materialDisposition !== 'NA'
          ? 'done'
          : r.status === 'IMPLEMENTATION'
          ? 'active'
          : 'pending',
      icon: ClipboardCheck,
      targetTab: 'overview',
    },
    {
      id: 'cutoff',
      stepNum: '07',
      title: 'Cut-off Plan',
      owner: 'PRODUCTION',
      actorLog:
        r.cutoffPelPartSrNo || r.cutoffDate
          ? `Cut-off serial: ${r.cutoffPelPartSrNo || '—'} • Date: ${r.cutoffDate || '—'}`
          : 'Cut-off details to be entered if applicable',
      timestamp: r.cutoffDate,
      state: r.cutoffPelPartSrNo || r.cutoffDate ? 'done' : 'pending',
      icon: Clock,
      targetTab: 'overview',
    },
    {
      id: 'checklist',
      stepNum: '08',
      title: 'ECR Review & Implementation Checklist',
      owner: 'HSE / Engineering / Machine Setter / Production / Quality / Purchase',
      actorLog: `${completedChecklist.length}/${applicableChecklist.length} applicable tasks completed & signed`,
      timestamp: r.actualImplementationDate,
      state:
        r.status === 'IMPLEMENTATION'
          ? 'active'
          : currentIdx > 3
          ? 'done'
          : 'pending',
      icon: ClipboardCheck,
      targetTab: 'checklist',
    },
    {
      id: 'training',
      stepNum: '09',
      title: 'ECR Training Sign-off',
      owner: 'PLANT HEAD (owns) — affected operators sign',
      actorLog: r.trainingApplicable
        ? bundle.trainingSignoffs.length > 0
          ? `${bundle.trainingSignoffs.length} operator(s) trained (${bundle.trainingSignoffs.map((t) => t.employeeName).slice(0, 3).join(', ')})${r.trainerName ? ` • Trainer: ${r.trainerName}` : ''}`
          : 'Training signoffs pending'
        : 'Training marked N.A.',
      timestamp: bundle.trainingSignoffs[0]?.trainingDate,
      state:
        r.status === 'TRAINING'
          ? 'active'
          : currentIdx > 4
          ? 'done'
          : 'pending',
      icon: Award,
      targetTab: 'training',
    },
    {
      id: 'closure',
      stepNum: '10',
      title: 'Formal Closure',
      owner: 'PLANT HEAD / HOD QA',
      actorLog:
        r.status === 'CLOSED'
          ? `Closed by ${r.closedByName} (${r.closedByRole})${r.recordIntegrityHash ? ` • Integrity ${r.recordIntegrityHash.slice(0, 12)}…` : ''}`
          : 'Locked until checklist & training rules are satisfied',
      timestamp: r.closeDate,
      state: r.status === 'CLOSED' ? 'done' : 'pending',
      icon: CheckCircle2,
      targetTab: 'training',
    },
    {
      id: 'effectiveness',
      stepNum: '11',
      title: '6-Month Effectiveness Check',
      owner: 'QA',
      actorLog: bundle.effectivenessCheck
        ? `Due ${bundle.effectivenessCheck.dueDate} • Result: ${bundle.effectivenessCheck.result}`
        : 'Scheduled automatically on closure',
      timestamp: bundle.effectivenessCheck?.checkedDate,
      state:
        bundle.effectivenessCheck?.result === 'EFFECTIVE'
          ? 'done'
          : bundle.effectivenessCheck?.result === 'NOT_EFFECTIVE'
          ? 'rejected'
          : 'pending',
      icon: CheckCircle2,
      targetTab: 'training',
    },
  ];

  return (
    <View className="gap-3">
      <View className="bg-slate-900 rounded-2xl p-4">
        <Text className="text-white font-bold text-sm">
          ECR Process Map & "Who Did What" Live Flow (11 Steps)
        </Text>
        <Text className="text-slate-300 text-xs mt-0.5">
          Tap any node to jump to that step's controls. Owner gates are enforced on the transition buttons.
        </Text>
      </View>

      {isRejected && (
        <View className="bg-red-50 border border-red-300 rounded-2xl p-3.5 flex-row items-center gap-2.5">
          <RotateCcw size={18} color="#DC2626" />
          <View className="flex-1">
            <Text className="text-red-900 font-bold text-xs">
              Return-for-Rework Branch Active (REJECTED)
            </Text>
            <Text className="text-red-700 text-[11px] mt-0.5">
              Flow returned to Initiator (Marketing / Quality) for revision & resubmission.
            </Text>
          </View>
        </View>
      )}

      {nodes.map((node, idx) => {
        const Icon = node.icon;
        const borderStyle =
          node.state === 'done'
            ? 'border-emerald-300 bg-emerald-50/40'
            : node.state === 'active'
            ? 'border-red-500 bg-red-50/50'
            : node.state === 'rejected'
            ? 'border-red-600 bg-red-50'
            : 'border-slate-200 bg-white';

        const badgeColor =
          node.state === 'done'
            ? 'bg-emerald-600'
            : node.state === 'active'
            ? 'bg-red-600'
            : node.state === 'rejected'
            ? 'bg-red-700'
            : 'bg-slate-300';

        return (
          <Animated.View key={node.id} entering={FadeInDown.delay(idx * 55).duration(260)}>
            <Pressable
              onPress={() => onJumpTab?.(node.targetTab)}
              className={`rounded-2xl border-2 p-4 ${borderStyle}`}
            >
              <View className="flex-row items-start justify-between gap-3">
                <View className="flex-row items-start gap-3 flex-1">
                  <View className={`w-10 h-10 rounded-xl items-center justify-center ${badgeColor}`}>
                    {node.state === 'rejected' ? (
                      <XCircle size={18} color="#FFFFFF" />
                    ) : (
                      <Icon size={18} color="#FFFFFF" />
                    )}
                  </View>
                  <View className="flex-1">
                    <View className="flex-row items-center gap-2 flex-wrap">
                      <Text className="text-[11px] font-extrabold text-slate-400">
                        STEP {node.stepNum}
                      </Text>
                      <Text className="text-sm font-extrabold text-slate-900">
                        {node.title}
                      </Text>
                    </View>
                    <Text className="text-[11px] font-bold text-slate-500 mt-0.5">
                      Owner: {node.owner}
                    </Text>
                    <View className="mt-2 bg-white/90 border border-slate-200 rounded-xl px-3 py-2">
                      <Text className="text-xs font-semibold text-slate-800">
                        {node.actorLog}
                      </Text>
                    </View>
                  </View>
                </View>

                <View className="items-end">
                  <View
                    className={`px-2.5 py-1 rounded-full ${
                      node.state === 'done'
                        ? 'bg-emerald-100'
                        : node.state === 'active'
                        ? 'bg-red-100'
                        : node.state === 'rejected'
                        ? 'bg-red-200'
                        : 'bg-slate-100'
                    }`}
                  >
                    <Text
                      className={`text-[10px] font-extrabold uppercase ${
                        node.state === 'done'
                          ? 'text-emerald-800'
                          : node.state === 'active'
                          ? 'text-red-700'
                          : node.state === 'rejected'
                          ? 'text-red-800'
                          : 'text-slate-500'
                      }`}
                    >
                      {node.state === 'done'
                        ? 'Completed'
                        : node.state === 'active'
                        ? 'In Progress'
                        : node.state === 'rejected'
                        ? 'Rejected'
                        : 'Queued'}
                    </Text>
                  </View>
                  {node.timestamp ? (
                    <View className="flex-row items-center gap-1 mt-1.5">
                      <Clock size={11} color="#64748B" />
                      <Text className="text-[10px] text-slate-500">{node.timestamp}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </Pressable>

            {idx < nodes.length - 1 && (
              <View className="items-center py-1">
                <ArrowDown size={16} color="#94A3B8" />
              </View>
            )}
          </Animated.View>
        );
      })}
    </View>
  );
}