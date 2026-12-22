import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, Layout } from 'react-native-reanimated';
import { ChevronDown, ChevronUp, CheckSquare, FileSpreadsheet, Save } from 'lucide-react-native';
import { ChecklistCustomCatalog, ChecklistItem, SecondaryComplianceDoc } from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { useToast } from '@/context/ToastContext';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface ChecklistAccordionProps {
  ecrId: number;
  readOnly: boolean;
  items: ChecklistItem[];
  complianceDocs: SecondaryComplianceDoc[];
  customOptions: ChecklistCustomCatalog[];
  onRefresh: () => void;
}

const SECTION_ORDER = ['HSE', 'ENGINEERING', 'MACHINE_SETTER', 'PRODUCTION_MGR', 'QUALITY', 'PURCHASE'];

export function ChecklistAccordion({
  ecrId,
  readOnly,
  items,
  complianceDocs,
  customOptions,
  onRefresh,
}: ChecklistAccordionProps) {
  const { showToast } = useToast();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ ENGINEERING: true, QUALITY: true });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<{
    applicability: 'APPLICABLE' | 'NA';
    itemLabel: string;
    championName: string;
    targetDate: string;
    initials: string;
    implementationDate: string;
    comments: string;
  }>({
    applicability: 'APPLICABLE',
    itemLabel: '',
    championName: '',
    targetDate: '',
    initials: '',
    implementationDate: '',
    comments: '',
  });

  const grouped = SECTION_ORDER.map((code) => {
    const sectionItems = items.filter((i) => i.sectionCode === code);
    const title = sectionItems[0]?.sectionTitle || code;
    const applicableCount = sectionItems.filter((i) => i.applicability === 'APPLICABLE').length;
    const completedCount = sectionItems.filter(
      (i) =>
        i.applicability === 'APPLICABLE' &&
        !!i.championName &&
        !!i.targetDate &&
        !!i.initials &&
        !!i.implementationDate
    ).length;
    return { code, title, items: sectionItems, applicableCount, completedCount };
  });

  const startEdit = (item: ChecklistItem) => {
    setEditingId(item.id);
    setDraft({
      applicability: item.applicability,
      itemLabel: item.itemLabel,
      championName: item.championName || '',
      targetDate: item.targetDate || '',
      initials: item.initials || '',
      implementationDate: item.implementationDate || '',
      comments: item.comments || '',
    });
  };

  const handleQuickToggle = async (item: ChecklistItem) => {
    if (readOnly) return;
    const next = item.applicability === 'APPLICABLE' ? 'NA' : 'APPLICABLE';
    try {
      await qmsApi.updateChecklistItem(ecrId, item.id, {
        applicability: next,
        itemLabel: item.itemLabel,
        championName: next === 'NA' ? undefined : item.championName,
        targetDate: next === 'NA' ? undefined : item.targetDate,
        initials: next === 'NA' ? undefined : item.initials,
        implementationDate: next === 'NA' ? undefined : item.implementationDate,
        comments: item.comments,
      });
      showToast(`${item.itemLabel} marked ${next}`, 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const handleSectionToggle = async (sectionCode: string, app: 'APPLICABLE' | 'NA') => {
    if (readOnly) return;
    try {
      await qmsApi.toggleChecklistSection(ecrId, sectionCode, app);
      showToast(`Section marked ${app}`, 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const handleSaveRow = async (item: ChecklistItem) => {
    try {
      await qmsApi.updateChecklistItem(ecrId, item.id, {
        applicability: draft.applicability,
        itemLabel: draft.itemLabel,
        championName: draft.championName || undefined,
        targetDate: draft.targetDate || undefined,
        initials: draft.initials || undefined,
        implementationDate: draft.implementationDate || undefined,
        comments: draft.comments || undefined,
      });
      setEditingId(null);
      showToast('Checklist item saved', 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const handleToggleCompliance = async (doc: SecondaryComplianceDoc) => {
    if (readOnly) return;
    try {
      await qmsApi.updateComplianceDoc(ecrId, doc.id, {
        applicable: !doc.applicable,
        notes: doc.notes || (!doc.applicable ? 'Required per change type' : ''),
        fileName: doc.fileName || (!doc.applicable ? `${doc.docCode.toLowerCase()}.xlsx` : ''),
      });
      showToast(`${doc.docLabel} updated`, 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  return (
    <View className="gap-4">
      <View className="bg-slate-900 rounded-xl p-4 flex-row flex-wrap items-center justify-between gap-2">
        <View className="flex-1 min-w-[220px]">
          <Text className="text-white font-bold text-sm">
            6-Department Implementation Checklist (Rule C2 & C5)
          </Text>
          <Text className="text-slate-300 text-xs mt-1">
            All elements appear below. Mark Applicable (✓) or N.A. Every Applicable row requires Champion, Target Date, Initials & Implementation Date before closure.
          </Text>
        </View>
      </View>

      {grouped.map((section) => {
        const isOpen = !!expanded[section.code];
        const allNa = section.applicableCount === 0;
        const sectionCatalog = customOptions.filter((o) => o.sectionCode === section.code);

        return (
          <Animated.View key={section.code} layout={Layout.springify()} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <Pressable
              onPress={() => setExpanded((prev) => ({ ...prev, [section.code]: !prev[section.code] }))}
              className="p-4 flex-row items-center justify-between bg-slate-50 border-b border-slate-100"
            >
              <View className="flex-1">
                <Text className="text-slate-900 font-bold text-sm">{section.title}</Text>
                <Text className="text-slate-500 text-xs mt-0.5">
                  {allNa ? 'Marked N.A. across section' : `${section.completedCount}/${section.applicableCount} applicable rows completed`}
                </Text>
              </View>

              <View className="flex-row items-center gap-2">
                {!readOnly && (
                  <Pressable
                    onPress={() => handleSectionToggle(section.code, allNa ? 'APPLICABLE' : 'NA')}
                    className={`px-2.5 py-1 rounded-lg border ${allNa ? 'bg-white border-slate-300' : 'bg-slate-200 border-slate-300'}`}
                  >
                    <Text className="text-xs font-semibold text-slate-700">
                      {allNa ? 'Enable Section' : 'Mark Section N.A.'}
                    </Text>
                  </Pressable>
                )}
                {isOpen ? <ChevronUp size={18} color="#475569" /> : <ChevronDown size={18} color="#475569" />}
              </View>
            </Pressable>

            {isOpen && (
              <Animated.View entering={FadeIn.duration(180)} className="divide-y divide-slate-100">
                {section.items.map((item) => {
                  const isEditing = editingId === item.id;
                  const missingFields =
                    item.applicability === 'APPLICABLE' &&
                    (!item.championName || !item.targetDate || !item.initials || !item.implementationDate);

                  return (
                    <View key={item.id} className="p-3.5">
                      <View className="flex-row items-center justify-between gap-2 flex-wrap">
                        <Pressable
                          disabled={readOnly}
                          onPress={() => handleQuickToggle(item)}
                          className="flex-row items-center gap-2.5 flex-1 min-w-[200px]"
                        >
                          <View
                            className={`w-5 h-5 rounded items-center justify-center border ${
                              item.applicability === 'APPLICABLE' ? 'bg-emerald-600 border-emerald-600' : 'bg-slate-100 border-slate-300'
                            }`}
                          >
                            {item.applicability === 'APPLICABLE' && <CheckSquare size={13} color="#FFFFFF" />}
                          </View>
                          <View className="flex-1">
                            <Text className={`text-sm font-medium ${item.applicability === 'NA' ? 'text-slate-400' : 'text-slate-900'}`}>
                              {item.itemLabel}
                              {item.otherRow ? ' (Custom / List)' : ''}
                            </Text>
                            {item.applicability === 'APPLICABLE' && (
                              <Text className="text-xs text-slate-500 mt-0.5">
                                Champion: {item.championName || '—'} • Target: {item.targetDate || '—'} • Initials: {item.initials || '—'} • Impl: {item.implementationDate || '—'}
                              </Text>
                            )}
                          </View>
                        </Pressable>

                        <View className="flex-row items-center gap-2">
                          {missingFields && (
                            <View className="bg-amber-50 border border-amber-300 px-2 py-0.5 rounded">
                              <Text className="text-[11px] font-semibold text-amber-800">Fields Required</Text>
                            </View>
                          )}
                          <StatusBadge status={item.applicability} />
                          {!readOnly && (
                            <Pressable onPress={() => (isEditing ? setEditingId(null) : startEdit(item))} className="px-2.5 py-1 rounded-lg bg-slate-100">
                              <Text className="text-xs font-semibold text-slate-700">{isEditing ? 'Cancel' : 'Edit'}</Text>
                            </Pressable>
                          )}
                        </View>
                      </View>

                      {isEditing && (
                        <View className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-200 gap-2.5">
                          {item.otherRow && (
                            <View>
                              <Text className="text-xs font-semibold text-slate-700 mb-1">
                                Custom Cause / Select from Maintained List (Rule C6)
                              </Text>
                              <TextInput
                                value={draft.itemLabel}
                                onChangeText={(v) => setDraft({ ...draft, itemLabel: v })}
                                placeholder="Enter new custom action item"
                                className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                              />
                              {sectionCatalog.length > 0 && (
                                <View className="flex-row flex-wrap gap-1.5 mt-2">
                                  {sectionCatalog.map((opt) => (
                                    <Pressable
                                      key={opt.id}
                                      onPress={() => setDraft({ ...draft, itemLabel: opt.label })}
                                      className="px-2.5 py-1 rounded-full bg-white border border-slate-300"
                                    >
                                      <Text className="text-xs text-slate-700">{opt.label}</Text>
                                    </Pressable>
                                  ))}
                                </View>
                              )}
                            </View>
                          )}

                          <View className="flex-row flex-wrap gap-2">
                            <View className="flex-1 min-w-[140px]">
                              <Text className="text-[11px] font-semibold text-slate-600 mb-1">Champion(s)</Text>
                              <TextInput value={draft.championName} onChangeText={(v) => setDraft({ ...draft, championName: v })} placeholder="e.g. Sourav" className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm" />
                            </View>
                            <View className="flex-1 min-w-[130px]">
                              <Text className="text-[11px] font-semibold text-slate-600 mb-1">Target Date (YYYY-MM-DD)</Text>
                              <TextInput value={draft.targetDate} onChangeText={(v) => setDraft({ ...draft, targetDate: v })} placeholder="2026-12-25" className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm" />
                            </View>
                            <View className="flex-1 min-w-[110px]">
                              <Text className="text-[11px] font-semibold text-slate-600 mb-1">Initials</Text>
                              <TextInput value={draft.initials} onChangeText={(v) => setDraft({ ...draft, initials: v })} placeholder="K.Vamshi" className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm" />
                            </View>
                            <View className="flex-1 min-w-[130px]">
                              <Text className="text-[11px] font-semibold text-slate-600 mb-1">Impl Date (YYYY-MM-DD)</Text>
                              <TextInput value={draft.implementationDate} onChangeText={(v) => setDraft({ ...draft, implementationDate: v })} placeholder="2026-12-28" className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm" />
                            </View>
                          </View>

                          <TextInput value={draft.comments} onChangeText={(v) => setDraft({ ...draft, comments: v })} placeholder="Comments / Validation evidence" className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm" />

                          <View className="flex-row justify-end">
                            <Pressable onPress={() => handleSaveRow(item)} className="flex-row items-center gap-1.5 bg-slate-900 px-4 py-2 rounded-lg">
                              <Save size={14} color="#FFFFFF" />
                              <Text className="text-white text-xs font-semibold">Save Row</Text>
                            </Pressable>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}
              </Animated.View>
            )}
          </Animated.View>
        );
      })}

      <View className="bg-white rounded-2xl border border-slate-200 p-4">
        <View className="flex-row items-center gap-2 mb-3">
          <FileSpreadsheet size={18} color="#0F172A" />
          <Text className="text-slate-900 font-bold text-sm">Secondary Compliance Excel Files (Rule C3)</Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {complianceDocs.map((doc) => (
            <Pressable
              key={doc.id}
              disabled={readOnly}
              onPress={() => handleToggleCompliance(doc)}
              className={`px-3 py-2 rounded-xl border ${doc.applicable ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-50 border-slate-200'}`}
            >
              <Text className={`text-xs font-semibold ${doc.applicable ? 'text-emerald-800' : 'text-slate-600'}`}>
                {doc.applicable ? '✓ ' : ''}
                {doc.docLabel}
              </Text>
              {doc.fileName ? <Text className="text-[10px] text-emerald-700 mt-0.5">Attached: {doc.fileName}</Text> : null}
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}
