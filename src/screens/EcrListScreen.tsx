import React, { useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { Search, SlidersHorizontal } from 'lucide-react-native';
import { EcrRecord } from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { AnimatedCard } from '@/components/ui/AnimatedCard';
import { StatusBadge } from '@/components/ui/StatusBadge';

const STATUS_FILTERS = ['', 'FEASIBILITY_REVIEW', 'PENDING_APPROVAL', 'IMPLEMENTATION', 'TRAINING', 'CLOSED', 'REJECTED'];

export function EcrListScreen({ plantCode, onOpenEcr }: { plantCode: string; onOpenEcr: (id: number) => void }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [source, setSource] = useState('');
  const [items, setItems] = useState<EcrRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await qmsApi.listEcrs({
        plantCode: plantCode || undefined,
        status: status || undefined,
        source: source || undefined,
        q: query.trim() || undefined,
      });
      setItems(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [plantCode, status, source]);

  return (
    <ScrollView
      className="flex-1 bg-slate-50"
      contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 36 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-3">
        <View className="flex-row items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3">
          <Search size={16} color="#64748B" />
          <TextInput value={query} onChangeText={setQuery} onSubmitEditing={load} placeholder="Search ECR #, Drawing #, Part Name, Part #, or Customer..." className="flex-1 py-2.5 text-sm text-slate-900" />
          <Pressable onPress={load} className="bg-slate-900 px-3 py-1.5 rounded-lg">
            <Text className="text-white text-xs font-semibold">Search</Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row items-center gap-1.5">
            <SlidersHorizontal size={14} color="#64748B" />
            {STATUS_FILTERS.map((s) => (
              <Pressable
                key={s || 'ALL'}
                onPress={() => setStatus(s)}
                className={`px-3 py-1.5 rounded-full border ${status === s ? 'bg-red-600 border-red-600' : 'bg-slate-50 border-slate-200'}`}
              >
                <Text className={`text-xs font-semibold ${status === s ? 'text-white' : 'text-slate-600'}`}>
                  {s ? s.replace('_', ' ') : 'All Statuses'}
                </Text>
              </Pressable>
            ))}
            {['', 'CUSTOMER', 'INTERNAL'].map((src) => (
              <Pressable
                key={src || 'SRC_ALL'}
                onPress={() => setSource(src)}
                className={`px-3 py-1.5 rounded-full border ${source === src ? 'bg-slate-900 border-slate-900' : 'bg-slate-50 border-slate-200'}`}
              >
                <Text className={`text-xs font-semibold ${source === src ? 'text-white' : 'text-slate-600'}`}>
                  {src || 'All Sources'}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </View>

      {items.map((ecr, idx) => (
        <AnimatedCard key={ecr.id} delay={idx * 35} onPress={() => onOpenEcr(ecr.id)} className="p-4">
          <View className="flex-row items-start justify-between gap-2">
            <View className="flex-1">
              <View className="flex-row items-center gap-2 flex-wrap">
                <Text className="text-slate-900 font-extrabold text-base">ECR {ecr.ecrNumber}</Text>
                <View className="px-2 py-0.5 rounded bg-slate-100">
                  <Text className="text-[11px] font-bold text-slate-600">{ecr.changeSource} • {ecr.plantCode}</Text>
                </View>
              </View>
              <Text className="text-slate-800 font-semibold text-sm mt-1">{ecr.partName}</Text>
              <Text className="text-slate-500 text-xs mt-0.5">
                Drg: {ecr.drawingNumber || '—'} • Part#: {ecr.partNumber || '—'} • Customer: {ecr.customerName || 'Internal'}
              </Text>
              <Text className="text-slate-600 text-xs mt-2" numberOfLines={2}>{ecr.changeDescription}</Text>
            </View>
            <StatusBadge status={ecr.status} />
          </View>

          <View className="flex-row flex-wrap items-center justify-between mt-3 pt-2.5 border-t border-slate-100">
            <Text className="text-[11px] text-slate-400">Originator: {ecr.originatorName} • Issue: {ecr.issueDate}</Text>
            <Text className="text-[11px] font-semibold text-slate-600">
              Target: {ecr.targetImplementationDate || '—'} • Cost: ₹{Number(ecr.totalCostInr || 0).toLocaleString('en-IN')}
            </Text>
          </View>
        </AnimatedCard>
      ))}
    </ScrollView>
  );
}
