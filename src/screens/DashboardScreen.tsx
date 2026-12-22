import React, { useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { AlertTriangle, ArrowRight, Clock, FileCheck2, IndianRupee, TrendingUp } from 'lucide-react-native';
import { DashboardKpis, EcrRecord } from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { AnimatedCard } from '@/components/ui/AnimatedCard';
import { DashboardCharts } from '@/components/ui/DashboardCharts';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useAuth } from '@/context/AuthContext';

interface DashboardScreenProps {
  plantCode: string;
  onOpenEcr: (id: number) => void;
  onNewEcr: () => void;
  onViewAll: () => void;
}

export function DashboardScreen({ plantCode, onOpenEcr, onNewEcr, onViewAll }: DashboardScreenProps) {
  const { canInitiateEcr } = useAuth();
  const [kpis, setKpis] = useState<DashboardKpis | null>(null);
  const [recentEcrs, setRecentEcrs] = useState<EcrRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    setRefreshing(true);
    try {
      const [kpiRes, listRes] = await Promise.all([
        qmsApi.getKpis(plantCode || undefined),
        qmsApi.listEcrs({ plantCode: plantCode || undefined }),
      ]);
      setKpis(kpiRes);
      setRecentEcrs(listRes.slice(0, 6));
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => { load(); }, [plantCode]);

  return (
    <ScrollView
      className="flex-1 bg-slate-50"
      contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 36 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-3">
        <View>
          <Text className="text-slate-900 font-extrabold text-xl">ECR Executive Command Center</Text>
          <Text className="text-slate-500 text-xs mt-0.5">
            {plantCode ? `Plant Scope: ${plantCode}` : 'All Pitti Plants'} • SLA Target: {kpis?.slaTargetDays ?? 10} Days
          </Text>
        </View>
        {canInitiateEcr && (
          <Pressable onPress={onNewEcr} className="bg-red-600 px-4 py-2.5 rounded-xl flex-row items-center gap-2 shadow-sm">
            <Text className="text-white font-bold text-xs">+ Raise New ECR</Text>
          </Pressable>
        )}
      </View>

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
          <Text className="text-[11px] text-amber-700 mt-1">
            {kpis?.pendingEffectivenessChecks ?? 0} 6-mo Effectiveness Check(s) due
          </Text>
        </AnimatedCard>
      </View>

      <AnimatedCard delay={240} className="p-4">
        <Text className="text-slate-900 font-bold text-sm mb-3">Cross-Functional Checklist Execution Progress</Text>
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
          <Text className="text-slate-900 font-bold text-sm">Recent Engineering Change Requests</Text>
          <Pressable onPress={onViewAll} className="flex-row items-center gap-1">
            <Text className="text-blue-600 text-xs font-bold">View Register</Text>
            <ArrowRight size={14} color="#2563EB" />
          </Pressable>
        </View>

        <View className="divide-y divide-slate-100">
          {recentEcrs.map((ecr) => (
            <Pressable key={ecr.id} onPress={() => onOpenEcr(ecr.id)} className="py-3 flex-row flex-wrap items-center justify-between gap-2">
              <View className="flex-1 min-w-[210px]">
                <View className="flex-row items-center gap-2">
                  <Text className="text-slate-900 font-bold text-sm">ECR {ecr.ecrNumber}</Text>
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
              <StatusBadge status={ecr.status} />
            </Pressable>
          ))}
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
