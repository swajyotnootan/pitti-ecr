import { SchematicBuilder } from '@/components/ecr/SchematicBuilder';
import { DrawingImage } from '@/components/ecr/DrawingImage';
import React, { useEffect, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { ArrowLeftRight, Image as ImageIcon, Plus, Ruler, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react-native';
import { DrawingComparison } from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { useToast } from '@/context/ToastContext';

interface RevComparisonViewProps {
  ecrId: number;
  drawingNumber: string;
  partName: string;
  comparisons: DrawingComparison[];
  readOnly: boolean;
  onRefresh: () => void;
}

export function RevComparisonView({
  ecrId,
  drawingNumber,
  partName,
  comparisons,
  readOnly,
  onRefresh,
}: RevComparisonViewProps) {
  const { showToast } = useToast();
  const [showAdd, setShowAdd] = useState(false);
  const [diagram, setDiagram] = useState<{ dimensionsJson: string; svg: string } | null>(null);

  const saveDiagram = async () => {
    if (!diagram) return;
    try {
      await qmsApi.generateSchematic(ecrId, diagram);
      showToast('Saved as the new side of the comparison', 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };
  const [vault, setVault] = useState<any>(null);
  const [vaultNote, setVaultNote] = useState('Looking in the Drawing Vault…');

  useEffect(() => {
    const number = (drawingNumber || '').trim();
    setVault(null);
    if (!number) {
      setVaultNote('This ECR has no drawing number, so nothing can be matched in the vault.');
      return;
    }
    qmsApi.listDrawings(number)
      .then((list) => {
        const found = list.find((d) => d.status === 'ACTIVE' && d.drawingNumber.trim().toLowerCase() === number.toLowerCase());
        setVault(found || null);
        setVaultNote(found ? '' : `No ACTIVE drawing numbered "${number}" in the Drawing Vault.`);
      })
      .catch((e) => setVaultNote(`Could not read the vault: ${e.message}`));
  }, [drawingNumber]);
  const [oldRevision, setOldRevision] = useState('REV-03');
  const [newRevision, setNewRevision] = useState('REV-05');
  const [highlightSummary, setHighlightSummary] = useState('');
  const [oldNotes, setOldNotes] = useState('');
  const [newNotes, setNewNotes] = useState('');

  // Image URLs for the comparison sheet (Page 4 of the ECR PDF)
  const [oldImageUrl, setOldImageUrl] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [combinedImageUrl, setCombinedImageUrl] = useState('');
  const [uploading, setUploading] = useState<'OLD' | 'NEW' | 'COMBINED' | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePts, setMeasurePts] = useState<{ x: number; y: number }[]>([]);

  const measuredMm =
    measurePts.length === 2
      ? (
          Math.hypot(measurePts[1].x - measurePts[0].x, measurePts[1].y - measurePts[0].y) * 0.264583
        ).toFixed(2)
      : null;

  const pickImage = async (which: 'OLD' | 'NEW' | 'COMBINED') => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'image/*',
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.length) return;
      const asset = picked.assets[0];

      setUploading(which);
      const form = new FormData();
      if (Platform.OS === 'web' && (asset as any).file) {
        form.append('file', (asset as any).file);
      } else {
        form.append('file', {
          uri: asset.uri,
          name: asset.name,
          type: asset.mimeType || 'image/png',
        } as any);
      }

      const att = await qmsApi.uploadAttachment(ecrId, `COMPARISON_IMAGE_${which}`, form);
      const url = qmsApi.attachmentDownloadUrl(att.id);

      if (which === 'OLD') setOldImageUrl(url);
      if (which === 'NEW') setNewImageUrl(url);
      if (which === 'COMBINED') setCombinedImageUrl(url);

      showToast(`${asset.name} uploaded`, 'success');
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setUploading(null);
    }
  };

  const resetForm = () => {
    setHighlightSummary('');
    setOldNotes('');
    setNewNotes('');
    setOldImageUrl('');
    setNewImageUrl('');
    setCombinedImageUrl('');
  };

  const handleCreate = async () => {
    try {
      await qmsApi.saveComparison(ecrId, {
        drawingNumber: drawingNumber || 'N/A',
        partName,
        oldRevision,
        newRevision,
        highlightSummary,
        oldCalloutNotes: oldNotes,
        newCalloutNotes: newNotes,
        oldRevisionImageUrl: oldImageUrl || undefined,
        newRevisionImageUrl: newImageUrl || undefined,
        combinedComparisonImageUrl: combinedImageUrl || undefined,
      });
      setShowAdd(false);
      resetForm();
      showToast('Rev-to-Rev comparison saved', 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const uploadBtnLabel = (which: 'OLD' | 'NEW' | 'COMBINED', current: string) => {
    if (uploading === which) return 'Uploading…';
    if (current) return `✓ ${which === 'COMBINED' ? 'Sheet' : which === 'OLD' ? 'Old Rev' : 'New Rev'} uploaded`;
    return `+ Upload ${which === 'COMBINED' ? 'Comparison Sheet (Page 4)' : which === 'OLD' ? 'Old Rev Image' : 'New Rev Image'}`;
  };

  return (
    <View className="gap-4">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <ArrowLeftRight size={18} color="#0F172A" />
          <Text className="text-slate-900 font-bold text-base">
            Rev-to-Rev Drawing Comparison (Rule G2)
          </Text>
        </View>
        {!readOnly && (
          <Pressable
            onPress={() => setShowAdd(!showAdd)}
            className="flex-row items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900"
          >
            <Plus size={14} color="#FFFFFF" />
            <Text className="text-white text-xs font-semibold">Add Comparison</Text>
          </Pressable>
        )}
      </View>

      <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-2">
        <Text className="text-xs font-bold text-slate-900">
          {vault ? `Current vault drawing: ${vault.drawingNumber} (${vault.revisionNo})` : 'Current vault drawing'}
        </Text>
        {vault ? (
          <DrawingImage url={qmsApi.drawingFileUrl(vault.id)} style={{ width: '100%', height: 260 }} />
        ) : (
          <Text className="text-xs text-amber-800">{vaultNote}</Text>
        )}
      </View>

      {!readOnly && (
        <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-2">
          <SchematicBuilder onReady={setDiagram} />
          {diagram && (
            <Pressable onPress={saveDiagram} className="self-end bg-blue-600 px-4 py-2 rounded-xl">
              <Text className="text-white text-xs font-bold">Save as new diagram</Text>
            </Pressable>
          )}
        </View>
      )}

      {showAdd && (
        <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-3">
          <View className="flex-row gap-3">
            <TextInput
              value={oldRevision}
              onChangeText={setOldRevision}
              placeholder="Old Rev (e.g. Revision - 3)"
              className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
            <TextInput
              value={newRevision}
              onChangeText={setNewRevision}
              placeholder="New Rev (e.g. Revision - 5)"
              className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </View>
          <TextInput
            value={highlightSummary}
            onChangeText={setHighlightSummary}
            placeholder="Highlighted Change Summary"
            className="border border-slate-300 rounded-xl px-3 py-2 text-sm"
          />
          <View className="flex-row gap-3">
            <TextInput
              value={oldNotes}
              onChangeText={setOldNotes}
              multiline
              placeholder="Old Revision Callouts"
              className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-sm min-h-[70px]"
            />
            <TextInput
              value={newNotes}
              onChangeText={setNewNotes}
              multiline
              placeholder="New Revision Highlighted Callouts"
              className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-sm min-h-[70px]"
            />
          </View>

          {/* Image upload row — Page 4 comparison sheet */}
          <View className="border-t border-slate-100 pt-3 gap-2">
            <Text className="text-xs font-bold text-slate-700">
              Attach Drawing Images (Page 4 of ECR PDF)
            </Text>
            <View className="flex-row flex-wrap gap-2">
              <Pressable
                onPress={() => pickImage('COMBINED')}
                disabled={uploading !== null}
                className={`flex-row items-center gap-1.5 px-3 py-2 rounded-xl border ${
                  combinedImageUrl
                    ? 'bg-emerald-50 border-emerald-300'
                    : 'bg-slate-100 border-slate-200'
                }`}
              >
                <ImageIcon size={14} color={combinedImageUrl ? '#047857' : '#0F172A'} />
                <Text
                  className={`text-xs font-semibold ${
                    combinedImageUrl ? 'text-emerald-800' : 'text-slate-800'
                  }`}
                >
                  {uploadBtnLabel('COMBINED', combinedImageUrl)}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => pickImage('OLD')}
                disabled={uploading !== null}
                className={`px-3 py-2 rounded-xl border ${
                  oldImageUrl ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-100 border-slate-200'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    oldImageUrl ? 'text-emerald-800' : 'text-slate-800'
                  }`}
                >
                  {uploadBtnLabel('OLD', oldImageUrl)}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => pickImage('NEW')}
                disabled={uploading !== null}
                className={`px-3 py-2 rounded-xl border ${
                  newImageUrl ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-100 border-slate-200'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    newImageUrl ? 'text-emerald-800' : 'text-slate-800'
                  }`}
                >
                  {uploadBtnLabel('NEW', newImageUrl)}
                </Text>
              </Pressable>
            </View>
            {combinedImageUrl ? (
              <View className="bg-slate-50 border border-slate-200 rounded-xl p-2 mt-1">
                <DrawingImage url={combinedImageUrl} style={{ width: '100%', height: 180 }} />
              </View>
            ) : null}
          </View>

          <Pressable
            onPress={handleCreate}
            className="self-end bg-blue-600 px-4 py-2 rounded-xl"
          >
            <Text className="text-white text-xs font-bold">Save Comparison Sheet</Text>
          </Pressable>
        </View>
      )}

      {comparisons.length === 0 ? (
        <View className="bg-white rounded-2xl border border-dashed border-slate-300 p-6 items-center">
          <Text className="text-slate-500 text-sm">
            No revision comparison sheet recorded yet for this ECR.
          </Text>
        </View>
      ) : (
        comparisons.map((cmp) => (
          <View key={cmp.id} className="bg-white rounded-2xl border border-slate-200 p-4 gap-3">
            <View className="flex-row items-center justify-between border-b border-slate-100 pb-2">
              <Text className="text-slate-900 font-bold text-sm">
                {cmp.drawingNumber} — {cmp.partName}
              </Text>
              <Text className="text-xs text-slate-400">By {cmp.createdBy}</Text>
            </View>

            {/* Text comparison boxes (existing) */}
            <View className="flex-col md:flex-row gap-3">
              <View className="flex-1 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <View className="bg-slate-200 self-start px-3 py-1 rounded-full mb-2">
                  <Text className="text-slate-800 text-xs font-bold">{cmp.oldRevision}</Text>
                </View>
                <Text className="text-slate-700 text-xs leading-5">
                  {cmp.oldCalloutNotes || 'Baseline drawing state'}
                </Text>
              </View>
              <View className="flex-1 bg-amber-50/70 border border-amber-300 rounded-xl p-3.5">
                <View className="bg-amber-400 self-start px-3 py-1 rounded-full mb-2">
                  <Text className="text-slate-900 text-xs font-bold">
                    {cmp.newRevision} (Highlighted)
                  </Text>
                </View>
                <Text className="text-slate-900 text-xs font-medium leading-5">
                  {cmp.newCalloutNotes || cmp.highlightSummary}
                </Text>
              </View>
            </View>

            {/* Smart Zoom & Measure Toolbar */}
            <View className="flex-row flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <View className="flex-row items-center gap-1.5">
                <Pressable
                  onPress={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))}
                  className="p-1.5 rounded-lg bg-white border border-slate-200"
                >
                  <ZoomOut size={14} color="#334155" />
                </Pressable>
                <Text className="text-xs font-bold text-slate-700 px-1.5">{zoom}x</Text>
                <Pressable
                  onPress={() => setZoom((z) => Math.min(3, +(z + 0.5).toFixed(1)))}
                  className="p-1.5 rounded-lg bg-white border border-slate-200"
                >
                  <ZoomIn size={14} color="#334155" />
                </Pressable>
                <Pressable
                  onPress={() => { setZoom(1); setMeasurePts([]); setMeasureMode(false); }}
                  className="p-1.5 rounded-lg bg-white border border-slate-200"
                >
                  <RotateCcw size={14} color="#334155" />
                </Pressable>
              </View>
              <View className="flex-row items-center gap-2">
                {measuredMm && (
                  <Text className="text-xs font-bold text-blue-700 bg-sky-50 px-2.5 py-1 rounded-lg border border-sky-200">
                    Measured: {measuredMm} mm
                  </Text>
                )}
                
              </View>
            </View>

            {/* Visual comparison image (Page 4) */}
            {cmp.combinedComparisonImageUrl ? (
              <ScrollView horizontal showsHorizontalScrollIndicator className="bg-white border border-slate-200 rounded-xl p-2">
                <Pressable
                  onPress={(e: any) => {
                    if (!measureMode) return;
                    const pt = { x: e.nativeEvent?.locationX ?? 0, y: e.nativeEvent?.locationY ?? 0 };
                    setMeasurePts((prev) => (prev.length >= 2 ? [pt] : [...prev, pt]));
                  }}
                >
                  <Text className="text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Rev-to-Rev Comparison Sheet ({zoom}x)
                  </Text>
                  <DrawingImage url={cmp.combinedComparisonImageUrl} style={{ width: 520 * zoom, height: 260 * zoom }} />
                </Pressable>
              </ScrollView>
            ) : (
              (cmp.oldRevisionImageUrl || cmp.newRevisionImageUrl) && (
                <View className="flex-row gap-3">
                  {cmp.oldRevisionImageUrl && (
                    <View className="flex-1 bg-slate-50 border border-slate-200 rounded-xl p-2">
                      <Text className="text-[10px] font-bold text-slate-500 mb-1">
                        {cmp.oldRevision}
                      </Text>
                      <DrawingImage url={cmp.oldRevisionImageUrl} style={{ width: '100%', height: 180 }} />
                    </View>
                  )}
                  {cmp.newRevisionImageUrl && (
                    <View className="flex-1 bg-amber-50 border border-amber-300 rounded-xl p-2">
                      <Text className="text-[10px] font-bold text-amber-800 mb-1">
                        {cmp.newRevision} (Highlighted)
                      </Text>
                      <DrawingImage url={cmp.newRevisionImageUrl} style={{ width: '100%', height: 180 }} />
                    </View>
                  )}
                </View>
              )
            )}

            <View className="bg-slate-900 rounded-xl p-3">
              <Text className="text-amber-300 text-[11px] font-bold uppercase tracking-wider">
                Delta Summary
              </Text>
              <Text className="text-white text-sm font-medium mt-0.5">
                {cmp.highlightSummary}
              </Text>
            </View>
          </View>
        ))
      )}
    </View>
  );
}