import { SchematicBuilder } from '@/components/ecr/SchematicBuilder';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import * as DocumentPicker from 'expo-document-picker';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  FileUp,
  Lock,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { ChangeTypeMaster, ControlledDrawing, Customer, PartMaster, Plant } from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import {
  DatePickerField,
  formatDisplayDate,
  getLocalTodayIso,
} from '@/components/ui/DatePickerField';

type DrawingAsset = {
  uri: string;
  name: string;
  mimeType: string;
  file?: any;
};

interface NewEcrWizardScreenProps {
  selectedPlant?: string;
  onCreated: (ecrId: number) => void;
  onPlantsChanged?: (cb: () => void) => () => void;
}

function bumpRevision(rev: string): string {
  // "REV-05" → "REV-06"; if not parseable, keep the same value
  const m = rev?.match(/^(.*?)(\d+)$/);
  if (!m) return rev || 'REV-01';
  const [, prefix, num] = m;
  const next = String(parseInt(num, 10) + 1).padStart(num.length, '0');
  return `${prefix}${next}`;
}

export function NewEcrWizardScreen({
  selectedPlant = '',
  onCreated,
  onPlantsChanged,
}: NewEcrWizardScreenProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [plants, setPlants] = useState<Plant[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [parts, setParts] = useState<PartMaster[]>([]);
  const [changeTypes, setChangeTypes] = useState<ChangeTypeMaster[]>([]);

  const [changeSource, setChangeSource] = useState<'CUSTOMER' | 'INTERNAL'>('CUSTOMER');
  const [intakeChannel, setIntakeChannel] = useState('QUALITY_PORTAL');
  const [plantCode, setPlantCode] = useState(selectedPlant || user?.plantCode || 'KOTHUR');
  const [plantId, setPlantId] = useState<number | undefined>(1);
  const [plantDropdownOpen, setPlantDropdownOpen] = useState(false);

  const [customerId, setCustomerId] = useState<number | undefined>(1);
  const [customerName, setCustomerName] = useState('Andritz');

  const [partQuery, setPartQuery] = useState('');
  const [partId, setPartId] = useState<number | undefined>(undefined);
  const [partNumber, setPartNumber] = useState('');
  const [drawingNumber, setDrawingNumber] = useState('');
  const [partName, setPartName] = useState('');
  const [newDevelopingPart, setNewDevelopingPart] = useState(false);
  const [schematic, setSchematic] = useState<{ dimensionsJson: string; svg: string } | null>(null);
  const [drawingAsset, setDrawingAsset] = useState<DrawingAsset | null>(null);
  const [proposedRevision, setProposedRevision] = useState('');

  const [selectedTypeIds, setSelectedTypeIds] = useState<number[]>([]);
  const [newCauseName, setNewCauseName] = useState('');
  const [referenceText, setReferenceText] = useState('');
  const [originalLanguage, setOriginalLanguage] = useState('English');
  const [originalDescription, setOriginalDescription] = useState('');
  const [changeDescription, setChangeDescription] = useState('');
  const [changeReason, setChangeReason] = useState('');

  const todayStr = getLocalTodayIso();
  const [issueDate, setIssueDate] = useState(todayStr);
  const [targetDate, setTargetDate] = useState(todayStr);

  const [effectField, setEffectField] = useState(false);
  const [effectInv, setEffectInv] = useState(false);
  const [effectTools, setEffectTools] = useState(false);
  const [effectDocs, setEffectDocs] = useState(true);
  const [effectOthers, setEffectOthers] = useState('');

  const [costApplicable, setCostApplicable] = useState(false);
  const [costRework, setCostRework] = useState('');
  const [costScrap, setCostScrap] = useState('');
  const [costRaw, setCostRaw] = useState('');
  const [costTooling, setCostTooling] = useState('');
  const [costRecert, setCostRecert] = useState('');
  const [costOther, setCostOther] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [changeTypeDropdownOpen, setChangeTypeDropdownOpen] = useState(false);
  const [causeModalOpen, setCauseModalOpen] = useState(false);
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState<number | null>(null);
  const [custCode, setCustCode] = useState('');
  const [custName, setCustName] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custPortal, setCustPortal] = useState('');
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [nextEcrNumber, setNextEcrNumber] = useState('');

  const [vaultDrawings, setVaultDrawings] = useState<ControlledDrawing[]>([]);
const [vaultLoading, setVaultLoading] = useState(false);

const loadVault = async () => {
  setVaultLoading(true);
  try {
    const list = await qmsApi.listDrawings();   // existing method
    // Only active ones, sorted by drawingNumber
    const active = list
      .filter((d) => d.status === 'ACTIVE')
      .sort((a, b) => a.drawingNumber.localeCompare(b.drawingNumber));
    setVaultDrawings(active);
  } catch (e: any) {
    showToast(e.message || 'Failed to load Drawing Vault', 'error');
  } finally {
    setVaultLoading(false);
  }
};

useEffect(() => { loadVault(); }, []);

  // Fetch next ECR number
  useEffect(() => {
    qmsApi
      .getNextEcrNumber(issueDate)
      .then(setNextEcrNumber)
      .catch(() => setNextEcrNumber(`${issueDate.slice(0, 4)}-NNN`));
  }, [issueDate]);

  // Initial load
  useEffect(() => {
    Promise.all([
      qmsApi.listPlants().catch(() => []),
      qmsApi.listAllCustomers().catch(() => qmsApi.searchCustomers('').catch(() => [])),
      qmsApi.searchParts('').catch(() => []),
      qmsApi.listChangeTypes().catch(() => []),
    ]).then(([p, c, pt, ct]) => {
      setPlants(p);
      setCustomers(c);
      const firstActive = c.find((x) => x.active !== false);
      if (firstActive) {
        setCustomerId(firstActive.id);
        setCustomerName(firstActive.name);
      }
      setParts(pt);
      setChangeTypes(ct);
    });

    if (onPlantsChanged) {
      return onPlantsChanged(() => {
        qmsApi.listPlants().then(setPlants).catch(() => {});
      });
    }
    return undefined;
  }, []);

  // Sync form plant with navbar selection
  useEffect(() => {
    setPlantDropdownOpen(false);
    if (!plants.length) {
      if (selectedPlant) setPlantCode(selectedPlant);
      return;
    }
    if (selectedPlant) {
      const matched = plants.find((p) => p.code === selectedPlant);
      setPlantCode(selectedPlant);
      setPlantId(matched?.id);
    } else {
      const existing = plants.find((p) => p.code === plantCode);
      if (existing) {
        setPlantId(existing.id);
      } else {
        const fallback = plants.find((p) => p.code === user?.plantCode) || plants[0];
        if (fallback) {
          setPlantCode(fallback.code);
          setPlantId(fallback.id);
        }
      }
    }
  }, [selectedPlant, plants]);

  const visiblePlants = selectedPlant
    ? plants.filter((p) => p.code === selectedPlant)
    : plants;
  const activePlantObj = visiblePlants.find((p) => p.code === plantCode) || visiblePlants[0];
  const activeCustomerObj = customers.find((c) => c.id === customerId);

  const handleSearchParts = async (q: string) => {
    setPartQuery(q);
    const res = await qmsApi.searchParts(q);
    setParts(res);
  };

  const handleAddCause = async () => {
    if (!newCauseName.trim()) {
      showToast('Change cause name is required', 'error');
      return;
    }
    try {
      const created = await qmsApi.addChangeType(newCauseName.trim());
      setChangeTypes((prev) => [...prev, created]);
      setSelectedTypeIds((prev) => [...prev, created.id]);
      setNewCauseName('');
      setCauseModalOpen(false);
      showToast('New change cause registered', 'success');
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const selectPart = (p: PartMaster) => {
    setPartId(p.id);
    setPartNumber(p.partNumber || '');
    setDrawingNumber(p.drawingNumber);
    setPartName(p.partName);
    setNewDevelopingPart(p.developingPart);
  };

  const toggleChangeType = (id: number) => {
    setSelectedTypeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const retrospective = !!targetDate && !!issueDate && targetDate < issueDate;

  const totalCost = costApplicable
    ? [costRework, costScrap, costRaw, costTooling, costRecert, costOther].reduce(
        (sum, val) => sum + (parseFloat(val) || 0),
        0
      )
    : 0;

  // ── Drawing attach (from HEAD) ──
  const pickDrawing = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/png', 'image/jpeg'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.length) return;
      const asset = picked.assets[0];
      setDrawingAsset({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType || 'application/pdf',
        file: (asset as any).file,
      });
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const drawingFormData = (asset: DrawingAsset) => {
    const form = new FormData();
    if (Platform.OS === 'web' && asset.file) {
      form.append('file', asset.file);
    } else {
      form.append('file', { uri: asset.uri, name: asset.name, type: asset.mimeType } as any);
    }
    return form;
  };

  // ── Customer modals (from f085962) ──
  const openAddCustomerModal = () => {
    setEditingCustomerId(null);
    setCustCode('');
    setCustName('');
    setCustEmail('');
    setCustPortal('');
    setCustomerDropdownOpen(false);
    setCustomerModalOpen(true);
  };

  const openEditCustomerModal = (c: Customer) => {
    setEditingCustomerId(c.id);
    setCustCode(c.code);
    setCustName(c.name);
    setCustEmail(c.contactEmail || '');
    setCustPortal(c.portalName || '');
    setCustomerDropdownOpen(false);
    setCustomerModalOpen(true);
  };

  const handleSaveCustomer = async () => {
    if (!custName.trim()) {
      showToast('Customer Name is required', 'error');
      return;
    }
    setSavingCustomer(true);
    try {
      if (editingCustomerId != null) {
        const updated = await qmsApi.updateCustomer(editingCustomerId, {
          name: custName.trim(),
          contactEmail: custEmail.trim() || undefined,
          portalName: custPortal.trim() || undefined,
        });
        setCustomers((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
        if (customerId === updated.id) setCustomerName(updated.name);
        showToast(`Customer "${updated.name}" updated`, 'success');
      } else {
        const created = await qmsApi.createCustomer({
          code: custCode.trim() || undefined,
          name: custName.trim(),
          contactEmail: custEmail.trim() || undefined,
          portalName: custPortal.trim() || undefined,
        });
        setCustomers((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
        setCustomerId(created.id);
        setCustomerName(created.name);
        showToast(`Customer "${created.name}" added`, 'success');
      }
      setCustomerModalOpen(false);
    } catch (e: any) {
      showToast(e?.message || 'Failed to save customer', 'error');
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleToggleCustomerActive = async (c: Customer) => {
    const nextActive = !(c.active !== false);
    try {
      const updated = await qmsApi.setCustomerStatus(c.id, nextActive);
      setCustomers((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      if (!nextActive && customerId === updated.id) {
        const fallback = customers.find((x) => x.id !== updated.id && x.active !== false);
        setCustomerId(fallback?.id);
        setCustomerName(fallback?.name || '');
      }
      showToast(`Customer "${c.name}" ${nextActive ? 'activated' : 'deactivated'}`, 'success');
    } catch (e: any) {
      showToast(e?.message || 'Failed to update customer status', 'error');
    }
  };

  const handleSubmit = async () => {
    if (!partName.trim() || !changeDescription.trim()) {
      showToast('Part Name and Change Description are required', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const bundle = await qmsApi.createEcr({
        changeSource,
        intakeChannel,
        newDevelopingPart,
        plantId,
        plantCode,
        customerId: changeSource === 'CUSTOMER' ? customerId : undefined,
        customerName: changeSource === 'CUSTOMER' ? customerName : 'Internal',
        partId,
        partNumber,
        drawingNumber,
        partName,
        referenceText,
        originalLanguage,
        originalDescription,
        changeDescription,
        changeReason,
        issueDate,
        targetImplementationDate: targetDate || undefined,
        changeTypeIds: selectedTypeIds,
        effectProductInField: effectField,
        effectProductInInventory: effectInv,
        effectFixtureToolsGauges: effectTools,
        effectDocumentation: effectDocs,
        effectOthers,
        costApplicable,
        costProdRework: parseFloat(costRework) || 0,
        costProdScrap: parseFloat(costScrap) || 0,
        costRawMatlScrap: parseFloat(costRaw) || 0,
        costRevisedTooling: parseFloat(costTooling) || 0,
        costRecertification: parseFloat(costRecert) || 0,
        costOther: parseFloat(costOther) || 0,
      });

      if (schematic) {
        try {
          await qmsApi.generateSchematic(bundle.record.id, schematic);
        } catch (e: any) {
          showToast(`ECR created, but the diagram was not saved: ${e.message}`, 'error');
        }
      }

      if (drawingAsset) {
        try {
          await qmsApi.uploadEcrDrawing(
            bundle.record.id,
            drawingFormData(drawingAsset),
            proposedRevision.trim() || undefined
          );
        } catch (e: any) {
          showToast(
            `ECR ${bundle.record.ecrNumber} created, but the drawing did not attach: ${e.message}`,
            'error'
          );
        }
      }

      showToast(`ECR ${bundle.record.ecrNumber} created`, 'success');
      onCreated(bundle.record.id);
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-slate-100/80"
      contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 14, paddingBottom: 48 }}
    >
      <View className="w-full gap-4">
        {/* Executive Header */}
        <View className="flex-row flex-wrap items-center justify-between gap-3 px-5 py-4 bg-white border shadow-sm rounded-2xl border-slate-200">
          <View>
            <View className="flex-row items-center gap-2 mb-1">
              <View className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200">
                <Text className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                  MSMFT:F:1602 • Rev 01
                </Text>
              </View>
              <Text className="text-[11px] font-medium text-slate-400">
                Auto-Numbered YYYY-NNN
              </Text>
            </View>
            <Text className="text-xl font-extrabold tracking-tight text-slate-900">
              Raise Engineering Change Request
            </Text>
          </View>

          <View className="flex-row items-center gap-1.5">
            {([1, 2, 3] as const).map((n) => (
              <Pressable
                key={n}
                onPress={() => setStep(n)}
                className={`w-8 h-8 rounded-full items-center justify-center ${
                  step === n
                    ? 'bg-blue-600'
                    : step > n
                    ? 'bg-emerald-600'
                    : 'bg-slate-200'
                }`}
              >
                <Text className={`text-xs font-bold ${step >= n ? 'text-white' : 'text-slate-700'}`}>
                  {n}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* STEP 1 */}
        {step === 1 && (
          <Animated.View
            entering={FadeInRight.duration(220)}
            className="bg-white border shadow-sm rounded-2xl border-slate-200"
          >
            <View className="flex-row items-center justify-between px-6 py-3.5 border-b bg-slate-50/90 border-slate-200 rounded-t-2xl">
              <View>
                <Text className="text-sm font-bold text-slate-900">
                  1. Plant, Route & Master Part / Drawing Selection
                </Text>
                <Text className="text-slate-500 text-xs mt-0.5">
                  Configure change origin, facility scope, and target drawing record
                </Text>
              </View>
              <View className="px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200">
                <Text className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                  Step 1 of 3
                </Text>
              </View>
            </View>

            <View className="gap-4 p-6">
              {/* Read-Only Header Fields */}
              <View className="flex-row flex-wrap gap-4 pb-4 border-b border-slate-100">
                <View className="flex-1 min-w-[230px]">
                  <View className="flex-row items-center justify-between h-6 mb-1.5">
                    <Text className="text-xs font-semibold text-slate-700">ECR</Text>
                    <View className="flex-row items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                      <Lock size={10} color="#475569" />
                      <Text className="text-[10px] font-semibold text-slate-600">
                        Auto-Generated
                      </Text>
                    </View>
                  </View>
                  <View className="flex-row items-center justify-between bg-slate-50 border border-slate-300 rounded-lg px-3.5 h-[40px]">
                    <Text className="font-mono text-sm font-bold text-slate-900">
                      {nextEcrNumber || `${issueDate.slice(0, 4)}-...`}
                    </Text>
                    <Text className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Read Only
                    </Text>
                  </View>
                </View>

                <View className="flex-1 min-w-[280px]">
                  <View className="flex-row items-center justify-between h-6 mb-1.5">
                    <Text className="text-xs font-semibold text-slate-700">Issue Date</Text>
                    <View className="flex-row items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                      <Lock size={10} color="#475569" />
                      <Text className="text-[10px] font-semibold text-slate-600">
                        Read Only
                      </Text>
                    </View>
                  </View>
                  <View className="flex-row items-center justify-between bg-slate-50 border border-slate-300 rounded-lg px-3.5 h-[40px]">
                    <View className="flex-row items-center gap-2">
                      <Calendar size={14} color="#64748B" />
                      <Text className="text-sm font-semibold text-slate-800">
                        {formatDisplayDate(issueDate)}
                      </Text>
                    </View>
                    <Text className="text-[11px] font-mono text-slate-400">{issueDate}</Text>
                  </View>
                </View>
              </View>

              {/* Row 1: Change Source + Intake Route */}
              <View className="flex-row flex-wrap gap-4">
                <View className="flex-1 min-w-[230px]">
                  <View className="flex-row items-center justify-between h-6 mb-1.5">
                    <Text className="text-xs font-semibold text-slate-700">Change Source</Text>
                    <Text className="text-[10px] font-medium text-slate-400">Rule A3</Text>
                  </View>
                  <View className="flex-row p-1 border rounded-lg bg-slate-100 border-slate-200 h-[40px]">
                    {(['CUSTOMER', 'INTERNAL'] as const).map((s) => {
                      const active = changeSource === s;
                      return (
                        <Pressable
                          key={s}
                          onPress={() => setChangeSource(s)}
                          className={`flex-1 rounded-md items-center justify-center ${
                            active ? 'bg-white shadow-sm' : 'bg-transparent'
                          }`}
                        >
                          <Text
                            className={`text-xs ${
                              active ? 'font-bold text-blue-700' : 'font-medium text-slate-600'
                            }`}
                          >
                            {s === 'CUSTOMER' ? 'Customer' : 'Internal'}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View className="flex-1 min-w-[280px]">
                  <View className="flex-row items-center justify-between h-6 mb-1.5">
                    <Text className="text-xs font-semibold text-slate-700">Intake Route</Text>
                    <Text className="text-[10px] font-medium text-slate-400">Rule B1</Text>
                  </View>
                  <View className="flex-row p-1 border rounded-lg bg-slate-100 border-slate-200 h-[40px]">
                    {[
                      { value: 'MARKETING', label: 'Marketing' },
                      { value: 'QUALITY_PORTAL', label: 'Quality Portal' },
                      { value: 'INTERNAL', label: 'Internal' },
                    ].map((ch) => {
                      const active = intakeChannel === ch.value;
                      return (
                        <Pressable
                          key={ch.value}
                          onPress={() => setIntakeChannel(ch.value)}
                          className={`flex-1 px-2 rounded-md items-center justify-center ${
                            active ? 'bg-white shadow-sm' : 'bg-transparent'
                          }`}
                        >
                          <Text
                            className={`text-xs ${
                              active ? 'font-bold text-blue-700' : 'font-medium text-slate-600'
                            }`}
                            numberOfLines={1}
                          >
                            {ch.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </View>

              {/* Row 2: Plant + Customer dropdowns */}
              <View
                className="flex-row flex-wrap items-start gap-4"
                style={{ zIndex: plantDropdownOpen || customerDropdownOpen ? 50 : 10 }}
              >
                {/* Plant */}
                <View
                  className="flex-1 min-w-[230px]"
                  style={{ zIndex: plantDropdownOpen ? 60 : 10 }}
                >
                  <View className="flex-row items-center justify-between h-6 mb-1.5">
                    <Text className="text-xs font-semibold text-slate-700">Plant</Text>
                    {selectedPlant ? (
                      <View className="flex-row items-center gap-1 px-2 py-0.5 rounded bg-blue-50 border border-blue-200">
                        <Lock size={10} color="#2563EB" />
                        <Text className="text-[10px] font-semibold text-blue-700">
                          Navbar Scope
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {selectedPlant ? (
                    <View className="flex-row items-center justify-between bg-slate-50 border border-slate-300 rounded-lg px-3 h-[40px]">
                      <View className="flex-row items-center flex-1 min-w-0 gap-2 pr-2">
                        <Building2 size={14} color="#2563EB" />
                        <View className="px-1.5 py-0.5 rounded bg-slate-200/80">
                          <Text className="text-[10px] font-bold text-slate-800">
                            {plantCode}
                          </Text>
                        </View>
                        {activePlantObj?.name ? (
                          <Text className="flex-1 text-xs font-medium text-slate-600" numberOfLines={1}>
                            {activePlantObj.name}
                          </Text>
                        ) : null}
                      </View>
                      <View className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200">
                        <Text className="text-[9px] font-bold text-emerald-700">Active</Text>
                      </View>
                    </View>
                  ) : (
                    <View className="relative">
                      <Pressable
                        onPress={() => {
                          setCustomerDropdownOpen(false);
                          setPlantDropdownOpen((o) => !o);
                        }}
                        className="flex-row items-center justify-between bg-white border border-slate-300 rounded-lg px-3 h-[40px] hover:border-blue-500"
                      >
                        <View className="flex-row items-center flex-1 min-w-0 gap-2 pr-2">
                          <Building2 size={14} color="#2563EB" />
                          <View className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200">
                            <Text className="text-[10px] font-bold text-slate-700">
                              {plantCode}
                            </Text>
                          </View>
                          {activePlantObj?.name ? (
                            <Text className="flex-1 text-xs font-medium text-slate-700" numberOfLines={1}>
                              {activePlantObj.name}
                            </Text>
                          ) : null}
                        </View>
                        <ChevronDown size={15} color="#64748B" />
                      </Pressable>

                      {plantDropdownOpen && (
                        <View
                          className="bg-white border shadow-2xl border-slate-200 rounded-xl"
                          style={{ position: 'absolute', top: 44, left: 0, right: 0, zIndex: 100 }}
                        >
                          <ScrollView nestedScrollEnabled style={{ maxHeight: 210 }}>
                            {visiblePlants.map((p, idx) => {
                              const active = plantCode === p.code;
                              return (
                                <Pressable
                                  key={p.id}
                                  onPress={() => {
                                    setPlantId(p.id);
                                    setPlantCode(p.code);
                                    setPlantDropdownOpen(false);
                                  }}
                                  className={`px-3 py-2 flex-row items-center justify-between ${
                                    idx < visiblePlants.length - 1
                                      ? 'border-b border-slate-100'
                                      : ''
                                  } ${active ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'}`}
                                >
                                  <View className="flex-row items-center flex-1 gap-2 pr-2">
                                    <View className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200">
                                      <Text className="text-[10px] font-bold text-slate-700">
                                        {p.code}
                                      </Text>
                                    </View>
                                    <Text
                                      className="flex-1 text-xs font-medium text-slate-700"
                                      numberOfLines={1}
                                    >
                                      {p.name}
                                    </Text>
                                  </View>
                                  {active && <Check size={14} color="#2563EB" />}
                                </Pressable>
                              );
                            })}
                          </ScrollView>
                        </View>
                      )}
                    </View>
                  )}
                </View>

                {/* Customer */}
                {changeSource === 'CUSTOMER' && (
                  <View
                    className="flex-1 min-w-[280px]"
                    style={{ zIndex: customerDropdownOpen ? 60 : 10 }}
                  >
                    <View className="flex-row items-center justify-between h-6 mb-1.5">
                      <Text className="text-xs font-semibold text-slate-700">Customer</Text>
                      <Pressable
                        onPress={openAddCustomerModal}
                        className="flex-row items-center gap-1 px-2 py-0.5 rounded bg-blue-50 border border-blue-200"
                      >
                        <Plus size={11} color="#2563EB" />
                        <Text className="text-[10px] font-bold text-blue-700">Add Customer</Text>
                      </Pressable>
                    </View>

                    <View className="relative">
                      <Pressable
                        onPress={() => {
                          setPlantDropdownOpen(false);
                          setCustomerDropdownOpen((o) => !o);
                        }}
                        className="flex-row items-center justify-between bg-white border border-slate-300 rounded-lg px-3 h-[40px] hover:border-blue-500"
                      >
                        <View className="flex-row items-center flex-1 min-w-0 gap-2 pr-2">
                          {activeCustomerObj?.code ? (
                            <View className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200">
                              <Text className="text-[10px] font-bold text-slate-700">
                                {activeCustomerObj.code}
                              </Text>
                            </View>
                          ) : null}
                          <Text
                            className={`text-xs font-semibold flex-1 ${
                              customerName ? 'text-slate-800' : 'text-slate-400'
                            }`}
                            numberOfLines={1}
                          >
                            {customerName || 'Select customer...'}
                          </Text>
                        </View>
                        <ChevronDown size={15} color="#64748B" />
                      </Pressable>

                      {customerDropdownOpen && (
                        <View
                          className="bg-white border shadow-2xl border-slate-200 rounded-xl"
                          style={{ position: 'absolute', top: 44, left: 0, right: 0, zIndex: 100 }}
                        >
                          <ScrollView nestedScrollEnabled style={{ maxHeight: 240 }}>
                            {customers.length === 0 ? (
                              <Text className="px-4 py-3 text-xs text-center text-slate-500">
                                No customers loaded. Click "+ Add Customer" or check backend API.
                              </Text>
                            ) : (
                              customers.map((c, idx) => {
                                const selected = customerId === c.id;
                                const isActive = c.active !== false;
                                return (
                                  <Pressable
                                    key={c.id}
                                    onPress={() => {
                                      if (!isActive) {
                                        showToast(
                                          `Customer "${c.name}" is inactive. Activate it first.`,
                                          'error'
                                        );
                                        return;
                                      }
                                      setCustomerId(c.id);
                                      setCustomerName(c.name);
                                      setCustomerDropdownOpen(false);
                                    }}
                                    className={`px-3 py-2 flex-row items-center justify-between ${
                                      idx < customers.length - 1
                                        ? 'border-b border-slate-100'
                                        : ''
                                    } ${
                                      !isActive
                                        ? 'bg-slate-50 opacity-75'
                                        : selected
                                        ? 'bg-blue-50/70'
                                        : 'bg-white hover:bg-slate-50'
                                    }`}
                                  >
                                    <View className="flex-1 pr-2">
                                      <Text
                                        className={`text-xs font-semibold ${
                                          selected ? 'text-blue-700' : 'text-slate-800'
                                        }`}
                                        numberOfLines={1}
                                      >
                                        {c.name}
                                      </Text>
                                      <Text
                                        className="text-[10px] text-slate-400"
                                        numberOfLines={1}
                                      >
                                        {c.code}
                                        {c.portalName ? ` • ${c.portalName}` : ''}
                                      </Text>
                                    </View>

                                    <View className="flex-row items-center gap-1.5">
                                      <View
                                        className={`px-1.5 py-0.5 rounded border ${
                                          isActive
                                            ? 'bg-emerald-50 border-emerald-200'
                                            : 'bg-red-50 border-red-200'
                                        }`}
                                      >
                                        <Text
                                          className={`text-[9px] font-bold ${
                                            isActive ? 'text-emerald-700' : 'text-red-700'
                                          }`}
                                        >
                                          {isActive ? 'Active' : 'Inactive'}
                                        </Text>
                                      </View>

                                      <Pressable
                                        onPress={(e: any) => {
                                          e?.stopPropagation?.();
                                          openEditCustomerModal(c);
                                        }}
                                        className="items-center justify-center border rounded-lg w-7 h-7 bg-slate-100 border-slate-200"
                                      >
                                        <Pencil size={11} color="#334155" />
                                      </Pressable>

                                      <Pressable
                                        onPress={(e: any) => {
                                          e?.stopPropagation?.();
                                          handleToggleCustomerActive(c);
                                        }}
                                        className={`w-7 h-7 rounded-lg border items-center justify-center ${
                                          isActive
                                            ? 'bg-amber-50 border-amber-300'
                                            : 'bg-emerald-50 border-emerald-300'
                                        }`}
                                      >
                                        <Power
                                          size={11}
                                          color={isActive ? '#B45309' : '#047857'}
                                        />
                                      </Pressable>
                                    </View>
                                  </Pressable>
                                );
                              })
                            )}
                          </ScrollView>
                        </View>
                      )}
                    </View>
                  </View>
                )}
              </View>

              {/* Search Master Parts */}
              <View className="pt-4 border-t border-slate-100">
                <View className="flex-row items-center justify-between mb-1.5">
                  <Text className="text-xs font-semibold text-slate-700">
                    Search Master Parts
                  </Text>
                  <Text className="text-[10px] font-medium text-slate-400">
                    Part # or Drawing # • Rule H1/H2
                  </Text>
                </View>
                <View className="flex-row items-center gap-2.5 border border-slate-300 rounded-lg px-3 bg-slate-50 mb-3 h-[40px]">
                  <Search size={15} color="#64748B" />
                  <TextInput
                    value={partQuery}
                    onChangeText={handleSearchParts}
                    placeholder="Type 3337028, Exciter, PEL-..."
                    placeholderTextColor="#94A3B8"
                    className="flex-1 text-sm text-slate-900"
                  />
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View className="flex-row gap-2.5 pb-1">
                    {parts.map((pt) => {
                      const active = partId === pt.id;
                      return (
                        <Pressable
                          key={pt.id}
                          onPress={() => selectPart(pt)}
                          className={`px-3.5 py-2.5 rounded-lg border min-w-[200px] ${
                            active
                              ? 'bg-blue-50 border-blue-500 shadow-sm'
                              : 'bg-white border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <Text
                            className={`text-xs font-bold ${
                              active ? 'text-blue-900' : 'text-slate-900'
                            }`}
                          >
                            {pt.partName}
                          </Text>
                          <Text className="text-[11px] text-slate-500 mt-0.5">
                            Drg: {pt.drawingNumber} • {pt.currentRevision}
                            {pt.developingPart ? ' • DEV PART' : ''}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>

              {/* ──────── Pick from Drawing Vault ──────── */}
<View className="pt-4 border-t border-slate-100">
  <View className="flex-row items-center justify-between mb-1.5">
    <View>
      <Text className="text-xs font-semibold text-slate-700">
        Or pick from Drawing Vault (Rule G1)
      </Text>
      <Text className="text-[10px] font-medium text-slate-400">
        Latest ACTIVE revisions published by Engineering
      </Text>
    </View>
    <Pressable
      onPress={loadVault}
      className="flex-row items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-200"
    >
      <RefreshCw size={11} color="#475569" />
      <Text className="text-[10px] font-bold text-slate-700">Refresh</Text>
    </Pressable>
  </View>

  {vaultLoading ? (
    <Text className="text-[11px] text-slate-400 py-2">Loading vault drawings…</Text>
  ) : vaultDrawings.length === 0 ? (
    <Text className="text-[11px] text-slate-400 py-2">
      No active drawings in the vault yet. Engineering must publish a revision first.
    </Text>
  ) : (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View className="flex-row gap-2.5 pb-1">
        {vaultDrawings.map((d) => {
          const isPicked = drawingNumber === d.drawingNumber;
          return (
            <Pressable
              key={d.id}
              onPress={() => {
                setDrawingNumber(d.drawingNumber);
                setPartName(d.partName);
                if (d.partNumber) setPartNumber(d.partNumber);
                setProposedRevision(bumpRevision(d.revisionNo));
                showToast(`Picked ${d.drawingNumber} ${d.revisionNo} from vault`, 'success');
              }}
              className={`px-3.5 py-2.5 rounded-lg border min-w-[220px] ${
                isPicked
                  ? 'bg-emerald-50 border-emerald-500 shadow-sm'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  isPicked ? 'text-emerald-900' : 'text-slate-900'
                }`}
              >
                {d.drawingNumber}
              </Text>
              <Text className="text-[11px] text-slate-500 mt-0.5">
                {d.partName} • {d.revisionNo} • {d.fileName}
              </Text>
              {d.changeSummary ? (
                <Text className="text-[10px] text-slate-500 mt-1" numberOfLines={2}>
                  {d.changeSummary}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  )}
</View>

              {/* Part Fields */}
              <View className="flex-row flex-wrap gap-4">
                <View className="flex-1 min-w-[200px]">
                  <Text className="text-xs font-semibold text-slate-700 mb-1.5">
                    Part Name <Text className="text-red-600">*</Text>
                  </Text>
                  <TextInput
                    value={partName}
                    onChangeText={setPartName}
                    placeholder="e.g. Exciter Stator Frame"
                    placeholderTextColor="#94A3B8"
                    className="bg-white border border-slate-300 rounded-lg px-3.5 h-[40px] text-sm text-slate-900"
                  />
                </View>
                <View className="flex-1 min-w-[160px]">
                  <Text className="text-xs font-semibold text-slate-700 mb-1.5">
                    Drawing Number
                  </Text>
                  <TextInput
                    value={drawingNumber}
                    onChangeText={setDrawingNumber}
                    placeholder="e.g. 3337028"
                    placeholderTextColor="#94A3B8"
                    className="bg-white border border-slate-300 rounded-lg px-3.5 h-[40px] text-sm text-slate-900"
                  />
                </View>
                <View className="flex-1 min-w-[160px]">
                  <Text className="text-xs font-semibold text-slate-700 mb-1.5">
                    Part Number <Text className="font-normal text-slate-400">(Optional)</Text>
                  </Text>
                  <TextInput
                    value={partNumber}
                    onChangeText={setPartNumber}
                    placeholder="e.g. PEL-ESF-3337028"
                    placeholderTextColor="#94A3B8"
                    className="bg-white border border-slate-300 rounded-lg px-3.5 h-[40px] text-sm text-slate-900"
                  />
                </View>
              </View>

              {/* Drawing attach — KEPT from HEAD */}
              <View className="border-t border-slate-100 pt-3 gap-2.5">
                <View className="flex-row items-center justify-between">
                  <View className="flex-1 pr-3">
                    <Text className="text-xs font-bold text-slate-900">
                      Drawing (optional — Rule G2)
                    </Text>
                    <Text className="text-[11px] text-slate-500 mt-0.5">
                      Attach the PDF, PNG or JPG you are changing. The original is stored
                      unmodified; Engineering still publishes the controlled revision from the
                      Drawing Vault.
                    </Text>
                  </View>
                  {drawingAsset ? (
                    <Pressable
                      onPress={() => setDrawingAsset(null)}
                      className="flex-row items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                    >
                      <X size={14} color="#334155" />
                      <Text className="text-xs font-semibold text-slate-700">Remove</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={pickDrawing}
                      className="flex-row items-center gap-1.5 bg-slate-900 px-3.5 py-2.5 rounded-xl"
                    >
                      <FileUp size={14} color="#FFFFFF" />
                      <Text className="text-xs font-bold text-white">Attach drawing</Text>
                    </Pressable>
                  )}
                </View>

                {drawingAsset ? (
                  <View className="flex-row flex-wrap items-center gap-2.5 bg-emerald-50 border border-emerald-300 rounded-xl p-3">
                    <Text className="text-xs font-bold text-emerald-900 flex-1 min-w-[160px]">
                      {drawingAsset.name}
                    </Text>
                    <TextInput
                      value={proposedRevision}
                      onChangeText={setProposedRevision}
                      placeholder="Proposed revision (e.g. REV-06)"
                      className="w-56 px-3 py-2 text-xs bg-white border border-emerald-300 rounded-xl"
                    />
                  </View>
                ) : (
                  <Text className="text-[11px] text-slate-400">
                    No drawing attached — the ECR will be raised on the part and drawing number
                    above.
                  </Text>
                )}
              </View>

              {/* Schematic Builder — KEPT from HEAD */}
              <SchematicBuilder onReady={setSchematic} />

              {/* Rule A2 Developing Part Toggle */}
              <View className="flex-row items-center justify-between px-4 py-3 border rounded-lg bg-amber-50/70 border-amber-200">
                <View className="flex-1 pr-3">
                  <Text className="text-xs font-bold text-amber-950">
                    Is this a New Developing Part? (Rule A2)
                  </Text>
                  <Text className="text-[11px] text-amber-800 mt-0.5">
                    ECR is not applicable for new developing parts regardless of revision status.
                  </Text>
                </View>
                <Switch value={newDevelopingPart} onValueChange={setNewDevelopingPart} />
              </View>

              {newDevelopingPart && (
                <View className="bg-red-50 border border-red-300 rounded-lg p-3.5 flex-row items-center gap-2.5">
                  <AlertTriangle size={18} color="#DC2626" />
                  <Text className="flex-1 text-xs font-semibold text-red-800">
                    Blocked by Rule A2: Use the Drawing Vault to upload the revised drawing and
                    trigger an Engineering Alert Mail instead of raising an ECR.
                  </Text>
                </View>
              )}

              <View className="flex-row justify-end pt-3 border-t border-slate-100">
                <Pressable
                  onPress={() => setStep(2)}
                  className="flex-row items-center gap-2 px-5 py-2.5 shadow-sm bg-slate-900 rounded-lg"
                >
                  <Text className="text-xs font-bold text-white">Next: Change Details</Text>
                  <ArrowRight size={14} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
          </Animated.View>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <Animated.View
            entering={FadeInRight.duration(220)}
            className="bg-white border shadow-sm rounded-2xl border-slate-200"
          >
            <View className="flex-row items-center justify-between px-6 py-3.5 border-b bg-slate-50/90 border-slate-200 rounded-t-2xl">
              <View>
                <Text className="text-sm font-bold text-slate-900">
                  2. Change Types, Multi-Language Translation & Dates
                </Text>
                <Text className="text-slate-500 text-xs mt-0.5">
                  Classify root cause, document engineering specifications & schedule dates
                </Text>
              </View>
              <View className="px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200">
                <Text className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                  Step 2 of 3
                </Text>
              </View>
            </View>

            <View className="gap-4 p-6">
              {/* Type of Change */}
              <View style={{ zIndex: changeTypeDropdownOpen ? 100 : 10 }}>
                <View className="flex-row items-center justify-between h-6 mb-1.5">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-xs font-semibold text-slate-700">
                      Type of Change
                    </Text>
                    <Text className="text-[10px] font-medium text-slate-400">
                      Multi-select • Rule C4
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => {
                      setChangeTypeDropdownOpen(false);
                      setNewCauseName('');
                      setCauseModalOpen(true);
                    }}
                    className="flex-row items-center gap-1 px-2 py-0.5 rounded bg-blue-50 border border-blue-200"
                  >
                    <Plus size={11} color="#2563EB" />
                    <Text className="text-[10px] font-bold text-blue-700">Add Cause</Text>
                  </Pressable>
                </View>

                <View className="relative" style={{ zIndex: 100 }}>
                  <Pressable
                    onPress={() => setChangeTypeDropdownOpen((o) => !o)}
                    className="flex-row items-center justify-between bg-white border border-slate-300 rounded-lg px-3 h-[40px] hover:border-blue-500"
                  >
                    <View className="flex-row items-center flex-1 min-w-0 gap-2 pr-2">
                      {selectedTypeIds.length > 0 ? (
                        <>
                          <View className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200">
                            <Text className="text-[10px] font-bold text-blue-700">
                              {selectedTypeIds.length} selected
                            </Text>
                          </View>
                          <Text
                            className="flex-1 text-xs font-semibold text-slate-800"
                            numberOfLines={1}
                          >
                            {changeTypes
                              .filter((ct) => selectedTypeIds.includes(ct.id))
                              .map((ct) => ct.name)
                              .join(', ')}
                          </Text>
                        </>
                      ) : (
                        <Text
                          className="text-xs font-medium text-slate-400"
                          numberOfLines={1}
                        >
                          Select type(s) of change...
                        </Text>
                      )}
                    </View>
                    <ChevronDown size={15} color="#64748B" />
                  </Pressable>

                  {changeTypeDropdownOpen && (
                    <View
                      className="bg-white border shadow-2xl border-slate-200 rounded-xl"
                      style={{ position: 'absolute', top: 44, left: 0, right: 0, zIndex: 200 }}
                    >
                      <ScrollView nestedScrollEnabled style={{ maxHeight: 230 }}>
                        {changeTypes.length === 0 ? (
                          <Text className="px-4 py-3 text-xs text-center text-slate-500">
                            No change types available.
                          </Text>
                        ) : (
                          changeTypes.map((ct, idx) => {
                            const selected = selectedTypeIds.includes(ct.id);
                            return (
                              <Pressable
                                key={ct.id}
                                onPress={() => toggleChangeType(ct.id)}
                                className={`px-3.5 py-2.5 flex-row items-center justify-between ${
                                  idx < changeTypes.length - 1
                                    ? 'border-b border-slate-100'
                                    : ''
                                } ${selected ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'}`}
                              >
                                <Text
                                  className={`text-xs flex-1 pr-3 ${
                                    selected
                                      ? 'font-bold text-blue-700'
                                      : 'font-medium text-slate-700'
                                  }`}
                                  numberOfLines={1}
                                >
                                  {ct.name}
                                </Text>
                                <View
                                  className={`w-4 h-4 rounded items-center justify-center border ${
                                    selected
                                      ? 'bg-blue-600 border-blue-600'
                                      : 'bg-white border-slate-300'
                                  }`}
                                >
                                  {selected && <Check size={11} color="#FFFFFF" />}
                                </View>
                              </Pressable>
                            );
                          })
                        )}
                      </ScrollView>

                      <View className="flex-row items-center justify-between px-3 py-2 border-t bg-slate-50 border-slate-100 rounded-b-xl">
                        <Pressable
                          onPress={() => setSelectedTypeIds([])}
                          className="px-2 py-1 rounded"
                        >
                          <Text className="text-[11px] font-semibold text-slate-500">
                            Clear ({selectedTypeIds.length})
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => setChangeTypeDropdownOpen(false)}
                          className="px-3 py-1 bg-blue-600 rounded-md"
                        >
                          <Text className="text-[11px] font-bold text-white">Done</Text>
                        </Pressable>
                      </View>
                    </View>
                  )}
                </View>
              </View>

              <View>
                <Text className="text-xs font-semibold text-slate-700 mb-1.5">
                  Description of Change <Text className="text-red-600">*</Text>
                </Text>
                <TextInput
                  value={changeDescription}
                  onChangeText={setChangeDescription}
                  multiline
                  placeholder="Describe exact dimensional, tooling, process, or specification change..."
                  placeholderTextColor="#94A3B8"
                  className="bg-white border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 min-h-[92px]"
                />
              </View>

              <View>
                <Text className="text-xs font-semibold text-slate-700 mb-1.5">
                  Reason for Change
                </Text>
                <TextInput
                  value={changeReason}
                  onChangeText={setChangeReason}
                  multiline
                  placeholder="Why is this change required?"
                  placeholderTextColor="#94A3B8"
                  className="bg-white border border-slate-300 rounded-lg px-3.5 py-2.5 text-sm text-slate-900 min-h-[64px]"
                />
              </View>

              <View className="flex-row flex-wrap gap-4">
                <DatePickerField
                  label="Issue Date"
                  value={issueDate}
                  onChange={setIssueDate}
                  containerClassName="flex-1 min-w-[180px]"
                />
                <DatePickerField
                  label="Target Implementation Date"
                  value={targetDate}
                  onChange={setTargetDate}
                  containerClassName="flex-1 min-w-[180px]"
                />
              </View>

              {retrospective && (
                <View className="bg-amber-50 border border-amber-300 rounded-lg p-3.5 flex-row items-center gap-2.5">
                  <AlertTriangle size={16} color="#D97706" />
                  <Text className="flex-1 text-xs text-amber-900">
                    Soft Notice (Rule I1): Target date precedes Issue Date. Allowed for
                    retrospective documentation.
                  </Text>
                </View>
              )}

              <View className="flex-row justify-between pt-3 border-t border-slate-100">
                <Pressable
                  onPress={() => setStep(1)}
                  className="px-5 py-2.5 border rounded-lg bg-slate-100 border-slate-200"
                >
                  <Text className="text-xs font-bold text-slate-700">← Back</Text>
                </Pressable>
                <Pressable
                  onPress={() => setStep(3)}
                  className="flex-row items-center gap-2 px-5 py-2.5 shadow-sm bg-slate-900 rounded-lg"
                >
                  <Text className="text-xs font-bold text-white">Next: Effects & Cost</Text>
                  <ArrowRight size={14} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
          </Animated.View>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <Animated.View
            entering={FadeInRight.duration(220)}
            className="overflow-hidden bg-white border shadow-sm rounded-2xl border-slate-200"
          >
            <View className="flex-row items-center justify-between px-6 py-3.5 border-b bg-slate-50/90 border-slate-200">
              <View>
                <Text className="text-sm font-bold text-slate-900">
                  3. Change Effects & Cost Effects (INR)
                </Text>
                <Text className="text-slate-500 text-xs mt-0.5">
                  Assess operational impact across inventory, tooling, documentation & cost
                </Text>
              </View>
              <View className="px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200">
                <Text className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                  Step 3 of 3
                </Text>
              </View>
            </View>

            <View className="gap-4 p-6">
              <View>
                <Text className="mb-2 text-xs font-semibold text-slate-700">
                  Change Effects Assessment
                </Text>
                <View className="flex-row flex-wrap gap-2.5">
                  {[
                    { label: 'Product in Field', val: effectField, set: setEffectField },
                    { label: 'Product in Inventory', val: effectInv, set: setEffectInv },
                    { label: 'Fixture / Tools / Gauges', val: effectTools, set: setEffectTools },
                    { label: 'Documentation', val: effectDocs, set: setEffectDocs },
                  ].map((row) => (
                    <Pressable
                      key={row.label}
                      onPress={() => row.set(!row.val)}
                      className={`w-full md:w-[49%] flex-row items-center justify-between px-3.5 py-2.5 rounded-lg border ${
                        row.val
                          ? 'bg-blue-50/70 border-blue-400'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          row.val ? 'text-blue-950' : 'text-slate-700'
                        }`}
                      >
                        {row.label}
                      </Text>
                      <View
                        className={`w-5 h-5 rounded items-center justify-center ${
                          row.val ? 'bg-blue-600' : 'bg-white border border-slate-300'
                        }`}
                      >
                        {row.val && <Check size={12} color="#FFFFFF" />}
                      </View>
                    </Pressable>
                  ))}
                </View>

                <TextInput
                  value={effectOthers}
                  onChangeText={setEffectOthers}
                  placeholder="Other effects (or NONE)"
                  placeholderTextColor="#94A3B8"
                  className="mt-3 bg-white border border-slate-300 rounded-lg px-3.5 h-[40px] text-sm text-slate-900"
                />
              </View>

              <View className="flex-row items-center justify-between px-4 py-3 border rounded-lg bg-slate-50 border-slate-200">
                <View className="flex-1 pr-3">
                  <Text className="text-xs font-bold text-slate-900">
                    Commercial / Cost Impact Applicable? (Rule D3)
                  </Text>
                  <Text className="text-[11px] text-slate-500 mt-0.5">
                    Enable to record rework, scrap, tooling, or recertification costs in INR
                  </Text>
                </View>
                <Switch value={costApplicable} onValueChange={setCostApplicable} />
              </View>

              {costApplicable && (
                <View className="flex-row flex-wrap gap-3 p-4 border rounded-lg bg-slate-50/70 border-slate-200">
                  {[
                    { label: 'Prod. Rework', val: costRework, set: setCostRework },
                    { label: 'Prod. Scrap', val: costScrap, set: setCostScrap },
                    { label: 'Raw Matl. Scrap', val: costRaw, set: setCostRaw },
                    { label: 'Revised Tooling', val: costTooling, set: setCostTooling },
                    { label: 'Recertification', val: costRecert, set: setCostRecert },
                    { label: 'Other INR', val: costOther, set: setCostOther },
                  ].map((c) => (
                    <View key={c.label} className="w-[48%] md:w-[32%] min-w-[140px]">
                      <Text className="text-[11px] font-semibold text-slate-600 mb-1">
                        {c.label}
                      </Text>
                                            <TextInput
                        value={c.val}
                        onChangeText={(text) => {
                          const cleaned = text.replace(/[^0-9.]/g, '');
                          const parts = cleaned.split('.');
                          const nextVal =
                            parts.length > 2
                              ? `${parts[0]}.${parts.slice(1).join('')}`
                              : cleaned;
                          c.set(nextVal);
                        }}
                        keyboardType="decimal-pad"
                        inputMode="decimal"
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                        className="bg-white border border-slate-300 rounded-lg px-3 h-[38px] text-sm text-slate-900"
                      />
                    </View>
                  ))}
                </View>
              )}

              <View className="flex-row items-center justify-between px-5 py-3.5 bg-slate-900 rounded-xl">
                <View>
                  <Text className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                    Total Estimated Impact
                  </Text>
                  <Text className="text-slate-200 text-xs font-medium mt-0.5">
                    Total Costs - INR
                  </Text>
                </View>
                <Text className="text-lg font-extrabold text-white">
                  {costApplicable ? `₹${totalCost.toLocaleString('en-IN')}` : 'NA'}
                </Text>
              </View>

              <View className="flex-row items-center justify-between pt-3 border-t border-slate-100">
                <Pressable
                  onPress={() => setStep(2)}
                  className="px-5 py-2.5 border rounded-lg bg-slate-100 border-slate-200"
                >
                  <Text className="text-xs font-bold text-slate-700">← Back</Text>
                </Pressable>
                <Pressable
                  disabled={submitting || newDevelopingPart}
                  onPress={handleSubmit}
                  className={`flex-row items-center gap-2 px-5 py-2.5 rounded-lg shadow-sm ${
                    newDevelopingPart ? 'bg-slate-300' : 'bg-blue-600'
                  }`}
                >
                  <ShieldCheck size={16} color="#FFFFFF" />
                  <Text className="text-xs font-bold text-white">
                    {submitting ? 'Generating ECR #...' : 'Submit & Generate ECR'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </Animated.View>
        )}
      </View>

      {/* Add / Edit Customer Modal */}
      <Modal
        visible={customerModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCustomerModalOpen(false)}
      >
        <Pressable
          className="items-center justify-center flex-1 p-4 bg-black/40"
          onPress={() => setCustomerModalOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden bg-white border shadow-2xl rounded-2xl border-slate-200"
          >
            <View className="flex-row items-center justify-between px-5 py-3.5 bg-slate-900">
              <Text className="text-sm font-bold text-white">
                {editingCustomerId != null ? 'Edit Customer' : 'Add New Customer'}
              </Text>
              <Pressable
                onPress={() => setCustomerModalOpen(false)}
                className="p-1 rounded-lg bg-slate-800"
              >
                <X size={15} color="#CBD5E1" />
              </Pressable>
            </View>

            <View className="p-5 gap-3.5">
              <View>
                <Text className="mb-1 text-xs font-semibold text-slate-700">
                  Customer Name <Text className="text-red-600">*</Text>
                </Text>
                <TextInput
                  value={custName}
                  onChangeText={setCustName}
                  placeholder="e.g. Andritz Hydro"
                  placeholderTextColor="#94A3B8"
                  className="bg-white border border-slate-300 rounded-lg px-3.5 h-[40px] text-sm text-slate-900"
                />
              </View>

              <View>
                <Text className="mb-1 text-xs font-semibold text-slate-700">
                  Code{' '}
                  <Text className="font-normal text-slate-400">
                    {editingCustomerId != null ? '(Read-only)' : '(Optional — auto-generated)'}
                  </Text>
                </Text>
                <TextInput
                  value={custCode}
                  onChangeText={setCustCode}
                  editable={editingCustomerId == null}
                  placeholder="e.g. ANDRITZ"
                  placeholderTextColor="#94A3B8"
                  className={`border border-slate-300 rounded-lg px-3.5 h-[40px] text-sm ${
                    editingCustomerId != null
                      ? 'bg-slate-100 text-slate-500'
                      : 'bg-white text-slate-900'
                  }`}
                />
              </View>

              <View>
                <Text className="mb-1 text-xs font-semibold text-slate-700">
                  Contact Email
                </Text>
                <TextInput
                  value={custEmail}
                  onChangeText={setCustEmail}
                  placeholder="quality@customer.com"
                  placeholderTextColor="#94A3B8"
                  className="bg-white border border-slate-300 rounded-lg px-3.5 h-[40px] text-sm text-slate-900"
                />
              </View>

              <View>
                <Text className="mb-1 text-xs font-semibold text-slate-700">
                  Portal Name
                </Text>
                <TextInput
                  value={custPortal}
                  onChangeText={setCustPortal}
                  placeholder="e.g. Customer Quality Portal"
                  placeholderTextColor="#94A3B8"
                  className="bg-white border border-slate-300 rounded-lg px-3.5 h-[40px] text-sm text-slate-900"
                />
              </View>

              <View className="flex-row justify-end gap-2 pt-2">
                <Pressable
                  onPress={() => setCustomerModalOpen(false)}
                  className="px-4 py-2 border rounded-lg bg-slate-100 border-slate-200"
                >
                  <Text className="text-xs font-semibold text-slate-700">Cancel</Text>
                </Pressable>
                <Pressable
                  disabled={savingCustomer}
                  onPress={handleSaveCustomer}
                  className="px-5 py-2 bg-blue-600 rounded-lg"
                >
                  <Text className="text-xs font-bold text-white">
                    {savingCustomer
                      ? 'Saving...'
                      : editingCustomerId != null
                      ? 'Update Customer'
                      : 'Save Customer'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Add New Change Cause Modal */}
      <Modal
        visible={causeModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCauseModalOpen(false)}
      >
        <Pressable
          className="items-center justify-center flex-1 p-4 bg-black/40"
          onPress={() => setCauseModalOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden bg-white border shadow-2xl rounded-2xl border-slate-200"
          >
            <View className="flex-row items-center justify-between px-5 py-3.5 bg-slate-900">
              <View>
                <Text className="text-sm font-bold text-white">Add New Change Cause</Text>
                <Text className="text-[10px] text-slate-400">
                  Rule C1 • Master Cause Registry
                </Text>
              </View>
              <Pressable
                onPress={() => setCauseModalOpen(false)}
                className="p-1 rounded-lg bg-slate-800"
              >
                <X size={15} color="#CBD5E1" />
              </Pressable>
            </View>

            <View className="gap-4 p-5">
              <View>
                <Text className="mb-1.5 text-xs font-semibold text-slate-700">
                  Cause Name <Text className="text-red-600">*</Text>
                </Text>
                <TextInput
                  value={newCauseName}
                  onChangeText={setNewCauseName}
                  placeholder="e.g. Tolerance Optimization"
                  placeholderTextColor="#94A3B8"
                  className="bg-white border border-slate-300 rounded-lg px-3.5 h-[40px] text-sm text-slate-900"
                />
              </View>

              <View className="flex-row justify-end gap-2 pt-1">
                <Pressable
                  onPress={() => setCauseModalOpen(false)}
                  className="px-4 py-2 border rounded-lg bg-slate-100 border-slate-200"
                >
                  <Text className="text-xs font-semibold text-slate-700">Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={handleAddCause}
                  className="flex-row items-center gap-1.5 px-5 py-2 bg-blue-600 rounded-lg"
                >
                  <Plus size={14} color="#FFFFFF" />
                  <Text className="text-xs font-bold text-white">Save Cause</Text>
                </Pressable>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}