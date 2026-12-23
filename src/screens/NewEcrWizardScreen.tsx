import { SchematicBuilder } from '@/components/ecr/SchematicBuilder';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import * as DocumentPicker from 'expo-document-picker';
import { AlertTriangle, Check, FileUp, Plus, Search, X } from 'lucide-react-native';
import { ChangeTypeMaster, Customer, PartMaster, Plant } from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';

type DrawingAsset = {
  uri: string;
  name: string;
  mimeType: string;
  file?: any;
};

export function NewEcrWizardScreen({ onCreated }: { onCreated: (ecrId: number) => void }) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [plants, setPlants] = useState<Plant[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [parts, setParts] = useState<PartMaster[]>([]);
  const [changeTypes, setChangeTypes] = useState<ChangeTypeMaster[]>([]);

  const [changeSource, setChangeSource] = useState<'CUSTOMER' | 'INTERNAL'>('CUSTOMER');
  const [intakeChannel, setIntakeChannel] = useState('QUALITY_PORTAL');
  const [plantCode, setPlantCode] = useState(user?.plantCode || 'KOTHUR');
  const [plantId, setPlantId] = useState<number | undefined>(1);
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

  const todayStr = new Date().toISOString().slice(0, 10);
  const [issueDate, setIssueDate] = useState(todayStr);
  const [targetDate, setTargetDate] = useState(todayStr);

  const [effectField, setEffectField] = useState(false);
  const [effectInv, setEffectInv] = useState(false);
  const [effectTools, setEffectTools] = useState(false);
  const [effectDocs, setEffectDocs] = useState(true);
  const [effectOthers, setEffectOthers] = useState('');

  const [costApplicable, setCostApplicable] = useState(false);
  const [costRework, setCostRework] = useState('0');
  const [costScrap, setCostScrap] = useState('0');
  const [costRaw, setCostRaw] = useState('0');
  const [costTooling, setCostTooling] = useState('0');
  const [costRecert, setCostRecert] = useState('0');
  const [costOther, setCostOther] = useState('0');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      qmsApi.listPlants(),
      qmsApi.searchCustomers(''),
      qmsApi.searchParts(''),
      qmsApi.listChangeTypes(),
    ]).then(([p, c, pt, ct]) => {
      setPlants(p);
      setCustomers(c);
      setParts(pt);
      setChangeTypes(ct);
    });
  }, []);

  const handleSearchParts = async (q: string) => {
    setPartQuery(q);
    const res = await qmsApi.searchParts(q);
    setParts(res);
  };

  const selectPart = (p: PartMaster) => {
    setPartId(p.id);
    setPartNumber(p.partNumber || '');
    setDrawingNumber(p.drawingNumber);
    setPartName(p.partName);
    setNewDevelopingPart(p.developingPart);
  };

  const toggleChangeType = (id: number) => {
    setSelectedTypeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleAddCause = async () => {
    if (!newCauseName.trim()) return;
    try {
      const created = await qmsApi.addChangeType(newCauseName.trim());
      setChangeTypes((prev) => [...prev, created]);
      setSelectedTypeIds((prev) => [...prev, created.id]);
      setNewCauseName('');
      showToast('New change cause registered', 'success');
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const retrospective = !!targetDate && !!issueDate && targetDate < issueDate;

  const totalCost = costApplicable
    ? [costRework, costScrap, costRaw, costTooling, costRecert, costOther].reduce((sum, val) => sum + (parseFloat(val) || 0), 0)
    : 0;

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
    <ScrollView className="flex-1 bg-slate-50" contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }}>
      <View className="flex-row items-center justify-between">
        <View>
          <Text className="text-slate-900 font-extrabold text-xl">Raise Engineering Change Request</Text>
          <Text className="text-slate-500 text-xs mt-0.5">Format MSMFT:F:1602 • Auto-Numbered YYYY-NNN</Text>
        </View>
        <View className="flex-row gap-1.5">
          {[1, 2, 3].map((n) => (
            <Pressable key={n} onPress={() => setStep(n as 1 | 2 | 3)} className={`w-8 h-8 rounded-full items-center justify-center ${step === n ? 'bg-red-600' : 'bg-slate-200'}`}>
              <Text className={`text-xs font-bold ${step === n ? 'text-white' : 'text-slate-700'}`}>{n}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {step === 1 && (
        <Animated.View entering={FadeInRight.duration(220)} className="bg-white rounded-2xl border border-slate-200 p-5 gap-4">
          <Text className="text-slate-900 font-bold text-base">1. Plant, Route & Master Part / Drawing Selection</Text>
          <View className="flex-row flex-wrap gap-3">
            <View className="flex-1 min-w-[200px]">
              <Text className="text-xs font-semibold text-slate-600 mb-1.5">Change Source (Rule A3)</Text>
              <View className="flex-row gap-2">
                {(['CUSTOMER', 'INTERNAL'] as const).map((s) => (
                  <Pressable key={s} onPress={() => setChangeSource(s)} className={`flex-1 py-2.5 rounded-xl border items-center ${changeSource === s ? 'bg-slate-900 border-slate-900' : 'bg-slate-50 border-slate-200'}`}>
                    <Text className={`text-xs font-bold ${changeSource === s ? 'text-white' : 'text-slate-700'}`}>{s}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View className="flex-1 min-w-[200px]">
              <Text className="text-xs font-semibold text-slate-600 mb-1.5">Intake Route (Rule B1)</Text>
              <View className="flex-row gap-1.5">
                {['MARKETING', 'QUALITY_PORTAL', 'INTERNAL'].map((ch) => (
                  <Pressable key={ch} onPress={() => setIntakeChannel(ch)} className={`flex-1 py-2.5 rounded-xl border items-center ${intakeChannel === ch ? 'bg-red-600 border-red-600' : 'bg-slate-50 border-slate-200'}`}>
                    <Text className={`text-[11px] font-bold ${intakeChannel === ch ? 'text-white' : 'text-slate-700'}`}>{ch.replace('_', ' ')}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>

          <View>
            <Text className="text-xs font-semibold text-slate-600 mb-1.5">Plant</Text>
            <View className="flex-row flex-wrap gap-2">
              {plants.map((p) => (
                <Pressable key={p.id} onPress={() => { setPlantId(p.id); setPlantCode(p.code); }} className={`px-3.5 py-2 rounded-xl border ${plantCode === p.code ? 'bg-slate-900 border-slate-900' : 'bg-slate-50 border-slate-200'}`}>
                  <Text className={`text-xs font-semibold ${plantCode === p.code ? 'text-white' : 'text-slate-700'}`}>{p.code}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {changeSource === 'CUSTOMER' && (
            <View>
              <Text className="text-xs font-semibold text-slate-600 mb-1.5">Customer</Text>
              <View className="flex-row flex-wrap gap-2">
                {customers.map((c) => (
                  <Pressable key={c.id} onPress={() => { setCustomerId(c.id); setCustomerName(c.name); }} className={`px-3.5 py-2 rounded-xl border ${customerName === c.name ? 'bg-slate-900 border-slate-900' : 'bg-slate-50 border-slate-200'}`}>
                    <Text className={`text-xs font-semibold ${customerName === c.name ? 'text-white' : 'text-slate-700'}`}>{c.name}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          <View className="border-t border-slate-100 pt-3">
            <Text className="text-xs font-semibold text-slate-700 mb-1.5">Search Master Parts (Part # or Drawing # — Rule H1/H2)</Text>
            <View className="flex-row items-center gap-2 border border-slate-300 rounded-xl px-3 bg-slate-50 mb-2">
              <Search size={15} color="#64748B" />
              <TextInput value={partQuery} onChangeText={handleSearchParts} placeholder="Type 3337028, Exciter, PEL-..." className="flex-1 py-2 text-sm" />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-2 pb-1">
                {parts.map((pt) => (
                  <Pressable key={pt.id} onPress={() => selectPart(pt)} className={`p-2.5 rounded-xl border ${partId === pt.id ? 'bg-red-50 border-red-400' : 'bg-slate-50 border-slate-200'}`}>
                    <Text className="text-xs font-bold text-slate-900">{pt.partName}</Text>
                    <Text className="text-[11px] text-slate-500">Drg: {pt.drawingNumber} • {pt.currentRevision}{pt.developingPart ? ' • DEV PART' : ''}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </View>

          <View className="flex-row flex-wrap gap-3">
            <View className="flex-1 min-w-[180px]">
              <Text className="text-xs font-semibold text-slate-600 mb-1">Part Name *</Text>
              <TextInput value={partName} onChangeText={setPartName} placeholder="e.g. Exciter Stator Frame" className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            </View>
            <View className="flex-1 min-w-[150px]">
              <Text className="text-xs font-semibold text-slate-600 mb-1">Drawing Number</Text>
              <TextInput value={drawingNumber} onChangeText={setDrawingNumber} placeholder="e.g. 3337028" className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            </View>
            <View className="flex-1 min-w-[150px]">
              <Text className="text-xs font-semibold text-slate-600 mb-1">Part Number (Optional)</Text>
              <TextInput value={partNumber} onChangeText={setPartNumber} placeholder="e.g. PEL-ESF-3337028" className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            </View>
          </View>

          <View className="border-t border-slate-100 pt-3 gap-2.5">
            <View className="flex-row items-center justify-between">
              <View className="flex-1 pr-3">
                <Text className="text-xs font-bold text-slate-900">Drawing (optional — Rule G2)</Text>
                <Text className="text-[11px] text-slate-500 mt-0.5">
                  Attach the PDF, PNG or JPG you are changing. The original is stored unmodified;
                  Engineering still publishes the controlled revision from the Drawing Vault.
                </Text>
              </View>
             {drawingAsset ? (
                <Pressable
                  onPress={() => setDrawingAsset(null)}
                  className="flex-row items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <X size={14} color="#334155" />
                  <Text className="text-slate-700 text-xs font-semibold">Remove</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={pickDrawing}
                  className="flex-row items-center gap-1.5 bg-slate-900 px-3.5 py-2.5 rounded-xl"
                >
                  <FileUp size={14} color="#FFFFFF" />
                  <Text className="text-white text-xs font-bold">Attach drawing</Text>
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
                  className="w-56 border border-emerald-300 rounded-xl px-3 py-2 text-xs bg-white"
                />
              </View>
            ) : (
              <Text className="text-[11px] text-slate-400">
                No drawing attached — the ECR will be raised on the part and drawing number above.
              </Text>
            )}
          </View>

          <SchematicBuilder onReady={setSchematic} />

          <View className="flex-row items-center justify-between bg-amber-50 border border-amber-200 rounded-xl p-3">
            <View className="flex-1 pr-3">
              <Text className="text-xs font-bold text-amber-900">Is this a New Developing Part? (Rule A2)</Text>
              <Text className="text-[11px] text-amber-800">ECR is not applicable for new developing parts regardless of revision status.</Text>
            </View>
            <Switch value={newDevelopingPart} onValueChange={setNewDevelopingPart} />
          </View>

          {newDevelopingPart && (
            <View className="bg-red-50 border border-red-300 rounded-xl p-3 flex-row items-center gap-2">
              <AlertTriangle size={18} color="#DC2626" />
              <Text className="text-xs text-red-800 font-semibold flex-1">
                Blocked by Rule A2: Use the Drawing Vault to upload the revised drawing and trigger an Engineering Alert Mail instead of raising an ECR.
              </Text>
            </View>
          )}

          <Pressable onPress={() => setStep(2)} className="self-end bg-slate-900 px-5 py-3 rounded-xl">
            <Text className="text-white text-xs font-bold">Next: Change Details →</Text>
          </Pressable>
        </Animated.View>
      )}

      {step === 2 && (
        <Animated.View entering={FadeInRight.duration(220)} className="bg-white rounded-2xl border border-slate-200 p-5 gap-4">
          <Text className="text-slate-900 font-bold text-base">2. Change Types, Multi-Language Translation & Dates</Text>
          <View>
            <Text className="text-xs font-semibold text-slate-600 mb-2">Type of Change (Multi-select enabled — Rule C4)</Text>
            <View className="flex-row flex-wrap gap-2">
              {changeTypes.map((ct) => {
                const selected = selectedTypeIds.includes(ct.id);
                return (
                  <Pressable key={ct.id} onPress={() => toggleChangeType(ct.id)} className={`flex-row items-center gap-1.5 px-3 py-2 rounded-xl border ${selected ? 'bg-red-600 border-red-600' : 'bg-slate-50 border-slate-200'}`}>
                    {selected && <Check size={13} color="#FFFFFF" />}
                    <Text className={`text-xs font-semibold ${selected ? 'text-white' : 'text-slate-700'}`}>{ct.name}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View className="flex-row gap-2 mt-3">
              <TextInput value={newCauseName} onChangeText={setNewCauseName} placeholder="Add new change cause (Rule C1)..." className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-xs" />
              <Pressable onPress={handleAddCause} className="flex-row items-center gap-1 bg-slate-900 px-3.5 py-2 rounded-xl">
                <Plus size={14} color="#FFFFFF" />
                <Text className="text-white text-xs font-semibold">Add Cause</Text>
              </Pressable>
            </View>
          </View>

          <View className="flex-row flex-wrap gap-3">
            <View className="flex-1 min-w-[160px]">
              <Text className="text-xs font-semibold text-slate-600 mb-1">Reference (Email / Portal Ref)</Text>
              <TextInput value={referenceText} onChangeText={setReferenceText} placeholder="e.g. Fw_ Exciter Stator frame latest rev.msg" className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            </View>
            <View className="flex-1 min-w-[140px]">
              <Text className="text-xs font-semibold text-slate-600 mb-1">Source Language (Rule B2)</Text>
              <TextInput value={originalLanguage} onChangeText={setOriginalLanguage} placeholder="English / German / Japanese" className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            </View>
          </View>

          {originalLanguage.toLowerCase() !== 'english' && (
            <View>
              <Text className="text-xs font-semibold text-slate-600 mb-1">Original Language Drawing Text</Text>
              <TextInput value={originalDescription} onChangeText={setOriginalDescription} multiline placeholder="e.g. Kein Durchgangsloch..." className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm min-h-[60px]" />
            </View>
          )}

          <View>
            <Text className="text-xs font-semibold text-slate-600 mb-1">Description of Change (Translated English) *</Text>
            <TextInput value={changeDescription} onChangeText={setChangeDescription} multiline placeholder="Describe exact dimensional, tooling, process, or specification change..." className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm min-h-[90px]" />
          </View>

          <View>
            <Text className="text-xs font-semibold text-slate-600 mb-1">Reason for Change</Text>
            <TextInput value={changeReason} onChangeText={setChangeReason} multiline placeholder="Why is this change required?" className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm min-h-[60px]" />
          </View>

          <View className="flex-row flex-wrap gap-3">
            <View className="flex-1 min-w-[150px]">
              <Text className="text-xs font-semibold text-slate-600 mb-1">Issue Date (YYYY-MM-DD)</Text>
              <TextInput value={issueDate} onChangeText={setIssueDate} className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            </View>
            <View className="flex-1 min-w-[150px]">
              <Text className="text-xs font-semibold text-slate-600 mb-1">Target Implementation Date</Text>
              <TextInput value={targetDate} onChangeText={setTargetDate} className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
            </View>
          </View>

          {retrospective && (
            <View className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex-row items-center gap-2">
              <AlertTriangle size={16} color="#D97706" />
              <Text className="text-xs text-amber-900 flex-1">Soft Notice (Rule I1): Target date precedes Issue Date. Allowed for retrospective documentation.</Text>
            </View>
          )}

          <View className="flex-row justify-between">
            <Pressable onPress={() => setStep(1)} className="px-4 py-3 rounded-xl bg-slate-100">
              <Text className="text-slate-700 text-xs font-bold">← Back</Text>
            </Pressable>
            <Pressable onPress={() => setStep(3)} className="bg-slate-900 px-5 py-3 rounded-xl">
              <Text className="text-white text-xs font-bold">Next: Effects & Cost →</Text>
            </Pressable>
          </View>
        </Animated.View>
      )}

      {step === 3 && (
        <Animated.View entering={FadeInRight.duration(220)} className="bg-white rounded-2xl border border-slate-200 p-5 gap-4">
          <Text className="text-slate-900 font-bold text-base">3. Change Effects & Cost Effects (INR)</Text>
          <View className="gap-2">
            {[
              { label: 'Product in Field', val: effectField, set: setEffectField },
              { label: 'Product in Inventory', val: effectInv, set: setEffectInv },
              { label: 'Fixture / Tools / Gauges', val: effectTools, set: setEffectTools },
              { label: 'Documentation', val: effectDocs, set: setEffectDocs },
            ].map((row) => (
              <Pressable key={row.label} onPress={() => row.set(!row.val)} className="flex-row items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <Text className="text-sm font-medium text-slate-800">{row.label}</Text>
                <View className={`w-6 h-6 rounded-md items-center justify-center ${row.val ? 'bg-slate-900' : 'bg-white border border-slate-300'}`}>
                  {row.val && <Check size={14} color="#FFFFFF" />}
                </View>
              </Pressable>
            ))}
            <TextInput value={effectOthers} onChangeText={setEffectOthers} placeholder="Other effects (or NONE)" className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm" />
          </View>

          <View className="flex-row items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-200">
            <Text className="text-sm font-bold text-slate-800">Commercial / Cost Impact Applicable? (Rule D3)</Text>
            <Switch value={costApplicable} onValueChange={setCostApplicable} />
          </View>

          {costApplicable && (
            <View className="flex-row flex-wrap gap-2.5">
              {[
                { label: 'Prod. Rework', val: costRework, set: setCostRework },
                { label: 'Prod. Scrap', val: costScrap, set: setCostScrap },
                { label: 'Raw Matl. Scrap', val: costRaw, set: setCostRaw },
                { label: 'Revised Tooling', val: costTooling, set: setCostTooling },
                { label: 'Recertification', val: costRecert, set: setCostRecert },
                { label: 'Other INR', val: costOther, set: setCostOther },
              ].map((c) => (
                <View key={c.label} className="w-[48%] min-w-[140px]">
                  <Text className="text-[11px] font-semibold text-slate-600 mb-1">{c.label}</Text>
                  <TextInput value={c.val} onChangeText={c.set} keyboardType="numeric" className="border border-slate-300 rounded-xl px-3 py-2 text-sm" />
                </View>
              ))}
            </View>
          )}

          <View className="bg-slate-900 rounded-xl p-4 flex-row items-center justify-between">
            <Text className="text-slate-300 text-xs font-semibold">Total Costs - INR</Text>
            <Text className="text-white text-lg font-extrabold">{costApplicable ? `₹${totalCost.toLocaleString('en-IN')}` : 'NA'}</Text>
          </View>

          <View className="flex-row justify-between pt-2">
            <Pressable onPress={() => setStep(2)} className="px-4 py-3 rounded-xl bg-slate-100">
              <Text className="text-slate-700 text-xs font-bold">← Back</Text>
            </Pressable>
            <Pressable disabled={submitting || newDevelopingPart} onPress={handleSubmit} className={`px-6 py-3 rounded-xl ${newDevelopingPart ? 'bg-slate-300' : 'bg-red-600'}`}>
              <Text className="text-white text-xs font-bold">{submitting ? 'Generating ECR #...' : 'Submit & Generate ECR'}</Text>
            </Pressable>
          </View>
        </Animated.View>
      )}
    </ScrollView>
  );
}
