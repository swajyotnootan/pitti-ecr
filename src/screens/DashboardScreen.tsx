import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  IndianRupee,
  Layers,
  Plus,
  RefreshCw,
  TrendingUp,
  UserCheck,
} from 'lucide-react-native';
import { DashboardKpis, EcrRecord, MyPendingTasksResponse } from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { AnimatedCard } from '@/components/ui/AnimatedCard';
import { DashboardCharts, MonthlyTrendItem } from '@/components/ui/DashboardCharts';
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

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function DashboardScreen({ plantCode, onOpenEcr, onNewEcr, onViewAll }: DashboardScreenProps) {
  const { canInitiateEcr, user } = useAuth();
  const { showToast } = useToast();
  const [kpis, setKpis] = useState<DashboardKpis | null>(null);
  const [allEcrs, setAllEcrs] = useState<EcrRecord[]>([]);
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
      setAllEcrs(listRes);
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

  const recentEcrs = useMemo(() => allEcrs.slice(0, 6), [allEcrs]);

  const trendData = useMemo<MonthlyTrendItem[]>(() => {
    const now = new Date();
    const buckets: MonthlyTrendItem[] = [];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      buckets.push({
        monthKey: key,
        label: MONTH_NAMES[d.getMonth()],
        count: 0,
        costInr: 0,
      });
    }
    const map = new Map(buckets.map((b) => [b.monthKey, b]));
    for (const ecr of allEcrs) {
      const key = (ecr.issueDate || '').slice(0, 7);
      const target = map.get(key);
      if (target) {
        target.count += 1;
        target.costInr += Number(ecr.totalCostInr || 0);
      }
    }
    return buckets;
  }, [allEcrs]);

  const stageChartData = useMemo(
    () => [
      { label: 'Draft', value: allEcrs.filter((e) => e.status === 'DRAFT').length, color: '#64748B', gradEnd: '#94A3B8' },
      { label: 'Review', value: allEcrs.filter((e) => e.status === 'FEASIBILITY_REVIEW').length, color: '#0284C7', gradEnd: '#38BDF8' },
      { label: 'Approval', value: allEcrs.filter((e) => e.status === 'PENDING_APPROVAL').length, color: '#2563EB', gradEnd: '#60A5FA' },
      { label: 'Impl', value: allEcrs.filter((e) => e.status === 'IMPLEMENTATION').length, color: '#4F46E5', gradEnd: '#818CF8' },
      { label: 'Training', value: allEcrs.filter((e) => e.status === 'TRAINING').length, color: '#D97706', gradEnd: '#FBBF24' },
      { label: 'Closed', value: allEcrs.filter((e) => e.status === 'CLOSED').length, color: '#059669', gradEnd: '#34D399' },
      { label: 'Rejected', value: allEcrs.filter((e) => e.status === 'REJECTED').length, color: '#DC2626', gradEnd: '#F87171' },
    ],
    [allEcrs]
  );

  const plantChartData = useMemo(() => {
    const units = [
      { code: 'KOTHUR', label: 'Kothur Plant', color: '#2563EB' },
      { code: 'AURANGABAD', label: 'Aurangabad Plant', color: '#0EA5E9' },
      { code: 'PUNE', label: 'Pune Plant', color: '#6366F1' },
    ];
    return units.map((u) => {
      const subset = allEcrs.filter((e) => (e.plantCode || '').toUpperCase() === u.code);
      return {
        code: u.code,
        label: u.label,
        total: subset.length,
        open: subset.filter((e) => e.status !== 'CLOSED' && e.status !== 'REJECTED').length,
        closed: subset.filter((e) => e.status === 'CLOSED').length,
        costInr: subset.reduce((sum, e) => sum + Number(e.totalCostInr || 0), 0),
        color: u.color,
      };
    });
  }, [allEcrs]);

  const totalPendingTasks =
    (myTasks?.leaderReviews.length ?? 0) +
    (myTasks?.approvals.length ?? 0) +
    (myTasks?.checklistTasks.length ?? 0) +
    (myTasks?.trainingSignoffs.length ?? 0);

  return (
    <ScrollView
      className="flex-1 bg-slate-50"
      contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 42 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
    >
      {/* Clean MNC Light Executive Header */}
      <View className="flex-row flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
        <View>
          <View className="flex-row items-center gap-2">
            <Text className="text-[22px] font-extrabold tracking-tight text-slate-900">
              ECR Executive Command Center
            </Text>
            <View className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200">
              <Text className="text-[11px] font-bold text-blue-700">
                {plantCode || 'All Pitti Plants'}
              </Text>
            </View>
          </View>
          <Text className="text-xs text-slate-500 mt-0.5">
            Engineering Change Control (MSMFT:F:1602) • Live workflow analytics & SLA governance ({kpis?.slaTargetDays ?? 10}d target)
          </Text>
        </View>

        <View className="flex-row items-center gap-2.5">
          <Pressable
            onPress={load}
            className="flex-row items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 shadow-sm"
          >
            <RefreshCw size={13} color="#475569" />
            <Text className="text-xs font-semibold text-slate-700">Refresh</Text>
          </Pressable>
          {canInitiateEcr && (
            <Pressable
              onPress={onNewEcr}
              className="flex-row items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 shadow-sm"
            >
              <Plus size={14} color="#FFFFFF" />
              <Text className="text-xs font-bold text-white">Raise New ECR</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Top 4 Executive KPI Cards */}
      <View className="flex-row flex-wrap gap-3.5">
        <AnimatedCard delay={30} className="p-4 flex-1 min-w-[205px]">
          <View className="flex-row items-center justify-between mb-2.5">
            <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Total ECR Volume
            </Text>
            <View className="items-center justify-center w-8 h-8 border border-blue-100 rounded-xl bg-blue-50">
              <FileCheck2 size={15} color="#2563EB" />
            </View>
          </View>
          <View className="flex-row items-baseline gap-2">
            <Text className="text-2xl font-extrabold text-slate-900">{kpis?.totalEcrs ?? 0}</Text>
            <View className="px-2 py-0.5 rounded-full bg-blue-50">
              <Text className="text-[11px] font-bold text-blue-700">{kpis?.openEcrs ?? 0} open</Text>
            </View>
          </View>
          <View className="h-1.5 w-full rounded-full bg-slate-100 mt-3 overflow-hidden">
            <View
              style={{
                width: `${
                  (kpis?.totalEcrs ?? 0) > 0
                    ? Math.round(((kpis?.closedEcrs ?? 0) / (kpis?.totalEcrs ?? 1)) * 100)
                    : 0
                }%`,
              }}
              className="h-full bg-blue-600 rounded-full"
            />
          </View>
          <Text className="text-[11px] text-slate-500 mt-1.5">
            {kpis?.customerSharePercent ?? 0}% Customer • {kpis?.internalCount ?? 0} Internal
          </Text>
        </AnimatedCard>

        <AnimatedCard delay={70} className="p-4 flex-1 min-w-[205px]">
          <View className="flex-row items-center justify-between mb-2.5">
            <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Avg Cycle Time
            </Text>
            <View className="items-center justify-center w-8 h-8 border rounded-xl bg-sky-50 border-sky-100">
              <Clock size={15} color="#0284C7" />
            </View>
          </View>
          <View className="flex-row items-baseline gap-2">
            <Text className="text-2xl font-extrabold text-slate-900">{kpis?.avgCycleDays ?? 0}d</Text>
            <View
              className={`px-2 py-0.5 rounded-full ${
                (kpis?.overdueSlaEcrs ?? 0) > 0 ? 'bg-rose-50' : 'bg-emerald-50'
              }`}
            >
              <Text
                className={`text-[11px] font-bold ${
                  (kpis?.overdueSlaEcrs ?? 0) > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {kpis?.overdueSlaEcrs ?? 0} overdue
              </Text>
            </View>
          </View>
          <View className="h-1.5 w-full rounded-full bg-slate-100 mt-3 overflow-hidden">
            <View
              style={{
                width: `${Math.min(
                  100,
                  Math.round(((kpis?.avgCycleDays ?? 0) / Math.max(1, kpis?.slaTargetDays ?? 10)) * 100)
                )}%`,
              }}
              className="h-full rounded-full bg-sky-500"
            />
          </View>
          <Text className="text-[11px] text-slate-500 mt-1.5">
            Target SLA: {kpis?.slaTargetDays ?? 10} calendar days
          </Text>
        </AnimatedCard>

        <AnimatedCard delay={110} className="p-4 flex-1 min-w-[205px]">
          <View className="flex-row items-center justify-between mb-2.5">
            <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              On-Time Closure
            </Text>
            <View className="items-center justify-center w-8 h-8 border rounded-xl bg-emerald-50 border-emerald-100">
              <TrendingUp size={15} color="#059669" />
            </View>
          </View>
          <View className="flex-row items-baseline gap-2">
            <Text className="text-2xl font-extrabold text-emerald-700">
              {kpis?.onTimePercent ?? 100}%
            </Text>
            <Text className="text-xs font-semibold text-slate-500">SLA Met</Text>
          </View>
          <View className="h-1.5 w-full rounded-full bg-slate-100 mt-3 overflow-hidden">
            <View
              style={{ width: `${Math.min(100, kpis?.onTimePercent ?? 100)}%` }}
              className="h-full rounded-full bg-emerald-600"
            />
          </View>
          <Text className="text-[11px] text-slate-500 mt-1.5">
            {kpis?.onTimeClosedCount ?? 0} of {kpis?.closedEcrs ?? 0} closed on target
          </Text>
        </AnimatedCard>

        <AnimatedCard delay={150} className="p-4 flex-1 min-w-[205px]">
          <View className="flex-row items-center justify-between mb-2.5">
            <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Total Cost Impact
            </Text>
            <View className="items-center justify-center w-8 h-8 border rounded-xl bg-rose-50 border-rose-100">
              <IndianRupee size={15} color="#DC2626" />
            </View>
          </View>
          <Text className="text-2xl font-extrabold text-slate-900">
            ₹{Number(kpis?.totalCostInr ?? 0).toLocaleString('en-IN')}
          </Text>
          <View className="h-1.5 w-full rounded-full bg-rose-100 mt-3 overflow-hidden">
            <View className="w-2/3 h-full rounded-full bg-rose-500" />
          </View>
          <Text className="text-[11px] text-slate-500 mt-1.5">
            Cumulative rework, scrap & tooling cost
          </Text>
        </AnimatedCard>
      </View>

      {/* Executive Analytics Graphs */}
      <DashboardCharts
        trendData={trendData}
        statusData={stageChartData}
        plantData={plantChartData}
        onTimePercent={kpis?.onTimePercent ?? 100}
        avgCycleDays={kpis?.avgCycleDays ?? 0}
        slaTargetDays={kpis?.slaTargetDays ?? 10}
        overdueCount={kpis?.overdueSlaEcrs ?? 0}
        customerCount={kpis?.customerDrivenCount ?? 0}
        internalCount={kpis?.internalCount ?? 0}
      />

      {/* Operational Split: Action Queue + Checklist Execution */}
      <View className="flex-row flex-wrap gap-4">
        <AnimatedCard delay={190} className="p-5 flex-[1.2] min-w-[320px]">
          <View className="flex-row flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
            <View className="flex-row items-center gap-2.5">
              <View className="items-center justify-center w-8 h-8 border border-blue-100 rounded-xl bg-blue-50">
                <ClipboardCheck size={15} color="#2563EB" />
              </View>
              <View>
                <Text className="text-sm font-bold text-slate-900">My Pending Action Items</Text>
                <Text className="text-[11px] text-slate-500">
                  Assigned to {user?.fullName} • Sign-offs & reviews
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

          {totalPendingTasks === 0 ? (
            <View className="items-center justify-center py-8 border border-dashed rounded-xl bg-slate-50 border-slate-200">
              <CheckCircle2 size={22} color="#059669" />
              <Text className="mt-2 text-xs font-bold text-slate-700">Action Queue Clear</Text>
              <Text className="text-[11px] text-slate-400 mt-0.5">
                No approvals, checklist items, or training signoffs pending.
              </Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {myTasks?.trainingSignoffs.map((t) => (
                <View
                  key={`trn-${t.signoffId}`}
                  className="gap-2 p-3 border border-blue-200 rounded-xl bg-blue-50/40"
                >
                  <View className="flex-row flex-wrap items-center justify-between gap-2">
                    <View className="flex-1 min-w-[200px]">
                      <Text className="text-xs font-bold text-blue-950">
                        Training Signoff • ECR {t.ecrNumber} ({t.plantCode})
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
                      className="flex-1 min-w-[160px] bg-white border border-slate-300 rounded-lg px-3 h-[34px] text-xs text-slate-900"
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

              {myTasks?.checklistTasks.map((c) => (
                <View
                  key={`chk-${c.itemId}`}
                  className="flex-row flex-wrap items-center justify-between gap-2 p-3 border rounded-xl border-emerald-200 bg-emerald-50/40"
                >
                  <View className="flex-1 min-w-[200px]">
                    <Text className="text-xs font-bold text-emerald-950">
                      Checklist ({c.sectionTitle}) • ECR {c.ecrNumber}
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
                      <Text className="text-[11px] font-semibold text-slate-700">Open</Text>
                    </Pressable>
                    <Pressable
                      disabled={busyTaskKey === `chk-${c.itemId}`}
                      onPress={() => handleCompleteChecklist(c.ecrId, c.itemId)}
                      className="flex-row items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600"
                    >
                      <CheckCircle2 size={13} color="#FFFFFF" />
                      <Text className="text-xs font-bold text-white">
                        {busyTaskKey === `chk-${c.itemId}` ? 'Signing...' : 'Complete & Sign'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))}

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

        <AnimatedCard delay={220} className="p-5 flex-1 min-w-[290px]">
          <View className="flex-row items-center gap-2.5 pb-3 mb-3 border-b border-slate-100">
            <View className="items-center justify-center w-8 h-8 border border-indigo-100 rounded-xl bg-indigo-50">
              <Layers size={15} color="#4F46E5" />
            </View>
            <View>
              <Text className="text-sm font-bold text-slate-900">Cross-Functional Readiness</Text>
              <Text className="text-[11px] text-slate-500">Department checklist completion</Text>
            </View>
          </View>

          <View className="gap-3.5">
            {(kpis?.departmentProgress || []).length === 0 ? (
              <Text className="py-6 text-xs text-center text-slate-400">
                No applicable department checklist data yet.
              </Text>
            ) : (
              (kpis?.departmentProgress || []).map((dept) => {
                const pct =
                  dept.applicableCount > 0
                    ? Math.round((dept.completedCount * 100) / dept.applicableCount)
                    : 100;
                return (
                  <View key={dept.department} className="gap-1.5">
                    <View className="flex-row items-center justify-between">
                      <Text className="flex-1 pr-2 text-xs font-semibold text-slate-700" numberOfLines={1}>
                        {dept.department}
                      </Text>
                      <Text className="text-[11px] font-bold text-slate-700">
                        {dept.completedCount}/{dept.applicableCount}{' '}
                        <Text className={pct === 100 ? 'text-emerald-600' : 'text-blue-600'}>
                          ({pct}%)
                        </Text>
                      </Text>
                    </View>
                    <ProgressBar
                      percent={pct}
                      colorClass={pct === 100 ? 'bg-emerald-600' : 'bg-blue-600'}
                    />
                  </View>
                );
              })
            )}
          </View>
        </AnimatedCard>
      </View>

      {/* Clean MNC Data Table: Recent ECR Register */}
      <AnimatedCard delay={260} className="overflow-hidden">
        <View className="flex-row items-center justify-between px-5 py-4 border-b border-slate-100">
          <View>
            <Text className="text-sm font-bold text-slate-900">
              Recent Engineering Change Requests
            </Text>
            <Text className="text-[11px] text-slate-500">Latest 6 records in active plant scope</Text>
          </View>
          <Pressable
            onPress={onViewAll}
            className="flex-row items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
          >
            <Text className="text-xs font-bold text-slate-700">View Full Register</Text>
            <ArrowRight size={13} color="#334155" />
          </Pressable>
        </View>

        {/* Table Header */}
        <View className="flex-row items-center px-5 py-2.5 bg-slate-50/90 border-b border-slate-200/80">
          <Text className="w-28 text-[10px] font-bold uppercase tracking-wider text-slate-500">ECR #</Text>
          <Text className="flex-[1.5] text-[10px] font-bold uppercase tracking-wider text-slate-500">Part & Drawing</Text>
          <Text className="flex-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Customer</Text>
          <Text className="w-28 text-[10px] font-bold uppercase tracking-wider text-slate-500">Target Date</Text>
          <Text className="w-36 text-[10px] font-bold uppercase tracking-wider text-slate-500">Status</Text>
          <Text className="w-24 text-right text-[10px] font-bold uppercase tracking-wider text-slate-500">Action</Text>
        </View>

        <View className="divide-y divide-slate-100">
          {recentEcrs.map((ecr) => {
            const isClosed = ecr.status === 'CLOSED';
            return (
              <Pressable
                key={ecr.id}
                onPress={() => (isClosed ? onViewAll() : onOpenEcr(ecr.id))}
                className="flex-row items-center px-5 py-3"
              >
                <View className="pr-2 w-28">
                  <View className="flex-row items-center gap-1">
                    <Text className="text-xs font-bold text-slate-900">{ecr.ecrNumber}</Text>
                    {ecr.retrospectiveWarning && <AlertTriangle size={12} color="#D97706" />}
                  </View>
                  <Text className="text-[10px] text-slate-400">{ecr.plantCode}</Text>
                </View>

                <View className="flex-[1.5] pr-2">
                  <Text className="text-xs font-semibold text-slate-800" numberOfLines={1}>
                    {ecr.partName}
                  </Text>
                  <Text className="text-[10px] text-slate-400" numberOfLines={1}>
                    Drg: {ecr.drawingNumber || ecr.partNumber || '—'}
                  </Text>
                </View>

                <Text className="flex-1 pr-2 text-xs text-slate-600" numberOfLines={1}>
                  {ecr.customerName || 'Internal'}
                </Text>

                <Text className="text-xs w-28 text-slate-600">
                  {ecr.targetImplementationDate || ecr.issueDate}
                </Text>

                <View className="items-start w-36">
                  <StatusBadge status={ecr.status} />
                </View>

                <View className="items-end w-24">
                  <View
                    className={`px-2.5 py-1 rounded-lg border ${
                      isClosed
                        ? 'bg-emerald-600 border-emerald-600'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    <Text
                      className={`text-[11px] font-bold ${
                        isClosed ? 'text-white' : 'text-slate-700'
                      }`}
                    >
                      {isClosed ? 'View' : 'Open →'}
                    </Text>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      </AnimatedCard>
    </ScrollView>
  );
}