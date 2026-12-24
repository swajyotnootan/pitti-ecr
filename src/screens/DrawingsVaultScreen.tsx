import React, { useEffect, useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { Bell, FolderLock, Plus, Search } from 'lucide-react-native';
import { ControlledDrawing, EngineeringAlertLog } from '@/types/qms';
import * as DocumentPicker from 'expo-document-picker';
import { fetchDrawing, openDrawing } from '@/utils/openDrawing';
import { qmsApi } from '@/services/qmsApi';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { AnimatedCard } from '@/components/ui/AnimatedCard';
import { StatusBadge } from '@/components/ui/StatusBadge';

export function DrawingsVaultScreen() {
  const { canViewObsolete } = useAuth();
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [drawings, setDrawings] = useState<ControlledDrawing[]>([]);
  const [alerts, setAlerts] = useState<EngineeringAlertLog[]>([]);
  const [loading, setLoading] = useState(false);

  const [showPublish, setShowPublish] = useState(false);
  const [drgNo, setDrgNo] = useState('');
  const [partName, setPartName] = useState('');
  const [revNo, setRevNo] = useState('REV-06');
  const [file, setFile] = useState<any>(null);
  const [summary, setSummary] = useState('');
  const [ecrId, setEcrId] = useState<number | undefined>(undefined);
  const [sendAlert, setSendAlert] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [drgs, alts] = await Promise.all([
        qmsApi.listDrawings(query.trim() || undefined),
        qmsApi.listAlerts(),
      ]);
      setDrawings(drgs);
      setAlerts(alts);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const fromEcr = async (d: ControlledDrawing) => {
    try {
      const blob = await (await fetchDrawing(d.id)).blob();
      setFile({ name: d.fileName, file: new File([blob], d.fileName, { type: blob.type }) });
      setDrgNo(d.drawingNumber);
      setPartName(d.partName);
      setRevNo(d.revisionNo === 'PROPOSED' ? '' : d.revisionNo);
      setSummary(d.changeSummary || '');
      setEcrId(d.ecrId);
      setShowPublish(true);
      showToast('Loaded into Publish form. Check the revision, then publish.', 'success');
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const handlePublish = async () => {
    if (!drgNo.trim() || !partName.trim() || !file) return;
    try {
      const form = new FormData();
      form.append('drawingNumber', drgNo.trim());
      form.append('partName', partName.trim());
      form.append('revisionNo', revNo.trim());
      form.append('changeSummary', summary);
      form.append('sendEngineeringAlert', String(sendAlert));
      form.append('file', Platform.OS === 'web' && file.file ? file.file : ({ uri: file.uri, name: file.name, type: file.mimeType || 'application/octet-stream' } as any));
      if (ecrId) form.append('ecrId', String(ecrId));
      await qmsApi.publishDrawing(form);
      setEcrId(undefined);
      setShowPublish(false);
      setDrgNo('');
      setPartName('');
      setFile(null);
      setSummary('');
      showToast('Drawing published & previous active revisions moved to OBSOLETE vault', 'success');
      load();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-slate-50"
      contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View>
          <Text className="text-slate-900 font-extrabold text-xl">Controlled Drawing Server</Text>
          <Text className="text-slate-500 text-xs mt-0.5">Active Revisions & Engineering-Only Obsolete Vault (Rules A2, G1, G2)</Text>
        </View>
        {canViewObsolete && (
          <Pressable onPress={() => setShowPublish(!showPublish)} className="bg-red-600 px-4 py-2.5 rounded-xl flex-row items-center gap-1.5">
            <Plus size={15} color="#FFFFFF" />
            <Text className="text-white text-xs font-bold">Publish Revision</Text>
          </Pressable>
        )}
      </View>

      {!canViewObsolete && (
        <View className="bg-slate-900 rounded-2xl p-3.5 flex-row items-center gap-3">
          <FolderLock size={18} color="#FBBF24" />
          <Text className="text-slate-200 text-xs flex-1">
            Security Policy (Rule G2): Previous / OBSOLETE revisions are restricted exclusively to Engineering users. Only latest ACTIVE revisions are shown to your role.
          </Text>
        </View>
      )}

      {showPublish && canViewObsolete && (
        <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-3">
          <Text className="text-slate-900 font-bold text-sm">Upload Revised Drawing & Auto-Archive Previous Version</Text>
          <View className="flex-row flex-wrap gap-2.5">
            <TextInput value={drgNo} onChangeText={setDrgNo} placeholder="Drawing Number (e.g. 3337028)" className="flex-1 min-w-[140px] border border-slate-300 rounded-xl px-3 py-2 text-xs" />
            <TextInput value={partName} onChangeText={setPartName} placeholder="Part Name" className="flex-1 min-w-[160px] border border-slate-300 rounded-xl px-3 py-2 text-xs" />
            <TextInput value={revNo} onChangeText={setRevNo} placeholder="Revision (e.g. REV-06)" className="w-28 border border-slate-300 rounded-xl px-3 py-2 text-xs" />
          </View>
          <Pressable onPress={async () => { const r = await DocumentPicker.getDocumentAsync({ type: '*/*' }); if (!r.canceled) { setFile(r.assets[0]); setEcrId(undefined); } }} className="border border-dashed border-slate-400 rounded-xl px-3 py-2">
            <Text className="text-xs text-slate-700">{file ? file.name : 'Choose drawing (PDF, PNG, JPG, DXF)'}</Text>
          </Pressable>
          <TextInput value={summary} onChangeText={setSummary} placeholder="Revision column change reason..." className="border border-slate-300 rounded-xl px-3 py-2 text-xs" />
          <View className="flex-row items-center justify-between">
            <Text className="text-xs font-semibold text-slate-700">Send Engineering Alert Mail to all concerned (Rule A2)</Text>
            <Switch value={sendAlert} onValueChange={setSendAlert} />
          </View>
          <Pressable onPress={handlePublish} className="self-end bg-slate-900 px-5 py-2.5 rounded-xl">
            <Text className="text-white text-xs font-bold">Publish & Archive Old</Text>
          </Pressable>
        </View>
      )}

      <View className="flex-row items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1">
        <Search size={16} color="#64748B" />
        <TextInput value={query} onChangeText={setQuery} onSubmitEditing={load} placeholder="Filter by Drawing Number..." className="flex-1 py-2 text-sm" />
        <Pressable onPress={load} className="bg-slate-900 px-3 py-1.5 rounded-lg">
          <Text className="text-white text-xs font-semibold">Filter</Text>
        </Pressable>
      </View>

      {drawings.map((d, idx) => (
        <AnimatedCard key={d.id} delay={idx * 40} className="p-4">
          <View className="flex-row items-start justify-between gap-2">
            <View className="flex-1">
              <Text className="text-slate-900 font-bold text-sm">{d.drawingNumber} — {d.partName} ({d.revisionNo})</Text>
              <Text className="text-xs text-slate-500 mt-0.5">File: {d.fileName} • Uploaded by {d.uploadedBy}</Text>
              {d.changeSummary ? <Text className="text-xs text-slate-700 mt-1.5">{d.changeSummary}</Text> : null}
            </View>
            <Pressable onPress={() => openDrawing(d.id, d.fileName).catch((e) => showToast(e.message, 'error'))} className="px-3 py-1.5 rounded-lg bg-slate-900">
              <Text className="text-white text-[11px] font-bold">View</Text>
            </Pressable>
            {canViewObsolete && Platform.OS === 'web' && d.status === 'PROPOSED' && !/\.svg$/i.test(d.fileName) && (
              <Pressable onPress={() => fromEcr(d)} className="px-3 py-1.5 rounded-lg bg-red-600">
                <Text className="text-white text-[11px] font-bold">Publish this</Text>
              </Pressable>
            )}
            <StatusBadge status={d.status} />
          </View>
        </AnimatedCard>
      ))}

      <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-2.5">
        <View className="flex-row items-center gap-2">
          <Bell size={16} color="#DC2626" />
          <Text className="text-slate-900 font-bold text-sm">Engineering Alert Mail Dispatch Log</Text>
        </View>
        {alerts.map((a) => (
          <View key={a.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <Text className="text-xs font-bold text-slate-900">{a.subject}</Text>
            <Text className="text-[11px] text-slate-500 mt-0.5">To: {a.recipients} • Sent by {a.sentBy}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
