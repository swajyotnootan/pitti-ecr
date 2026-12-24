import React, { useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, Layout } from 'react-native-reanimated';
import {
  Check,
  ChevronDown,
  ChevronUp,
  CheckSquare,
  FileSpreadsheet,
  Save,
  Search,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react-native';
import {
  ChecklistCustomCatalog,
  ChecklistItem,
  SecondaryComplianceDoc,
  UserSummary,
} from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DatePickerField, getLocalTodayIso } from '@/components/ui/DatePickerField';

interface ChecklistAccordionProps {
  ecrId: number;
  readOnly: boolean;
  items: ChecklistItem[];
  complianceDocs: SecondaryComplianceDoc[];
  customOptions: ChecklistCustomCatalog[];
  users?: UserSummary[];
  plantCode?: string;
  defaultTargetDate?: string;
  ecrMeta?: {
    ecrNumber: string;
    issueDate: string;
    partName: string;
    drawingNumber?: string;
    plantCode: string;
    formatNo: string;
    formatRev: string;
  };
  onRefresh: () => void;
}
interface ItemDraft {
  applicability: 'APPLICABLE' | 'NA';
  itemLabel: string;
  championName: string;
  targetDate: string;
  initials: string;
  implementationDate: string;
  comments: string;
  dirty?: boolean;
}

const SECTION_ORDER = ['HSE', 'ENGINEERING', 'MACHINE_SETTER', 'PRODUCTION_MGR', 'QUALITY', 'PURCHASE'];

const SECTION_RECOMMENDED_ROLES: Record<string, string[]> = {
  HSE: ['HSE', 'ENGINEERING', 'HOD_QA'],
  ENGINEERING: ['ENGINEERING', 'ENGINEERING_MGR'],
  MACHINE_SETTER: ['PRODUCTION', 'ENGINEERING'],
  PRODUCTION_MGR: ['PRODUCTION'],
  QUALITY: ['QUALITY', 'HOD_QA'],
  PURCHASE: ['PURCHASE'],
};

const SECTION_OWNER_ROLES: Record<string, string[]> = {
  HSE: ['HSE'],
  ENGINEERING: ['ENGINEERING', 'ENGINEERING_MGR'],
  MACHINE_SETTER: ['PRODUCTION'],
  PRODUCTION_MGR: ['PRODUCTION'],
  QUALITY: ['QUALITY', 'HOD_QA'],
  PURCHASE: ['PURCHASE'],
};
function deriveInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 3).toUpperCase();
  return parts.map((p) => `${p[0].toUpperCase()}.`).join('');
}

export function ChecklistAccordion({
  ecrId,
  readOnly,
  items,
  complianceDocs,
  customOptions,
  users: propUsers,
  plantCode,
  defaultTargetDate,
  ecrMeta,
  onRefresh,
}: ChecklistAccordionProps) {
  const { user: currentUser } = useAuth();

      const canAssignChecklist =
    !readOnly &&
    !!currentUser &&
    currentUser.role === 'ENGINEERING_MGR';
  const { showToast } = useToast();
  const [users, setUsers] = useState<UserSummary[]>(propUsers || []);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    ENGINEERING: true,
    QUALITY: true,
  });

    const canViewAllSections =
    canAssignChecklist ||
    (!!currentUser && ['PLANT_HEAD', 'GM', 'ADMIN'].includes(currentUser.role));

    
  const [drafts, setDrafts] = useState<Record<number, ItemDraft>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [autoFillingTarget, setAutoFillingTarget] = useState<string | null>(null);

  // Champion Picker Modal state
  const [pickerItem, setPickerItem] = useState<ChecklistItem | null>(null);
  const [pickerQuery, setPickerQuery] = useState('');

  useEffect(() => {
    if (propUsers && propUsers.length > 0) {
      setUsers(propUsers.filter((u) => u.active !== false));
    } else {
      qmsApi
        .listUsers()
        .then((list) => setUsers(list.filter((u) => u.active !== false)))
        .catch(() => {});
    }
  }, [propUsers]);

  useEffect(() => {
    const next: Record<number, ItemDraft> = {};
    for (const it of items) {
      next[it.id] = {
        applicability: it.applicability,
        itemLabel: it.itemLabel,
        championName: it.championName || '',
        targetDate: it.targetDate || '',
        initials: it.initials || '',
        implementationDate: it.implementationDate || '',
        comments: it.comments || '',
        dirty: false,
      };
    }
    setDrafts(next);
  }, [items]);

  const updateDraft = (itemId: number, patch: Partial<ItemDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], ...patch, dirty: true },
    }));
  };

  const findUserByName = (name?: string) => {
    if (!name?.trim()) return undefined;
    const target = name.trim().toLowerCase();
    return users.find((u) => u.fullName?.trim().toLowerCase() === target);
  };

      const myNameLower = currentUser?.fullName?.trim().toLowerCase() || '';

  const grouped = SECTION_ORDER.map((code) => {
    const sectionItems = items.filter((i) => i.sectionCode === code);
    const title = sectionItems[0]?.sectionTitle || code;
    const applicableCount = sectionItems.filter((i) => i.applicability === 'APPLICABLE').length;
    const assignedCount = sectionItems.filter(
      (i) => i.applicability === 'APPLICABLE' && !!i.championName && !!i.targetDate
    ).length;
    const completedCount = sectionItems.filter(
      (i) =>
        i.applicability === 'APPLICABLE' &&
        !!i.championName &&
        !!i.targetDate &&
        !!i.initials &&
        !!i.implementationDate
    ).length;
    const hasMyTask = sectionItems.some(
      (i) =>
        i.applicability === 'APPLICABLE' &&
        !!i.championName &&
        i.championName.trim().toLowerCase() === myNameLower
    );
    const ownsSectionByRole =
      !!currentUser && (SECTION_OWNER_ROLES[code] || []).includes(currentUser.role);

    return {
      code,
      title,
      items: sectionItems,
      applicableCount,
      assignedCount,
      completedCount,
      hasMyTask,
      ownsSectionByRole,
    };
  });

  const visibleSections = canViewAllSections
    ? grouped
    : grouped.filter((s) => s.hasMyTask || (s.ownsSectionByRole && s.applicableCount > 0));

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
      if (app === 'APPLICABLE') {
        setExpanded((prev) => ({ ...prev, [sectionCode]: true }));
      }
      onRefresh();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

    const handleSaveRow = async (item: ChecklistItem) => {
    const d = drafts[item.id];
    if (!d) return;
    setSavingId(item.id);
    try {
      await qmsApi.updateChecklistItem(ecrId, item.id, {
        applicability: d.applicability,
        itemLabel: d.itemLabel,
        championName: d.championName || undefined,
        targetDate: d.targetDate || undefined,
        initials: d.initials || undefined,
        implementationDate: d.implementationDate || undefined,
        comments: d.comments || undefined,
      });
      const assignedPending = !!d.championName && (!d.initials || !d.implementationDate);
      showToast(
        assignedPending
          ? `Assigned to ${d.championName} — sent to their Dashboard`
          : `Saved: ${d.itemLabel}`,
        'success'
      );
      onRefresh();
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleCompleteMyRow = async (item: ChecklistItem) => {
    const d = drafts[item.id];
    setSavingId(item.id);
    try {
      await qmsApi.completeChecklistItem(ecrId, item.id, {
        implementationDate: d?.implementationDate || getLocalTodayIso(),
        comments: d?.comments?.trim() || undefined,
      });
      showToast(`Completed & signed: ${item.itemLabel}`, 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e?.message || 'Failed to complete task', 'error');
    } finally {
      setSavingId(null);
    }
  };


      const pickDefaultChampion = (sectionCode: string): UserSummary | undefined => {
    const recRoles = SECTION_RECOMMENDED_ROLES[sectionCode] || [];
    // Never auto-assign executive approvers (PLANT_HEAD / GM) to operational checklist tasks
    const activePool = users.filter(
      (u) => u.active !== false && u.role !== 'PLANT_HEAD' && u.role !== 'GM' && u.role !== 'ADMIN'
    );

    const scoreUser = (u: UserSummary) => {
      let score = 0;
      if (recRoles.includes(u.role)) score += 100;
      if (plantCode && u.plantCode?.toUpperCase() === plantCode.toUpperCase()) score += 20;
      if (u.signatureImage) score += 10;
      return score;
    };

    const sorted = [...activePool].sort((a, b) => scoreUser(b) - scoreUser(a));
    return sorted[0] || undefined;
  };
    const totalUnassignedApplicable = items.filter(
    (i) => i.applicability === 'APPLICABLE' && (!i.championName || !i.targetDate)
  ).length;

  const handleAutoAssign = async (sectionCode?: string) => {
    if (readOnly || autoFillingTarget) return;

    const targetItems = items.filter((item) => {
      if (sectionCode && item.sectionCode !== sectionCode) return false;
      if (item.applicability !== 'APPLICABLE') return false;
      const d = drafts[item.id];
      const champ = d?.championName ?? item.championName;
      const tDate = d?.targetDate ?? item.targetDate;
      return !champ?.trim() || !tDate;
    });

    if (targetItems.length === 0) {
      showToast('All applicable rows already have a Champion & Target Date', 'info');
      return;
    }

    const todayIso = getLocalTodayIso();
    const targetKey = sectionCode || 'ALL';
    setAutoFillingTarget(targetKey);

    try {
      await Promise.all(
        targetItems.map((item) => {
          const d = drafts[item.id];
          const defaultChamp = pickDefaultChampion(item.sectionCode);
          const championName =
            d?.championName?.trim() || item.championName?.trim() || defaultChamp?.fullName;

          if (!championName) {
            throw new Error(`No active user available to assign for ${item.sectionTitle}`);
          }

          const targetDate =
            d?.targetDate || item.targetDate || defaultTargetDate || todayIso;

          return qmsApi.updateChecklistItem(ecrId, item.id, {
            applicability: 'APPLICABLE',
            itemLabel: d?.itemLabel || item.itemLabel,
            championName,
            targetDate,
            initials: d?.initials?.trim() || item.initials?.trim() || undefined,
            implementationDate: d?.implementationDate || item.implementationDate || undefined,
            comments: d?.comments?.trim() || item.comments?.trim() || undefined,
          });
        })
      );

      if (sectionCode) {
        setExpanded((prev) => ({ ...prev, [sectionCode]: true }));
      }
      showToast(
        `Assigned ${targetItems.length} row(s) — sent to Champions' Dashboards`,
        'success'
      );
      onRefresh();
    } catch (e: any) {
      showToast(e?.message || 'Failed to auto-assign champions', 'error');
    } finally {
      setAutoFillingTarget(null);
    }
  };

  const handleSelectChampion = (u: UserSummary) => {
    if (!pickerItem) return;
    const prevChamp = drafts[pickerItem.id]?.championName || '';
    const changed = prevChamp.trim().toLowerCase() !== u.fullName.trim().toLowerCase();
    updateDraft(pickerItem.id, {
      championName: u.fullName,
      ...(changed ? { initials: '', implementationDate: '' } : {}),
    });
    setPickerItem(null);
    setPickerQuery('');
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

  const pickerRecommendedRoles = pickerItem
    ? SECTION_RECOMMENDED_ROLES[pickerItem.sectionCode] || []
    : [];

    const filteredPickerUsers = users
    .filter((u) => {
      if (u.role === 'PLANT_HEAD' || u.role === 'GM') return false;
      const q = pickerQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        (u.employeeCode || '').toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const aRec = pickerRecommendedRoles.includes(a.role) ? 0 : 1;
      const bRec = pickerRecommendedRoles.includes(b.role) ? 0 : 1;
      if (aRec !== bRec) return aRec - bRec;
      return a.fullName.localeCompare(b.fullName);
    });

  return (
    <View className="gap-4">

            {/* Form 2 Official Document Header (Matches PDF Page 2) */}
      {ecrMeta && (
        <View className="gap-2 p-4 bg-white border shadow-sm border-slate-200 rounded-2xl">
          <View className="flex-row flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <View>
              <Text className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                Form 2 • Official Checklist ({ecrMeta.formatNo} • REV {ecrMeta.formatRev})
              </Text>
              <Text className="text-base font-extrabold text-slate-900">
                ECR Review and Implementation Checklist
              </Text>
            </View>
            <View className="flex-row flex-wrap gap-2">
              <View className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200">
                <Text className="text-[11px] font-bold text-slate-800">ECR #: {ecrMeta.ecrNumber}</Text>
              </View>
              <View className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200">
                <Text className="text-[11px] font-semibold text-slate-700">Issue: {ecrMeta.issueDate}</Text>
              </View>
            </View>
          </View>
          <View className="flex-row flex-wrap gap-4">
            <Text className="text-xs text-slate-600">
              Plant: <Text className="font-semibold text-slate-900">{ecrMeta.plantCode}</Text>
            </Text>
            <Text className="text-xs text-slate-600">
              Part: <Text className="font-semibold text-slate-900">{ecrMeta.partName}</Text>
            </Text>
            <Text className="text-xs text-slate-600">
              Drawing #: <Text className="font-semibold text-slate-900">{ecrMeta.drawingNumber || '—'}</Text>
            </Text>
          </View>
        </View>
      )}
            {/* Header Banner */}
      <View className="flex-row flex-wrap items-center justify-between gap-3 p-4 shadow-sm bg-slate-900 rounded-2xl">
        <View className="flex-1 min-w-[220px]">
                    <Text className="text-sm font-bold text-white">
            8. 6-Department Implementation Checklist (Rule C2 & C5)
          </Text>
          <Text className="mt-1 text-xs text-slate-300">
            {canViewAllSections
              ? 'Engineering Manager assigns Champions & Target Dates across all 6 departments; each Champion signs & completes their section.'
              : `Showing only your assigned / department section(s) for ${currentUser?.fullName || 'your account'} — click Complete & Sign on your tasks.`}
          </Text>
        </View>

              {canAssignChecklist && totalUnassignedApplicable > 0 && (
          <Pressable
            disabled={!!autoFillingTarget}
            onPress={() => handleAutoAssign()}
            className={`flex-row items-center gap-1.5 px-3.5 py-2 rounded-lg border ${
              autoFillingTarget === 'ALL'
                ? 'bg-blue-400 border-blue-400'
                : 'bg-blue-600 border-blue-500 hover:bg-blue-500'
            }`}
          >
            <Sparkles size={14} color="#FFFFFF" />
            <Text className="text-xs font-bold text-white">
              {autoFillingTarget === 'ALL'
                ? 'Assigning...'
                : `Auto Assign Champions (${totalUnassignedApplicable})`}
            </Text>
          </Pressable>
        )}
      </View>

            {visibleSections.length === 0 && (
        <View className="items-center justify-center p-8 bg-white border border-slate-200 rounded-2xl">
          <Text className="text-sm font-bold text-slate-700">
            No Checklist Tasks Assigned to Your Department Yet
          </Text>
          <Text className="mt-1 text-xs text-center text-slate-500">
            The Engineering Manager will assign applicable tasks here, or your section currently has no applicable items.
          </Text>
        </View>
      )}

      {visibleSections.map((section) => {
        const isOpen = expanded[section.code] ?? !canViewAllSections;
        const allNa = section.applicableCount === 0;
        const sectionCatalog = customOptions.filter((o) => o.sectionCode === section.code);
        const displayItems = canViewAllSections
          ? section.items
          : section.items.filter((i) => {
              if (i.applicability !== 'APPLICABLE') return false;
              const isMine =
                !!i.championName && i.championName.trim().toLowerCase() === myNameLower;
              return section.ownsSectionByRole ? true : isMine;
            });

        return (
          <Animated.View
            key={section.code}
            layout={Layout.springify()}
            className="overflow-hidden bg-white border shadow-sm rounded-2xl border-slate-200"
          >
            {/* Section Accordion Header */}
            <Pressable
              onPress={() =>
                setExpanded((prev) => ({
                  ...prev,
                  [section.code]: !(prev[section.code] ?? !canViewAllSections),
                }))
              }
              className="px-5 py-3.5 flex-row items-center justify-between bg-slate-50 border-b border-slate-200"
            >
                           <View className="flex-1 pr-3">
                <View className="flex-row flex-wrap items-center gap-2">
                  <Text className="text-sm font-bold text-slate-900">{section.title}</Text>
                  {allNa ? (
                    <View className="px-2 py-0.5 rounded bg-slate-200/70 border border-slate-300">
                      <Text className="text-[10px] font-bold text-slate-600">N.A.</Text>
                    </View>
                  ) : section.completedCount === section.applicableCount ? (
                    <View className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200">
                      <Text className="text-[10px] font-bold text-emerald-700">
                        Completed ✓
                      </Text>
                    </View>
                  ) : section.assignedCount === section.applicableCount ? (
                    <View className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200">
                      <Text className="text-[10px] font-bold text-blue-700">
                        Assigned • Pending Sign
                      </Text>
                    </View>
                  ) : section.assignedCount > 0 ? (
                    <View className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200">
                      <Text className="text-[10px] font-bold text-amber-700">
                        Partially Assigned ({section.assignedCount}/{section.applicableCount})
                      </Text>
                    </View>
                  ) : (
                    <View className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200">
                      <Text className="text-[10px] font-bold text-amber-700">
                        Unassigned
                      </Text>
                    </View>
                  )}
                </View>
                <Text className="text-slate-500 text-xs mt-0.5">
                  {allNa
                    ? 'Marked N.A. across section'
                    : `${section.assignedCount}/${section.applicableCount} assigned • ${section.completedCount}/${section.applicableCount} signed & completed`}
                </Text>
              </View>

              <View className="flex-row items-center gap-2">
                {canAssignChecklist &&
                  !allNa &&
                  section.items.some(
                    (i) => i.applicability === 'APPLICABLE' && (!i.championName || !i.targetDate)
                  ) && (
                    <Pressable
                      disabled={!!autoFillingTarget}
                      onPress={(e: any) => {
                        e?.stopPropagation?.();
                        handleAutoAssign(section.code);
                      }}
                      className="flex-row items-center gap-1 px-3 py-1.5 rounded-lg border bg-blue-600 border-blue-600 hover:bg-blue-700"
                    >
                      <Sparkles size={12} color="#FFFFFF" />
                      <Text className="text-xs font-bold text-white">
                        {autoFillingTarget === section.code ? 'Assigning...' : 'Auto Assign'}
                      </Text>
                    </Pressable>
                  )}
                {canAssignChecklist && (
                  <Pressable
                    onPress={(e: any) => {
                      e?.stopPropagation?.();
                      handleSectionToggle(section.code, allNa ? 'APPLICABLE' : 'NA');
                    }}
                    className={`px-3 py-1.5 rounded-lg border ${
                      allNa
                        ? 'bg-blue-50 border-blue-200'
                        : 'bg-white border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        allNa ? 'text-blue-700' : 'text-slate-700'
                      }`}
                    >
                      {allNa ? 'Enable Section' : 'Mark Section N.A.'}
                    </Text>
                  </Pressable>
                )}
                {isOpen ? (
                  <ChevronUp size={18} color="#475569" />
                ) : (
                  <ChevronDown size={18} color="#475569" />
                )}
              </View>
            </Pressable>

            {isOpen && (
              <Animated.View entering={FadeIn.duration(180)} className="divide-y divide-slate-100">
                                {displayItems.map((item) => {
                  const d = drafts[item.id] || {
                    applicability: item.applicability,
                    itemLabel: item.itemLabel,
                    championName: item.championName || '',
                    targetDate: item.targetDate || '',
                    initials: item.initials || '',
                    implementationDate: item.implementationDate || '',
                    comments: item.comments || '',
                  };
                                    const isApplicable = item.applicability === 'APPLICABLE';
                  const championUser = findUserByName(d.championName);
                  const isRowSigned = !!item.initials && !!item.implementationDate;
                  const isAssignedPending =
                    isApplicable && !!item.championName && !isRowSigned;
                  const isMyTask =
                    !!currentUser &&
                    !!item.championName &&
                    item.championName.trim().toLowerCase() ===
                      currentUser.fullName?.trim().toLowerCase();
                  const canCompleteRow =
                    !readOnly &&
                    isApplicable &&
                    !isRowSigned &&
                    (isMyTask || currentUser?.role === 'ADMIN');
                  const isSaving = savingId === item.id;

                  return (
                    <View
                      key={item.id}
                      className={`px-5 py-3.5 ${isApplicable ? 'bg-white' : 'bg-slate-50/40'}`}
                    >
                      {/* Row Top: Checkbox + Item Name + Status Badge */}
                      <View className="flex-row flex-wrap items-center justify-between gap-2">
                                                <Pressable
                          disabled={!canAssignChecklist}
                          onPress={() => handleQuickToggle(item)}
                          className="flex-row items-center gap-2.5 flex-1 min-w-[220px]"
                        >
                          <View
                            className={`w-5 h-5 rounded items-center justify-center border ${
                              isApplicable
                                ? 'bg-blue-600 border-blue-600'
                                : 'bg-white border-slate-300'
                            }`}
                          >
                            {isApplicable && <CheckSquare size={13} color="#FFFFFF" />}
                          </View>
                          <Text
                            className={`text-sm ${
                              isApplicable
                                ? 'font-semibold text-slate-900'
                                : 'font-normal text-slate-400'
                            }`}
                          >
                            {item.itemLabel}
                            {item.otherRow ? ' (Custom)' : ''}
                          </Text>
                        </Pressable>

                        <View className="flex-row items-center gap-2">
                                                   {isApplicable && (
                            <View
                              className={`px-2 py-0.5 rounded border ${
                                isRowSigned
                                  ? 'bg-emerald-50 border-emerald-200'
                                  : isAssignedPending
                                  ? 'bg-blue-50 border-blue-200'
                                  : 'bg-amber-50 border-amber-200'
                              }`}
                            >
                              <Text
                                className={`text-[10px] font-bold ${
                                  isRowSigned
                                    ? 'text-emerald-700'
                                    : isAssignedPending
                                    ? 'text-blue-700'
                                    : 'text-amber-700'
                                }`}
                              >
                                {isRowSigned
                                  ? 'Completed ✓'
                                  : isAssignedPending
                                  ? 'Pending Champion Sign'
                                  : 'Assign Champion'}
                              </Text>
                            </View>
                          )}
                          <StatusBadge status={item.applicability} />
                        </View>
                      </View>

                      {/* Direct Inline MNC Grid for Applicable Rows */}
                      {isApplicable && (
                        <View className="mt-3 p-3.5 bg-slate-50/90 border border-slate-200 rounded-xl gap-3">
                          {item.otherRow && (
                            <View>
                              <Text className="text-[11px] font-semibold text-slate-600 mb-1">
                                Custom Cause / Select from Maintained List (Rule C6)
                              </Text>
                              <TextInput
                                editable={!readOnly}
                                value={d.itemLabel}
                                onChangeText={(v) => updateDraft(item.id, { itemLabel: v })}
                                placeholder="Enter new custom action item"
                                placeholderTextColor="#94A3B8"
                                className="bg-white border border-slate-300 rounded-lg px-3 h-[38px] text-xs text-slate-900"
                              />
                              {!readOnly && sectionCatalog.length > 0 && (
                                <View className="flex-row flex-wrap gap-1.5 mt-2">
                                  {sectionCatalog.map((opt) => (
                                    <Pressable
                                      key={opt.id}
                                      onPress={() => updateDraft(item.id, { itemLabel: opt.label })}
                                      className="px-2.5 py-1 rounded-full bg-white border border-slate-300"
                                    >
                                      <Text className="text-[11px] text-slate-700">{opt.label}</Text>
                                    </Pressable>
                                  ))}
                                </View>
                              )}
                            </View>
                          )}

                          <View className="flex-row flex-wrap items-end gap-3">
                            {/* Champion Picker */}
                            <View className="flex-1 min-w-[190px]">
                              <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                                Champion(s) Assigned
                              </Text>
                                                           <Pressable
                                disabled={!canAssignChecklist}
                                onPress={() => {
                                  setPickerQuery('');
                                  setPickerItem(item);
                                }}
                                className={`flex-row items-center justify-between border rounded-lg px-3 h-[38px] ${
                                  !canAssignChecklist
                                    ? 'bg-slate-100 border-slate-200'
                                    : 'bg-white border-slate-300 hover:border-blue-500'
                                }`}
                              >
                                <View className="flex-row items-center flex-1 min-w-0 gap-2 pr-2">
                                  <UserCheck size={14} color={d.championName ? '#2563EB' : '#94A3B8'} />
                                  <Text
                                    className={`text-xs font-semibold flex-1 ${
                                      d.championName ? 'text-slate-900' : 'text-slate-400'
                                    }`}
                                    numberOfLines={1}
                                  >
                                    {d.championName || 'Select champion...'}
                                  </Text>
                                </View>
                                {canAssignChecklist && <ChevronDown size={14} color="#64748B" />}
                              </Pressable>
                            </View>

                                                        {/* Target Date Picker */}
                            <DatePickerField
                              label="Target Date"
                              value={d.targetDate}
                              onChange={(val) => updateDraft(item.id, { targetDate: val })}
                              compact
                              clearable
                              disabled={!canAssignChecklist}
                              containerClassName="flex-1 min-w-[155px]"
                            />

                                                       {/* Initials / Sign — visible ONLY after Champion completes & signs */}
                            <View className="w-36">
                              <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                                Initials / Sign
                              </Text>
                              <View className="flex-row items-center justify-center bg-white border border-slate-300 rounded-lg px-2 h-[38px] overflow-hidden">
                                {isRowSigned ? (
                                  championUser?.signatureImage ? (
                                    <Image
                                      source={{ uri: championUser.signatureImage }}
                                      style={{ width: 96, height: 28 }}
                                      resizeMode="contain"
                                    />
                                  ) : (
                                    <Text className="text-xs font-bold text-emerald-700">
                                      {item.initials}
                                    </Text>
                                  )
                                ) : (
                                  <Text className="text-[11px] text-slate-400">
                                    Pending Sign
                                  </Text>
                                )}
                              </View>
                            </View>

                            {/* Implementation Date — editable only by assigned Champion / Admin */}
                            <DatePickerField
                              label="Impl. Date"
                              value={d.implementationDate}
                              onChange={(val) => updateDraft(item.id, { implementationDate: val })}
                              compact
                              clearable
                              disabled={readOnly || (!isMyTask && currentUser?.role !== 'ADMIN')}
                              placeholder="On signoff"
                              containerClassName="flex-1 min-w-[155px]"
                            />
                          </View>

                                                    <View className="flex-row flex-wrap items-center gap-2.5">
                            <TextInput
                              editable={!readOnly && (canAssignChecklist || isMyTask)}
                              value={d.comments}
                              onChangeText={(v) => updateDraft(item.id, { comments: v })}
                              placeholder="Comments / Validation evidence..."
                              placeholderTextColor="#94A3B8"
                              className="flex-1 min-w-[200px] bg-white border border-slate-300 rounded-lg px-3 h-[38px] text-xs text-slate-900"
                            />
                            {!readOnly && (canAssignChecklist || isMyTask) && (
                              <Pressable
                                disabled={isSaving}
                                onPress={() => handleSaveRow(item)}
                                className={`flex-row items-center gap-1.5 px-4 h-[38px] rounded-lg ${
                                  d.dirty ? 'bg-blue-600' : 'bg-slate-900'
                                }`}
                              >
                                <Save size={13} color="#FFFFFF" />
                                <Text className="text-xs font-bold text-white">
                                  {isSaving
                                    ? 'Saving...'
                                    : d.championName && !isRowSigned
                                    ? 'Assign Task'
                                    : d.dirty
                                    ? 'Save Changes'
                                    : 'Save'}
                                </Text>
                              </Pressable>
                            )}
                            {canCompleteRow && !!item.championName && (
                              <Pressable
                                disabled={isSaving}
                                onPress={() => handleCompleteMyRow(item)}
                                className="flex-row items-center gap-1.5 px-4 h-[38px] rounded-lg bg-emerald-600"
                              >
                                <Check size={13} color="#FFFFFF" />
                                <Text className="text-xs font-bold text-white">
                                  Complete &amp; Sign
                                </Text>
                              </Pressable>
                            )}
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

      {/* Secondary Compliance Excel Files */}
      <View className="p-5 bg-white border shadow-sm rounded-2xl border-slate-200">
        <View className="flex-row items-center gap-2 mb-3">
          <FileSpreadsheet size={18} color="#0F172A" />
          <Text className="text-sm font-bold text-slate-900">
            Secondary Compliance Excel Files (Rule C3)
          </Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {complianceDocs.map((doc) => (
                       <Pressable
              key={doc.id}
              disabled={!canAssignChecklist}
              onPress={() => handleToggleCompliance(doc)}
              className={`px-3 py-2 rounded-lg border ${
                doc.applicable
                  ? 'bg-emerald-50 border-emerald-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  doc.applicable ? 'text-emerald-800' : 'text-slate-600'
                }`}
              >
                {doc.applicable ? '✓ ' : ''}
                {doc.docLabel}
              </Text>
              {doc.fileName ? (
                <Text className="text-[10px] text-emerald-700 mt-0.5">
                  Attached: {doc.fileName}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </View>
      </View>

      {/* Champion Directory Picker Modal */}
      <Modal
        visible={!!pickerItem}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerItem(null)}
      >
        <Pressable
          className="items-center justify-center flex-1 p-4 bg-black/40"
          onPress={() => setPickerItem(null)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden bg-white border shadow-2xl rounded-2xl border-slate-200"
          >
            <View className="flex-row items-center justify-between px-5 py-3.5 bg-slate-900">
              <View className="flex-1 pr-2">
                <Text className="text-sm font-bold text-white">Select Champion</Text>
                <Text className="text-[11px] text-slate-400" numberOfLines={1}>
                  {pickerItem?.sectionTitle} • {pickerItem?.itemLabel}
                </Text>
              </View>
              <Pressable
                onPress={() => setPickerItem(null)}
                className="p-1.5 rounded-lg bg-slate-800"
              >
                <X size={15} color="#CBD5E1" />
              </Pressable>
            </View>

            <View className="p-4 border-b border-slate-100 bg-slate-50">
              <View className="flex-row items-center gap-2 bg-white border border-slate-300 rounded-lg px-3 h-[38px]">
                <Search size={14} color="#64748B" />
                <TextInput
                  value={pickerQuery}
                  onChangeText={setPickerQuery}
                  placeholder="Search by name, employee code, or role..."
                  placeholderTextColor="#94A3B8"
                  className="flex-1 text-xs text-slate-900"
                />
              </View>
            </View>

            <ScrollView style={{ maxHeight: 320 }}>
              {filteredPickerUsers.length === 0 ? (
                <Text className="py-8 text-xs text-center text-slate-400">
                  No matching active users found.
                </Text>
              ) : (
                filteredPickerUsers.map((u, idx) => {
                  const isRecommended = pickerRecommendedRoles.includes(u.role);
                  const currentChampion = pickerItem ? drafts[pickerItem.id]?.championName : '';
                  const selected =
                    !!currentChampion &&
                    currentChampion.trim().toLowerCase() === u.fullName.trim().toLowerCase();

                  return (
                    <Pressable
                      key={u.id}
                      onPress={() => handleSelectChampion(u)}
                      className={`px-4 py-3 flex-row items-center justify-between ${
                        idx < filteredPickerUsers.length - 1 ? 'border-b border-slate-100' : ''
                      } ${selected ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'}`}
                    >
                      <View className="flex-1 pr-3">
                        <View className="flex-row items-center gap-2">
                          <Text
                            className={`text-xs font-bold ${
                              selected ? 'text-blue-700' : 'text-slate-900'
                            }`}
                          >
                            {u.fullName}
                          </Text>
                          {isRecommended && (
                            <View className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200">
                              <Text className="text-[9px] font-bold text-blue-700">
                                Dept Match
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text className="text-[11px] text-slate-500 mt-0.5">
                          {u.employeeCode ? `Emp #${u.employeeCode} • ` : ''}
                          {u.role} • {u.department}
                        </Text>
                      </View>

                      <View className="flex-row items-center gap-2">
                        {u.signatureImage ? (
                          <View className="items-center justify-center w-20 px-1 border rounded h-9 border-slate-200 bg-slate-50">
                            <Image
                              source={{ uri: u.signatureImage }}
                              style={{ width: '100%', height: '100%' }}
                              resizeMode="contain"
                            />
                          </View>
                        ) : (
                          <Text className="text-[10px] text-slate-400">No Sig</Text>
                        )}
                        {selected && <Check size={15} color="#2563EB" />}
                      </View>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}