import React, { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { Award, CheckCircle2 } from 'lucide-react-native';
import { EffectivenessCheck, SkillMatrixRecord } from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { AnimatedCard } from '@/components/ui/AnimatedCard';
import { StatusBadge } from '@/components/ui/StatusBadge';

export function SkillMatrixScreen({ plantCode }: { plantCode: string }) {
  const [skills, setSkills] = useState<SkillMatrixRecord[]>([]);
  const [checks, setChecks] = useState<EffectivenessCheck[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [sk, ef] = await Promise.all([
        qmsApi.listSkillMatrix(plantCode || undefined),
        qmsApi.listEffectivenessChecks(),
      ]);
      setSkills(sk);
      setChecks(ef);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [plantCode]);

  return (
    <ScrollView
      className="flex-1 bg-slate-50"
      contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <View>
        <Text className="text-slate-900 font-extrabold text-xl">Competency Skill Matrix & Effectiveness Tracker</Text>
        <Text className="text-slate-500 text-xs mt-0.5">Auto-updated from ECR Training Signoffs (F4) & 6-Month Post-CA Checks (F5)</Text>
      </View>

      <AnimatedCard delay={40} className="p-4 gap-3">
        <View className="flex-row items-center gap-2">
          <Award size={18} color="#DC2626" />
          <Text className="text-slate-900 font-bold text-sm">Employee Operation Competency Records</Text>
        </View>
        <View className="divide-y divide-slate-100">
          {skills.map((s) => (
            <View key={s.id} className="py-2.5 flex-row flex-wrap justify-between items-center gap-2">
              <View>
                <Text className="text-xs font-bold text-slate-900">{s.employeeCode} — {s.employeeName}</Text>
                <Text className="text-[11px] text-slate-500">{s.operationName} • Plant: {s.plantCode} • Last ECR: {s.lastEcrNumber}</Text>
              </View>
              <View className="items-end">
                <View className="bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  <Text className="text-[11px] font-bold text-emerald-800">{s.competencyLevel}</Text>
                </View>
                <Text className="text-[10px] text-slate-400 mt-0.5">Trained {s.trainedDate}</Text>
              </View>
            </View>
          ))}
        </View>
      </AnimatedCard>

      <AnimatedCard delay={90} className="p-4 gap-3">
        <View className="flex-row items-center gap-2">
          <CheckCircle2 size={18} color="#0F172A" />
          <Text className="text-slate-900 font-bold text-sm">Scheduled 6-Month Effectiveness Audits</Text>
        </View>
        <View className="divide-y divide-slate-100">
          {checks.map((c) => (
            <View key={c.id} className="py-2.5 flex-row justify-between items-center gap-2">
              <View className="flex-1">
                <Text className="text-xs font-bold text-slate-900">ECR Record #{c.ecrId} • Due: {c.dueDate}</Text>
                <Text className="text-[11px] text-slate-500 mt-0.5">{c.observations}</Text>
              </View>
              <StatusBadge status={c.result} />
            </View>
          ))}
        </View>
      </AnimatedCard>
    </ScrollView>
  );
}
