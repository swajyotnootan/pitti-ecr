import React, { useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  IndianRupee,
  TrendingUp,
  UserCheck,
} from 'lucide-react-native';
import { DashboardKpis, EcrRecord, MyPendingTasksResponse } from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { AnimatedCard } from '@/components/ui/AnimatedCard';
import { DashboardCharts } from '@/components/ui/DashboardCharts';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { getLocalTodayIso } from '@/components/ui/DatePickerField';

import type { DetailTab } from '@/screens/EcrDetailScreen';

interface DashboardScreenProps {
  plantCode: string;
  onOpenEcr: (id: number, targetTab?: DetailTab) => void;
  onNewEcr: () => void;
  onViewAll: () => void;
}

export function DashboardScreen({ plantCode, onOpenEcr, onNewEcr, onViewAll }: DashboardScreenProps) {
  const { canInitiateEcr, user } = useAuth();
  const { showToast } = useToast();
  const [kpis, setKpis] = useState<DashboardKpis | null>(null);
  const [recentEcrs, setRecentEcrs] = useState<EcrRecord[]>([]);
  const [myTasks, setMyTasks] = useState<MyPendingTasksResponse | null>(null);
  const [trainingRemarksMap, setTrainingRemarksMap] = useState<Record<number, string>>({});
  const [busyTaskKey, setBusyTaskKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    setRefreshing(true);
    try {
      const [kpiRes, listRes, tasksRes] = await Promise.all([
        qmsApi.getKpis(plantCode || undefined),
        qmsApi.listEcrs({ plantCode: plantCode || undefined }),
        qmsApi.getMyTasks(plantCode || undefined).catch(() => null),
      ]);
      setKpis(kpiRes);
      setRecentEcrs(listRes.slice(0, 6));
      setMyTasks(tasksRes);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, [plantCode]);

  const handleCompleteChecklist = async (ecrId: number, itemId: number) => {
    const key = `chk-${itemId}`;
    setBusyTaskKey(key);
    try {
      await qmsApi.completeChecklistItem(ecrId, itemId, {
        implementationDate: getLocalTodayIso(),
      });
      showToast('Checklist action signed & completed', 'success');
      load();
    } catch (e: any) {
      showToast(e?.message || 'Failed to complete checklist task', 'error');
    } finally {
      setBusyTaskKey(null);
    }
  };

  const handleSignTraining = async (ecrId: number, signoffId: number) => {
    const key = `trn-${signoffId}`;
    setBusyTaskKey(key);
    try {
      await qmsApi.signTrainingSignoff(ecrId, signoffId, {
        trainingDate: getLocalTodayIso(),
        remarks: trainingRemarksMap[signoffId]?.trim() || undefined,
      });
      showToast('Training signed & Skill Matrix updated', 'success');
      load();
    } catch (e: any) {
      showToast(e?.message || 'Failed to sign training', 'error');
    } finally {
      setBusyTaskKey(null);
    }
  };

  const totalPendingTasks =
    (myTasks?.leaderReviews.length ?? 0) +
    (myTasks?.approvals.length ?? 0) +
    (myTasks?.checklistTasks.length ?? 0) +
    (myTasks?.trainingSignoffs.length ?? 0);

  return (
    <ScrollView
      className="flex-1 bg-slate-50"
      contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 36 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-3">
        <View>
          <Text className="text-xl font-extrabold text-slate-900">ECR Executive Command Center</Text>
          <Text className="text-slate-500 text-xs mt-0.5">
            {plantCode ? `Plant Scope: ${plantCode}` : 'All Pitti Plants'} • SLA Target: {kpis?.slaTargetDays ?? 10} Days
          </Text>
        </View>
        {canInitiateEcr && (
          <Pressable onPress={onNewEcr} className="bg-red-600 px-4 py-2.5 rounded-xl flex-row items-center gap-2 shadow-sm">
            <Text className="text-xs font-bold text-white">+ Raise New ECR</Text>
          </Pressable>
        )}
      </View>

      {/* KPI Cards */}
      <View className="flex-row flex-wrap gap-3">
        <AnimatedCard delay={40} className="p-4 flex-1 min-w-[160px]">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-xs font-semibold text-slate-500">Total / Open ECRs</Text>
            <FileCheck2 size={16} color="#0F172A" />
          </View>
          <Text className="text-2xl font-extrabold text-slate-900">
            {kpis?.totalEcrs ?? 0}{' '}
            <Text className="text-sm font-semibold text-sky-600">({kpis?.openEcrs ?? 0} open)</Text>
          </Text>
          <Text className="text-[11px] text-slate-400 mt-1">
            {kpis?.customerSharePercent ?? 0}% Customer • {kpis?.internalCount ?? 0} Internal
          </Text>
        </AnimatedCard>

        <AnimatedCard delay={90} className="p-4 flex-1 min-w-[160px]">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-xs font-semibold text-slate-500">Avg Cycle Time</Text>
            <Clock size={16} color="#0284C7" />
          </View>
          <Text className="text-2xl font-extrabold text-slate-900">{kpis?.avgCycleDays ?? 0}d</Text>
          <Text className="text-[11px] text-slate-400 mt-1">
            Overdue (&gt;{kpis?.slaTargetDays ?? 10}d): {kpis?.overdueSlaEcrs ?? 0}
          </Text>
        </AnimatedCard>

        <AnimatedCard delay={140} className="p-4 flex-1 min-w-[160px]">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-xs font-semibold text-slate-500">Target vs Actual</Text>
            <TrendingUp size={16} color="#059669" />
          </View>
          <Text className="text-2xl font-extrabold text-emerald-700">{kpis?.onTimePercent ?? 100}%</Text>
          <Text className="text-[11px] text-slate-400 mt-1">
            {kpis?.onTimeClosedCount ?? 0} of {kpis?.closedEcrs ?? 0} closed on target
          </Text>
        </AnimatedCard>

        <AnimatedCard delay={190} className="p-4 flex-1 min-w-[160px]">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-xs font-semibold text-slate-500">Total Cost Impact</Text>
            <IndianRupee size={16} color="#DC2626" />
          </View>
          <Text className="text-2xl font-extrabold text-slate-900">
            ₹{Number(kpis?.totalCostInr ?? 0).toLocaleString('en-IN')}
          </Text>
                    <Text className="text-[11px] text-slate-400 mt-1">
            Cumulative estimated ECR cost
          </Text>
        </AnimatedCard>
      </View>

      {/* MY PENDING ACTION ITEMS (Approvals + Checklist Tasks + Training Signoffs) */}
      <AnimatedCard delay={215} className="p-4">
        <View className="flex-row flex-wrap items-center justify-between gap-2 mb-3">
          <View className="flex-row items-center gap-2">
            <ClipboardCheck size={17} color="#2563EB" />
            <View>
              <Text className="text-sm font-bold text-slate-900">
                My Pending Action Items ({user?.fullName})
              </Text>
              <Text className="text-[11px] text-slate-500">
                Approvals, Checklist tasks & Training signoffs assigned to your account
              </Text>
            </View>
          </View>
          <View
            className={`px-2.5 py-1 rounded-full border ${
              totalPendingTasks > 0
                ? 'bg-amber-50 border-amber-200'
                : 'bg-emerald-50 border-emerald-200'
            }`}
          >
            <Text
              className={`text-[11px] font-bold ${
                totalPendingTasks > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {totalPendingTasks > 0 ? `${totalPendingTasks} Pending` : 'All Caught Up ✓'}
            </Text>
          </View>
        </View>

        {totalPendingTasks > 0 && (
          <View className="gap-2.5">
            {/* Training Signoffs assigned to logged-in user */}
            {myTasks?.trainingSignoffs.map((t) => (
              <View
                key={`trn-${t.signoffId}`}
                className="gap-2 p-3 border border-blue-200 rounded-xl bg-blue-50/40"
              >
                <View className="flex-row flex-wrap items-center justify-between gap-2">
                  <View className="flex-1 min-w-[210px]">
                    <Text className="text-xs font-bold text-blue-900">
                      Training Signoff Required • ECR {t.ecrNumber} ({t.plantCode})
                    </Text>
                    <Text className="text-[11px] text-slate-600 mt-0.5">
                      {t.partName} • Emp #{t.employeeCode}
                      {t.trainerName ? ` • Trainer: ${t.trainerName}` : ''}
                    </Text>
                  </View>
                  <Pressable
                   onPress={() => onOpenEcr(t.ecrId, 'training')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                  >
                    <Text className="text-[11px] font-semibold text-slate-700">Open ECR</Text>
                  </Pressable>
                </View>

                <View className="flex-row flex-wrap items-center gap-2">
                  <TextInput
                    value={trainingRemarksMap[t.signoffId] ?? ''}
                    onChangeText={(val) =>
                      setTrainingRemarksMap((prev) => ({ ...prev, [t.signoffId]: val }))
                    }
                    placeholder="Training remarks (optional)..."
                    placeholderTextColor="#94A3B8"
                    className="flex-1 min-w-[180px] bg-white border border-slate-300 rounded-lg px-3 h-[34px] text-xs text-slate-900"
                  />
                  <Pressable
                    disabled={busyTaskKey === `trn-${t.signoffId}`}
                    onPress={() => handleSignTraining(t.ecrId, t.signoffId)}
                    className="flex-row items-center gap-1.5 px-3.5 h-[34px] rounded-lg bg-blue-600"
                  >
                    <UserCheck size={13} color="#FFFFFF" />
                    <Text className="text-xs font-bold text-white">
                      {busyTaskKey === `trn-${t.signoffId}` ? 'Signing...' : 'Sign Training Off'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ))}

            {/* Checklist Tasks assigned to logged-in Champion */}
            {myTasks?.checklistTasks.map((c) => (
              <View
                key={`chk-${c.itemId}`}
                className="flex-row flex-wrap items-center justify-between gap-2 p-3 border rounded-xl border-emerald-200 bg-emerald-50/40"
              >
                <View className="flex-1 min-w-[210px]">
                  <Text className="text-xs font-bold text-emerald-950">
                    Checklist Action ({c.sectionTitle}) • ECR {c.ecrNumber}
                  </Text>
                  <Text className="text-[11px] text-slate-700 mt-0.5">
                    {c.itemLabel} • {c.partName}
                    {c.targetDate ? ` • Target: ${c.targetDate}` : ''}
                  </Text>
                </View>
                <View className="flex-row items-center gap-2">
                  <Pressable
                   onPress={() => onOpenEcr(c.ecrId, 'checklist')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                  >
                    <Text className="text-[11px] font-semibold text-slate-700">Open ECR</Text>
                  </Pressable>
                  <Pressable
                    disabled={busyTaskKey === `chk-${c.itemId}`}
                    onPress={() => handleCompleteChecklist(c.ecrId, c.itemId)}
                    className="flex-row items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600"
                  >
                    <CheckCircle2 size={13} color="#FFFFFF" />
                    <Text className="text-xs font-bold text-white">
                      {busyTaskKey === `chk-${c.itemId}` ? 'Signing...' : 'Complete & Sign Initials'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ))}

            {/* Pending Sec 4 Leader Reviews & Sec 5 CFT Approvals */}
            {myTasks?.leaderReviews.map((l) => (
              <Pressable
                key={`ldr-${l.ecrId}-${l.leaderType}`}
                onPress={() => onOpenEcr(l.ecrId, 'overview')}
                className="flex-row items-center justify-between gap-2 p-3 border rounded-xl border-amber-200 bg-amber-50/40"
              >
                <View className="flex-1">
                  <Text className="text-xs font-bold text-amber-950">
                    Feasibility Sign-Off ({l.roleLabel}) • ECR {l.ecrNumber}
                  </Text>
                  <Text className="text-[11px] text-slate-600 mt-0.5">
                    {l.partName} • {l.plantCode}
                  </Text>
                </View>
                <View className="px-3 py-1.5 rounded-lg bg-amber-600">
                  <Text className="text-xs font-bold text-white">Review & Sign →</Text>
                </View>
              </Pressable>
            ))}

            {myTasks?.approvals.map((a) => (
              <Pressable
                key={`app-${a.approvalId}`}
               onPress={() => onOpenEcr(a.ecrId, 'approvals')}
                className="flex-row items-center justify-between gap-2 p-3 border rounded-xl border-slate-200 bg-slate-50"
              >
                <View className="flex-1">
                  <Text className="text-xs font-bold text-slate-900">
                    CFT Approval ({a.departmentTitle}) • ECR {a.ecrNumber}
                  </Text>
                  <Text className="text-[11px] text-slate-600 mt-0.5">
                    {a.partName} • {a.plantCode}
                  </Text>
                </View>
                <View className="px-3 py-1.5 rounded-lg bg-slate-900">
                  <Text className="text-xs font-bold text-white">Approve & Sign →</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </AnimatedCard>

      {/* Existing Checklist Progress, Recent ECRs, and Charts */}
      <AnimatedCard delay={240} className="p-4">
        <Text className="mb-3 text-sm font-bold text-slate-900">Cross-Functional Checklist Execution Progress</Text>
        <View className="gap-3">
          {(kpis?.departmentProgress || []).map((dept) => {
            const pct = dept.applicableCount > 0 ? Math.round((dept.completedCount * 100) / dept.applicableCount) : 100;
            return (
              <View key={dept.department} className="gap-1">
                <View className="flex-row justify-between">
                  <Text className="text-xs font-semibold text-slate-700">{dept.department}</Text>
                  <Text className="text-xs text-slate-500">{dept.completedCount}/{dept.applicableCount} ({pct}%)</Text>
                </View>
                <ProgressBar percent={pct} colorClass={pct === 100 ? 'bg-emerald-600' : 'bg-sky-600'} />
              </View>
            );
          })}
        </View>
      </AnimatedCard>

      <AnimatedCard delay={290} className="p-4">
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-sm font-bold text-slate-900">Recent Engineering Change Requests</Text>
          <Pressable onPress={onViewAll} className="flex-row items-center gap-1">
            <Text className="text-xs font-bold text-blue-600">View Register</Text>
            <ArrowRight size={14} color="#2563EB" />
          </Pressable>
        </View>

                <View className="divide-y divide-slate-100">
          {recentEcrs.map((ecr) => {
            const isClosed = ecr.status === 'CLOSED';
            return (
              <Pressable
                key={ecr.id}
                onPress={() => (isClosed ? onViewAll() : onOpenEcr(ecr.id))}
                className="flex-row flex-wrap items-center justify-between gap-2 py-3"
              >
                <View className="flex-1 min-w-[210px]">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-sm font-bold text-slate-900">ECR {ecr.ecrNumber}</Text>
                    <Text className="text-xs text-slate-400">• {ecr.plantCode}</Text>
                    {ecr.retrospectiveWarning && <AlertTriangle size={13} color="#D97706" />}
                  </View>
                  <Text className="text-slate-700 text-xs font-medium mt-0.5">
                    {ecr.partName} ({ecr.drawingNumber || ecr.partNumber || 'No Drg'}) — {ecr.customerName || 'Internal'}
                  </Text>
                  <Text className="text-slate-400 text-[11px] mt-0.5">
                    Issued: {ecr.issueDate} • Target: {ecr.targetImplementationDate || '—'}
                  </Text>
                </View>
                <View className="flex-row items-center gap-2">
                  <StatusBadge status={ecr.status} />
                  <View
                    className={`px-2.5 py-1 rounded-lg border ${
                      isClosed
                        ? 'bg-emerald-600 border-emerald-600'
                        : 'bg-blue-50 border-blue-200'
                    }`}
                  >
                    <Text
                      className={`text-[11px] font-bold ${
                        isClosed ? 'text-white' : 'text-blue-700'
                      }`}
                    >
                      {isClosed ? 'View in Register' : 'Open →'}
                    </Text>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      </AnimatedCard>

      <DashboardCharts
        statusData={[
          { label: 'Draft', value: recentEcrs.filter((e) => e.status === 'DRAFT').length, color: '#60A5FA' },
          { label: 'Review', value: recentEcrs.filter((e) => e.status === 'FEASIBILITY_REVIEW').length, color: '#3B82F6' },
          { label: 'Approval', value: recentEcrs.filter((e) => e.status === 'PENDING_APPROVAL').length, color: '#2563EB' },
          { label: 'Impl', value: recentEcrs.filter((e) => e.status === 'IMPLEMENTATION').length, color: '#1D4ED8' },
          { label: 'Closed', value: recentEcrs.filter((e) => e.status === 'CLOSED').length, color: '#0F172A' },
        ]}
        plantData={[
          { label: 'KOTHUR', value: recentEcrs.filter((e) => e.plantCode === 'KOTHUR').length, color: '#2563EB' },
          { label: 'AURANG', value: recentEcrs.filter((e) => e.plantCode === 'AURANGABAD').length, color: '#3B82F6' },
          { label: 'PUNE', value: recentEcrs.filter((e) => e.plantCode === 'PUNE').length, color: '#60A5FA' },
        ]}
      />
    </ScrollView>
  );
}