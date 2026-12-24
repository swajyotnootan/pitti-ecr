import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ArrowRight, Eye, FileText, MessageSquare, Search } from 'lucide-react-native';
import { EcrDetailBundle, EcrRecord, UserSummary } from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { getStoredToken } from '@/services/apiClient';
import { generateEcrPdf } from '@/utils/ecrPdfGenerator';
import { useToast } from '@/context/ToastContext';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EcrFormPreviewModal } from '@/components/ecr/EcrFormPreviewModal';

const STATUS_FILTERS = [
  '',
  'FEASIBILITY_REVIEW',
  'PENDING_APPROVAL',
  'IMPLEMENTATION',
  'TRAINING',
  'CLOSED',
  'REJECTED',
];

export function EcrListScreen({
  plantCode,
  onOpenEcr,
  onOpenForum,
}: {
  plantCode: string;
  onOpenEcr: (id: number) => void;
  onOpenForum?: (id: number) => void;
}) {
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [source, setSource] = useState('');
  const [items, setItems] = useState<EcrRecord[]>([]);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(false);

  const [previewBundle, setPreviewBundle] = useState<EcrDetailBundle | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<number | null>(null);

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

  useEffect(() => {
    load();
  }, [plantCode, status, source]);

  const handleOpenPreview = async (ecrId: number) => {
    setPreviewLoadingId(ecrId);
    try {
      const [bundle, userDir] = await Promise.all([
        qmsApi.getEcrBundle(ecrId),
        users.length > 0 ? Promise.resolve(users) : qmsApi.listUsers().catch(() => []),
      ]);
      if (userDir.length > 0 && users.length === 0) {
        setUsers(userDir);
      }
      setPreviewBundle(bundle);
    } catch (e: any) {
      showToast(e?.message || 'Failed to load ECR preview', 'error');
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const handleDownloadPreviewPdf = async () => {
    if (!previewBundle) return;
    const r = previewBundle.record;
    try {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const token = await getStoredToken();
        const url = qmsApi.getEcrReportPdfUrl(r.id);
        const resp = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (resp.ok) {
          const blob = await resp.blob();
          const blobUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = `ECR-${r.ecrNumber}-MSMFT-F-1602.pdf`;
          a.click();
          URL.revokeObjectURL(blobUrl);
          showToast('4-Page Official PDF downloaded', 'success');
          return;
        }
      }
      await generateEcrPdf(previewBundle);
    } catch (e: any) {
      showToast(`PDF Export failed: ${e.message}`, 'error');
    }
  };

  const handleRowPress = (ecr: EcrRecord) => {
    if (ecr.status === 'CLOSED') {
      handleOpenPreview(ecr.id);
      return;
    }
    onOpenEcr(ecr.id);
  };

  return (
    <View className="flex-1 w-full bg-slate-100/70">
      <ScrollView
        className="flex-1 w-full"
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40, width: '100%' }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      >
        {/* Clean Search & Filter Bar */}
        <View className="w-full overflow-hidden bg-white border shadow-sm rounded-2xl border-slate-200">
          <View style={{ backgroundColor: '#27272A' }} className="h-1" />
          <View className="gap-3 p-4">
            <View className="flex-row flex-wrap items-center justify-between gap-3">
              <View className="flex-row items-center gap-2.5">
                <View
                  style={{ backgroundColor: '#27272A' }}
                  className="items-center justify-center w-9 h-9 rounded-xl"
                >
                  <FileText size={16} color="#FFFFFF" />
                </View>
                <View>
                  <Text className="text-base font-extrabold text-slate-900">
                    ECR Register
                  </Text>
                  <Text className="text-xs text-slate-500">
                    {items.length} record{items.length === 1 ? '' : 's'}
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 flex-1 min-w-[260px] max-w-xl">
                <Search size={15} color="#64748B" />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  onSubmitEditing={load}
                  placeholder="Search ECR #, Drawing #, Part, or Customer..."
                  placeholderTextColor="#94A3B8"
                  className="flex-1 py-2 text-xs text-slate-900"
                />
                <Pressable
                  onPress={load}
                  style={{ backgroundColor: '#27272A' }}
                  className="px-3.5 py-1.5 rounded-lg"
                >
                  <Text className="text-xs font-bold text-white">Search</Text>
                </Pressable>
              </View>
            </View>

            {/* Compact Filter Pills */}
            <View className="flex-row flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
              {STATUS_FILTERS.map((s) => (
                <Pressable
                  key={s || 'ALL'}
                  onPress={() => setStatus(s)}
                  className={`px-3 py-1.5 rounded-lg border ${
                    status === s
                      ? 'bg-red-600 border-red-600'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Text
                    className={`text-[11px] font-bold ${
                      status === s ? 'text-white' : 'text-slate-600'
                    }`}
                  >
                    {s ? s.replace(/_/g, ' ') : 'All Statuses'}
                  </Text>
                </Pressable>
              ))}
              <View className="w-[1px] h-5 bg-slate-200 mx-1" />
              {['', 'CUSTOMER', 'INTERNAL'].map((src) => (
                <Pressable
                  key={src || 'SRC_ALL'}
                  onPress={() => setSource(src)}
                  style={
                    source === src
                      ? { backgroundColor: '#27272A', borderColor: '#27272A' }
                      : undefined
                  }
                  className={`px-3 py-1.5 rounded-lg border ${
                    source === src ? '' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Text
                    className={`text-[11px] font-bold ${
                      source === src ? 'text-white' : 'text-slate-600'
                    }`}
                  >
                    {src || 'All Sources'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        {/* Clean Full-Width Table */}
        <View className="w-full overflow-hidden bg-white border shadow-sm rounded-2xl border-slate-200">
          {/* Warm Charcoal Table Header */}
          <View
            style={{ backgroundColor: '#27272A' }}
            className="flex-row items-center px-5 py-3"
          >
            <Text
              style={{ width: '14%' }}
              className="text-[10.5px] font-bold uppercase tracking-wider text-slate-200"
            >
              ECR #
            </Text>
            <Text
              style={{ flex: 1, minWidth: 180 }}
              className="text-[10.5px] font-bold uppercase tracking-wider text-slate-200 pr-3"
            >
              Part &amp; Drawing
            </Text>
            <Text
              style={{ width: '18%' }}
              className="text-[10.5px] font-bold uppercase tracking-wider text-slate-200 pr-3"
            >
              Customer
            </Text>
            <Text
              style={{ width: '12%' }}
              className="text-[10.5px] font-bold uppercase tracking-wider text-slate-200"
            >
              Issue Date
            </Text>
            <Text
              style={{ width: '15%' }}
              className="text-[10.5px] font-bold uppercase tracking-wider text-slate-200 text-center"
            >
              Status
            </Text>
                        <Text
              style={{ width: 162 }}
              className="text-[10.5px] font-bold uppercase tracking-wider text-slate-200 text-center"
            >
              Action
            </Text>
          </View>

          {items.length === 0 ? (
            <View className="items-center justify-center py-12 bg-white">
              <Text className="text-xs font-semibold text-slate-400">
                {loading ? 'Loading ECR records...' : 'No ECR records found.'}
              </Text>
            </View>
          ) : (
            <View className="w-full bg-white">
              {items.map((ecr, idx) => {
                const isClosed = ecr.status === 'CLOSED';
                const isLoadingPreview = previewLoadingId === ecr.id;

                return (
                  <Pressable
                    key={ecr.id}
                    onPress={() => handleRowPress(ecr)}
                    className={`w-full flex-row items-center px-5 py-3.5 ${
                      idx < items.length - 1 ? 'border-b border-slate-100' : ''
                    } ${idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'} hover:bg-blue-50/35`}
                  >
                    {/* ECR # & Plant */}
                    <View style={{ width: '14%' }} className="pr-2">
                      <Text className="text-xs font-extrabold text-slate-900">
                        ECR {ecr.ecrNumber}
                      </Text>
                      <Text className="text-[10.5px] font-semibold text-slate-400 mt-0.5">
                        {ecr.plantCode}
                      </Text>
                    </View>

                    {/* Part & Drawing */}
                    <View style={{ flex: 1, minWidth: 180 }} className="pr-3">
                      <Text className="text-xs font-bold text-slate-800" numberOfLines={1}>
                        {ecr.partName}
                      </Text>
                      <Text className="text-[11px] text-slate-500 mt-0.5" numberOfLines={1}>
                        Drg: {ecr.drawingNumber || '—'}
                      </Text>
                    </View>

                    {/* Customer */}
                    <View style={{ width: '18%' }} className="pr-3">
                      <Text className="text-xs font-medium text-slate-700" numberOfLines={1}>
                        {ecr.customerName || 'Internal'}
                      </Text>
                    </View>

                    {/* Issue Date */}
                    <View style={{ width: '12%' }}>
                      <Text className="text-xs text-slate-600">{ecr.issueDate}</Text>
                    </View>

                    {/* Status */}
                    <View style={{ width: '15%' }} className="items-center justify-center">
                      <StatusBadge status={ecr.status} />
                    </View>

                                        {/* Action */}
                    <View style={{ width: 162 }} className="flex-row items-center justify-center gap-2">
                      {isClosed ? (
                        <Pressable
                          disabled={isLoadingPreview}
                          onPress={(e: any) => {
                            e?.stopPropagation?.();
                            handleOpenPreview(ecr.id);
                          }}
                          className="flex-row items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 shadow-sm w-[92px]"
                        >
                          {isLoadingPreview ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Eye size={13} color="#FFFFFF" />
                          )}
                          <Text className="text-[11px] font-bold text-white">
                            {isLoadingPreview ? '...' : 'View'}
                          </Text>
                        </Pressable>
                      ) : (
                        <Pressable
                          onPress={(e: any) => {
                            e?.stopPropagation?.();
                            onOpenEcr(ecr.id);
                          }}
                          className="flex-row items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 hover:bg-blue-100 w-[92px]"
                        >
                          <Text className="text-[11px] font-bold text-blue-700">Open</Text>
                          <ArrowRight size={12} color="#1D4ED8" />
                        </Pressable>
                      )}

                      {onOpenForum && (
                        <Pressable
                          onPress={(e: any) => {
                            e?.stopPropagation?.();
                            onOpenForum(ecr.id);
                          }}
                          className="items-center justify-center border w-9 h-9 rounded-xl bg-slate-100 border-slate-200 hover:bg-sky-50 hover:border-blue-300"
                          accessibilityLabel={`Open Forum for ECR ${ecr.ecrNumber}`}
                        >
                          <MessageSquare size={15} color="#2563EB" />
                        </Pressable>
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Closed ECR Official 4-Page Preview Modal */}
      {previewBundle && (
        <EcrFormPreviewModal
          visible={!!previewBundle}
          bundle={previewBundle}
          users={users}
          onClose={() => setPreviewBundle(null)}
          onDownloadPdf={handleDownloadPreviewPdf}
        />
      )}
    </View>
  );
}