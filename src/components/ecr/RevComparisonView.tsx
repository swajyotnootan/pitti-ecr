import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Eye,
  GitCompare,
  Layers,
  Lock,
  Plus,
  Ruler,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react-native';
import {
  ControlledDrawing,
  DrawingComparison,
  DrawingHighlightAnnotation,
  HighlightKind,
  HighlightShape,
} from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { DrawingImage } from './DrawingImage';
import { parseDescription, renderSvg } from '@/utils/drawingRules';
import {
  HIGHLIGHT_COLORS,
  computeVisualDiff,
  dataUrlToPngBlob,
  fileToRasterPngDataUrl,
  renderAnnotatedPngDataUrl,
  renderCombinedSheetPngDataUrl,
  renderOverlayDataUrl,
  toRasterPngDataUrl,
} from '@/utils/drawingDiff';

interface RevComparisonViewProps {
  ecrId: number;
  drawingNumber: string;
  partName: string;
  changeDescription?: string;
  drawings?: ControlledDrawing[];
  comparisons: DrawingComparison[];
  readOnly: boolean;
  onRefresh: () => void;
}

type StudioViewMode = 'SIDE_BY_SIDE' | 'OVERLAY' | 'AUTO_DIFF';
type CanvasToolMode = 'CHANGED' | 'ADDED' | 'REMOVED' | 'MEASURE';
type BoxSizePreset = 'COMPACT' | 'MEDIUM' | 'WIDE';

const BOX_SIZE_MAP: Record<BoxSizePreset, { w: number; h: number; label: string }> = {
  COMPACT: { w: 0.11, h: 0.11, label: 'Small' },
  MEDIUM: { w: 0.18, h: 0.15, label: 'Medium' },
  WIDE: { w: 0.28, h: 0.18, label: 'Wide' },
};

function parseAnnotations(raw?: string): DrawingHighlightAnnotation[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function RevComparisonView({
  ecrId,
  drawingNumber,
  partName,
  changeDescription,
  drawings: ecrDrawings = [],
  comparisons,
  readOnly,
  onRefresh,
}: RevComparisonViewProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const isEngineering =
    !!user && ['ENGINEERING', 'ENGINEERING_MGR', 'HOD_QA', 'ADMIN'].includes(user.role);

  const [showStudio, setShowStudio] = useState(comparisons.length === 0 && !readOnly);
  const [editingId, setEditingId] = useState<number | null>(null);

  // Studio form metadata
  const [drgNo, setDrgNo] = useState(drawingNumber);
  const [part, setPart] = useState(partName);
  const [oldRev, setOldRev] = useState('REV-01');
  const [newRev, setNewRev] = useState('REV-02');
  const [highlightSummary, setHighlightSummary] = useState('');
  const [oldCalloutNotes, setOldCalloutNotes] = useState('Existing baseline geometry & dimensions.');
  const [newCalloutNotes, setNewCalloutNotes] = useState('');

  // Studio image data URLs (raster PNG)
  const [oldPngUrl, setOldPngUrl] = useState('');
  const [newPngUrl, setNewPngUrl] = useState('');
  const [overlayUrl, setOverlayUrl] = useState('');
  const [autoDiffUrl, setAutoDiffUrl] = useState('');
  const [diffRatio, setDiffRatio] = useState<number | null>(null);

  // Interactive viewer & annotation state
  const [viewMode, setViewMode] = useState<StudioViewMode>('SIDE_BY_SIDE');
  const [overlayOpacity, setOverlayOpacity] = useState(0.55);
  const [toolMode, setToolMode] = useState<CanvasToolMode>('CHANGED');
  const [shapeMode, setShapeMode] = useState<HighlightShape>('BOX');
  const [boxPreset, setBoxPreset] = useState<BoxSizePreset>('MEDIUM');
  const [pendingOldVal, setPendingOldVal] = useState('');
  const [pendingNewVal, setPendingNewVal] = useState('');
  const [pendingLabel, setPendingLabel] = useState('');
  const [annotations, setAnnotations] = useState<DrawingHighlightAnnotation[]>([]);
  const [canvasLayout, setCanvasLayout] = useState({ width: 640, height: 360 });
  const [studioZoom, setStudioZoom] = useState(1);

  // Click-to-measure state (studio + saved cards)
  const [measurePts, setMeasurePts] = useState<{ x: number; y: number }[]>([]);
  const [cardZoom, setCardZoom] = useState(1);
  const [expandedImg, setExpandedImg] = useState<string | null>(null);

  // Schematic fallback generator
  const [showSchematicFallback, setShowSchematicFallback] = useState(false);
  const [specInput, setSpecInput] = useState(
    changeDescription || 'OD 150 mm, ID 80 mm, Width 35 mm, M8 Hole at 65.10 mm'
  );

  // Vault drawings lookup + async states
  const [vaultDrawings, setVaultDrawings] = useState<ControlledDrawing[]>([]);
  const [busyDiff, setBusyDiff] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validatingId, setValidatingId] = useState<number | null>(null);

  useEffect(() => {
    setDrgNo(drawingNumber);
    setPart(partName);
  }, [drawingNumber, partName]);

  useEffect(() => {
    if (!drawingNumber?.trim()) {
      setVaultDrawings([]);
      return;
    }
    qmsApi
      .listDrawings(drawingNumber.trim())
      .then((list) => setVaultDrawings(list))
      .catch(() => setVaultDrawings([]));
  }, [drawingNumber]);

  const activeVaultDrawing = useMemo(() => {
    return (
      vaultDrawings.find((d) => d.status === 'ACTIVE') ||
      ecrDrawings.find((d) => d.status === 'ACTIVE') ||
      vaultDrawings[0] ||
      null
    );
  }, [vaultDrawings, ecrDrawings]);

  const proposedEcrDrawing = useMemo(() => {
    return (
      ecrDrawings.find((d) => d.status === 'PROPOSED') ||
      ecrDrawings.find((d) => d.id !== activeVaultDrawing?.id) ||
      null
    );
  }, [ecrDrawings, activeVaultDrawing]);

  // Auto-load Vault ACTIVE (old) + ECR PROPOSED (new), or clone existing Old -> New base
  useEffect(() => {
    if (!showStudio || editingId != null) return;
    let cancelled = false;
    (async () => {
      let loadedOld = oldPngUrl;
      if (!loadedOld && activeVaultDrawing) {
        setOldRev(activeVaultDrawing.revisionNo || 'REV-01');
        const raster = await toRasterPngDataUrl(qmsApi.drawingFileUrl(activeVaultDrawing.id)).catch(
          () => ''
        );
        if (!cancelled && raster) {
          loadedOld = raster;
          setOldPngUrl(raster);
        }
      }
      if (!newPngUrl && proposedEcrDrawing) {
        setNewRev(proposedEcrDrawing.revisionNo || 'REV-02');
        const raster = await toRasterPngDataUrl(qmsApi.drawingFileUrl(proposedEcrDrawing.id)).catch(
          () => ''
        );
        if (!cancelled && raster) setNewPngUrl(raster);
      } else if (!newPngUrl && loadedOld && !cancelled) {
        // When no new CAD file exists yet, clone Existing drawing so user can mark new changes directly on it
        setNewPngUrl(loadedOld);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showStudio, editingId, activeVaultDrawing, proposedEcrDrawing]);

  // Recompute overlay preview whenever overlay mode or opacity changes
  useEffect(() => {
    if (viewMode !== 'OVERLAY' || !oldPngUrl || !newPngUrl) return;
    let cancelled = false;
    renderOverlayDataUrl(oldPngUrl, newPngUrl, overlayOpacity)
      .then((url) => {
        if (!cancelled) setOverlayUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [viewMode, overlayOpacity, oldPngUrl, newPngUrl]);

  const pickLocalDrawing = async (target: 'OLD' | 'NEW') => {
    try {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.png,.jpg,.jpeg,.pdf,.svg';
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file) return;
          const raster = await fileToRasterPngDataUrl(file);
          if (!raster) {
            showToast('Could not render selected drawing file', 'error');
            return;
          }
          if (target === 'OLD') {
            setOldPngUrl(raster);
            if (!newPngUrl) setNewPngUrl(raster);
            setAutoDiffUrl('');
          } else {
            setNewPngUrl(raster);
            setAutoDiffUrl('');
          }
          showToast(`${target === 'OLD' ? 'Old' : 'New'} revision diagram loaded`, 'success');
        };
        input.click();
        return;
      }

      const res = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const raster = await toRasterPngDataUrl(asset.uri);
      if (target === 'OLD') setOldPngUrl(raster);
      else setNewPngUrl(raster);
    } catch (e: any) {
      showToast(`Failed to load drawing: ${e?.message || 'Unknown error'}`, 'error');
    }
  };

  const handleLoadVaultToOld = async () => {
    if (!activeVaultDrawing) {
      showToast('No ACTIVE drawing found in Vault for this drawing number', 'info');
      return;
    }
    const raster = await toRasterPngDataUrl(qmsApi.drawingFileUrl(activeVaultDrawing.id));
    setOldRev(activeVaultDrawing.revisionNo || 'REV-01');
    setOldPngUrl(raster);
    if (!newPngUrl) setNewPngUrl(raster);
    setAutoDiffUrl('');
    showToast(`Loaded ${activeVaultDrawing.revisionNo} from Vault`, 'success');
  };

  const handleCloneOldToNew = () => {
    if (!oldPngUrl) {
      showToast('Load an Existing / Old drawing first', 'info');
      return;
    }
    setNewPngUrl(oldPngUrl);
    setAutoDiffUrl('');
    showToast('Existing drawing copied to New Revision — click diagram to add changes & data', 'success');
  };

  const handleApplyIllustrativeSchematic = async () => {
    if (!specInput.trim()) {
      showToast('Enter dimensions or change details first', 'info');
      return;
    }
    try {
      const baselineDims = parseDescription(changeDescription || 'OD 150 mm, ID 80 mm, Width 35 mm');
      const changedDims = parseDescription(specInput).map((f) => ({ ...f, changed: true }));
      const oldSvg = renderSvg(baselineDims);
      const newSvg = renderSvg(changedDims);
      const [oldRaster, newRaster] = await Promise.all([
        toRasterPngDataUrl(oldSvg),
        toRasterPngDataUrl(newSvg),
      ]);
      if (!oldPngUrl) setOldPngUrl(oldRaster);
      setNewPngUrl(newRaster);
      setShowSchematicFallback(false);
      showToast('Illustrative revision diagrams loaded into Comparison Studio', 'success');
    } catch (e: any) {
      showToast(`Could not render schematic: ${e?.message || 'error'}`, 'error');
    }
  };

  const handleRunAutoDiff = async () => {
    if (!oldPngUrl || !newPngUrl) {
      showToast('Load both Old and New revision drawings before running Auto-Diff', 'info');
      return;
    }
    setBusyDiff(true);
    try {
      const result = await computeVisualDiff(oldPngUrl, newPngUrl);
      setAutoDiffUrl(result.diffHeatmapDataUrl);
      setDiffRatio(result.changedRatioPercent);
      const manualExisting = annotations.filter((a) => a.source !== 'AUTO');
      setAnnotations([...manualExisting, ...result.annotations]);
      setViewMode('SIDE_BY_SIDE');
      showToast(
        result.annotations.length > 0
          ? `Detected ${result.annotations.length} changed region(s) (${result.changedRatioPercent}% visual delta). Refine manually below.`
          : 'No visual pixel delta detected — add manual highlights if dimensions changed.',
        result.annotations.length > 0 ? 'success' : 'info'
      );
    } catch (e: any) {
      showToast(`Auto-Diff failed: ${e?.message || 'error'}`, 'error');
    } finally {
      setBusyDiff(false);
    }
  };

  const handleCanvasLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 20 && height > 20) {
      setCanvasLayout({ width, height });
    }
  };

  const handleNewCanvasPress = (e: any) => {
    const lx = e?.nativeEvent?.locationX;
    const ly = e?.nativeEvent?.locationY;
    if (typeof lx !== 'number' || typeof ly !== 'number') return;

    const nx = Math.max(0, Math.min(1, lx / Math.max(1, canvasLayout.width)));
    const ny = Math.max(0, Math.min(1, ly / Math.max(1, canvasLayout.height)));

    if (toolMode === 'MEASURE') {
      setMeasurePts((prev) => (prev.length >= 2 ? [{ x: nx, y: ny }] : [...prev, { x: nx, y: ny }]));
      return;
    }

    const size = BOX_SIZE_MAP[boxPreset];
    const x = Math.max(0, Math.min(1 - size.w, nx - size.w / 2));
    const y = Math.max(0, Math.min(1 - size.h, ny - size.h / 2));
    const newAnn: DrawingHighlightAnnotation = {
      id: `man-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: toolMode as HighlightKind,
      shape: shapeMode,
      x,
      y,
      w: size.w,
      h: size.h,
      label:
        pendingLabel.trim() ||
        (!pendingNewVal.trim() ? HIGHLIGHT_COLORS[toolMode as HighlightKind].label : undefined),
      oldValue: pendingOldVal.trim() || undefined,
      newValue: pendingNewVal.trim() || undefined,
      source: 'MANUAL',
    };
    setAnnotations((prev) => [...prev, newAnn]);
    setPendingLabel('');
    setPendingOldVal('');
    setPendingNewVal('');
  };

  const measuredMm = useMemo(() => {
    if (measurePts.length !== 2) return null;
    const dx = (measurePts[1].x - measurePts[0].x) * 300;
    const dy = (measurePts[1].y - measurePts[0].y) * 180;
    return Math.sqrt(dx * dx + dy * dy).toFixed(1);
  }, [measurePts]);

  const uploadPngAttachment = async (category: string, filename: string, pngDataUrl: string) => {
    const form = new FormData();
    form.append('file', dataUrlToPngBlob(pngDataUrl), filename);
    const att = await qmsApi.uploadAttachment(ecrId, category, form);
    return qmsApi.attachmentDownloadUrl(att.id);
  };

  const handleSaveComparison = async () => {
    if (!drgNo.trim() || !part.trim()) {
      showToast('Drawing Number and Part Name are required', 'error');
      return;
    }
    if (!newPngUrl) {
      showToast('Please load or generate the New Revision drawing first', 'info');
      return;
    }

    const formatAnnText = (a: DrawingHighlightAnnotation, i: number) => {
      const delta =
        a.oldValue && a.newValue
          ? `${a.oldValue} -> ${a.newValue}`
          : a.newValue || a.oldValue || '';
      const info = [a.label, delta].filter(Boolean).join(': ');
      return `#${i + 1} [${a.kind}] ${info}`;
    };

    const summaryText =
      highlightSummary.trim() ||
      (annotations.length > 0
        ? annotations.map(formatAnnText).join('; ')
        : newCalloutNotes.trim() || 'Visual & engineering revision comparison recorded.');

    setSaving(true);
    try {
      const safeOldPng = oldPngUrl || newPngUrl;
      const newAnnotatedPng = await renderAnnotatedPngDataUrl(newPngUrl, annotations);
      const combinedPng = await renderCombinedSheetPngDataUrl({
        oldPngDataUrl: safeOldPng,
        newAnnotatedPngDataUrl: newAnnotatedPng,
        oldRevision: oldRev.trim() || 'REV-01',
        newRevision: newRev.trim() || 'REV-02',
        drawingNumber: drgNo.trim(),
        partName: part.trim(),
        highlightSummary: summaryText,
        annotations,
      });

      const [oldSavedUrl, newSavedUrl, combinedSavedUrl] = await Promise.all([
        uploadPngAttachment(
          'COMPARISON_IMAGE_OLD',
          `ecr-${ecrId}-old-${Date.now()}.png`,
          safeOldPng
        ),
        uploadPngAttachment(
          'COMPARISON_IMAGE_NEW',
          `ecr-${ecrId}-new-highlighted-${Date.now()}.png`,
          newAnnotatedPng
        ),
        combinedPng
          ? uploadPngAttachment(
              'COMPARISON_IMAGE_COMBINED',
              `ecr-${ecrId}-combined-${Date.now()}.png`,
              combinedPng
            )
          : Promise.resolve(undefined),
      ]);

      const payload = {
        drawingNumber: drgNo.trim(),
        partName: part.trim(),
        oldRevision: oldRev.trim() || 'REV-01',
        newRevision: newRev.trim() || 'REV-02',
        highlightSummary: summaryText,
        oldCalloutNotes: oldCalloutNotes.trim() || undefined,
        newCalloutNotes:
          newCalloutNotes.trim() ||
          annotations.map((a, i) => `#${i + 1} (${a.kind}): ${a.label || '-'}`).join(' | '),
        oldRevisionImageUrl: oldSavedUrl,
        newRevisionImageUrl: newSavedUrl,
        combinedComparisonImageUrl: combinedSavedUrl,
        annotationsJson: JSON.stringify(annotations),
      };

      if (editingId != null) {
        await qmsApi.updateComparison(ecrId, editingId, payload);
        showToast('Comparison updated and synced to Official PDF Page 4', 'success');
      } else {
        await qmsApi.saveComparison(ecrId, payload);
        showToast('Highlighted comparison saved & synced to Official PDF Page 4', 'success');
      }

      setShowStudio(false);
      setEditingId(null);
      onRefresh();
    } catch (e: any) {
      showToast(`Failed to save comparison: ${e?.message || 'Error'}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEditComparison = async (c: DrawingComparison) => {
    setEditingId(c.id);
    setDrgNo(c.drawingNumber);
    setPart(c.partName);
    setOldRev(c.oldRevision);
    setNewRev(c.newRevision);
    setHighlightSummary(c.highlightSummary || '');
    setOldCalloutNotes(c.oldCalloutNotes || '');
    setNewCalloutNotes(c.newCalloutNotes || '');
    setAnnotations(parseAnnotations(c.annotationsJson));
    setAutoDiffUrl('');
    setShowStudio(true);

    try {
      const [oldR, newR] = await Promise.all([
        c.oldRevisionImageUrl ? toRasterPngDataUrl(c.oldRevisionImageUrl) : Promise.resolve(''),
        c.newRevisionImageUrl ? toRasterPngDataUrl(c.newRevisionImageUrl) : Promise.resolve(''),
      ]);
      if (oldR) setOldPngUrl(oldR);
      if (newR) setNewPngUrl(newR);
    } catch {
      // ignore fallback errors
    }
  };

  const handleValidateComparison = async (c: DrawingComparison) => {
    setValidatingId(c.id);
    try {
      await qmsApi.validateComparison(ecrId, c.id, {
        highlightSummary: c.highlightSummary,
        newCalloutNotes: c.newCalloutNotes,
      });
      showToast('Drawing comparison validated & locked by Engineering', 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e?.message || 'Failed to validate comparison', 'error');
    } finally {
      setValidatingId(null);
    }
  };

  return (
    <View className="gap-4">
      {/* Header Card */}
      <View className="p-5 bg-white border shadow-sm rounded-2xl border-slate-200">
        <View className="flex-row flex-wrap items-center justify-between gap-3">
          <View className="flex-1 min-w-[240px]">
            <View className="flex-row items-center gap-2">
              <GitCompare size={18} color="#2563EB" />
              <Text className="text-base font-extrabold text-slate-900">
                Hybrid Drawing Revision Comparison Studio
              </Text>
            </View>
            <Text className="mt-0.5 text-xs text-slate-500">
              Compare Old vs New revision on one unified canvas (Side-by-Side, Overlay, Auto-Diff +
              Red/Green/Orange highlights). Synced directly to Page 4 of the Official ECR PDF.
            </Text>
          </View>

          {!readOnly && (
            <Pressable
              onPress={() => {
                setEditingId(null);
                setShowStudio((v) => !v);
              }}
              className="flex-row items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900"
            >
              {showStudio ? (
                <ChevronUp size={14} color="#FFFFFF" />
              ) : (
                <Plus size={14} color="#FFFFFF" />
              )}
              <Text className="text-xs font-bold text-white">
                {showStudio ? 'Hide Comparison Studio' : 'Open Comparison Studio'}
              </Text>
            </Pressable>
          )}
        </View>

        {/* Legend Pill Bar */}
        <View className="flex-row flex-wrap items-center gap-3 pt-3 mt-3 border-t border-slate-100">
          <Text className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Highlight Key:
          </Text>
          {(['CHANGED', 'ADDED', 'REMOVED'] as HighlightKind[]).map((k) => (
            <View
              key={k}
              className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200"
            >
              <View
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 9,
                  backgroundColor: HIGHLIGHT_COLORS[k].stroke,
                }}
              />
              <Text className="text-[11px] font-semibold text-slate-700">
                {HIGHLIGHT_COLORS[k].label}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* UNIFIED COMPARISON STUDIO */}
      {showStudio && !readOnly && (
        <View className="gap-4 p-5 bg-white border border-blue-200 shadow-sm rounded-2xl">
          {/* Metadata Row */}
          <View className="flex-row flex-wrap gap-3">
            <View className="flex-1 min-w-[160px]">
              <Text className="mb-1 text-[11px] font-bold text-slate-600">Drawing Number</Text>
              <TextInput
                value={drgNo}
                onChangeText={setDrgNo}
                placeholder="e.g. 3337028"
                className="px-3 py-2 text-xs text-slate-900 bg-slate-50 border rounded-lg border-slate-300"
              />
            </View>
            <View className="flex-1 min-w-[180px]">
              <Text className="mb-1 text-[11px] font-bold text-slate-600">Part Name</Text>
              <TextInput
                value={part}
                onChangeText={setPart}
                placeholder="Part description"
                className="px-3 py-2 text-xs text-slate-900 bg-slate-50 border rounded-lg border-slate-300"
              />
            </View>
            <View className="w-32">
              <Text className="mb-1 text-[11px] font-bold text-slate-600">Old Revision</Text>
              <TextInput
                value={oldRev}
                onChangeText={setOldRev}
                placeholder="REV-03"
                className="px-3 py-2 text-xs font-bold text-slate-900 bg-slate-50 border rounded-lg border-slate-300"
              />
            </View>
            <View className="w-32">
              <Text className="mb-1 text-[11px] font-bold text-slate-600">New Revision</Text>
              <TextInput
                value={newRev}
                onChangeText={setNewRev}
                placeholder="REV-05"
                className="px-3 py-2 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-300 rounded-lg"
              />
            </View>
          </View>

          {/* Source Upload / Load Strip */}
          <View className="flex-row flex-wrap items-center justify-between gap-2 p-3 border rounded-xl bg-slate-50 border-slate-200">
            <View className="flex-row flex-wrap items-center gap-2">
              <Pressable
                onPress={() => pickLocalDrawing('OLD')}
                className="flex-row items-center gap-1.5 px-3 py-2 bg-white border rounded-lg border-slate-300"
              >
                <Upload size={13} color="#0F172A" />
                <Text className="text-xs font-bold text-slate-800">
                  {oldPngUrl ? 'Replace Old Drawing' : 'Upload Old Drawing'}
                </Text>
              </Pressable>
              {activeVaultDrawing && (
                <Pressable
                  onPress={handleLoadVaultToOld}
                  className="flex-row items-center gap-1.5 px-3 py-2 bg-white border border-blue-300 rounded-lg"
                >
                  <Layers size={13} color="#2563EB" />
                  <Text className="text-xs font-bold text-blue-700">
                    Load Vault ({activeVaultDrawing.revisionNo})
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => pickLocalDrawing('NEW')}
                className="flex-row items-center gap-1.5 px-3 py-2 bg-blue-600 rounded-lg"
              >
                <Upload size={13} color="#FFFFFF" />
                <Text className="text-xs font-bold text-white">
                  {newPngUrl ? 'Upload Different New Drawing' : 'Upload New Drawing'}
                </Text>
              </Pressable>
              {!!oldPngUrl && (
                <Pressable
                  onPress={handleCloneOldToNew}
                  className="flex-row items-center gap-1.5 px-3 py-2 bg-emerald-50 border border-emerald-300 rounded-lg"
                >
                  <GitCompare size={13} color="#059669" />
                  <Text className="text-xs font-bold text-emerald-700">
                    Use Existing Drawing as New Rev Base
                  </Text>
                </Pressable>
              )}
            </View>

            <View className="flex-row flex-wrap items-center gap-2">
              <Pressable
                onPress={handleRunAutoDiff}
                disabled={busyDiff}
                className="flex-row items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600"
              >
                {busyDiff ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Sparkles size={13} color="#FFFFFF" />
                )}
                <Text className="text-xs font-bold text-white">
                  {busyDiff ? 'Comparing...' : 'Auto-Detect Diff'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setShowSchematicFallback((v) => !v)}
                className="flex-row items-center gap-1 px-2.5 py-2 bg-white border rounded-lg border-slate-300"
              >
                <Text className="text-[11px] font-semibold text-slate-600">
                  Illustrative Schematic
                </Text>
                {showSchematicFallback ? (
                  <ChevronUp size={12} color="#64748B" />
                ) : (
                  <ChevronDown size={12} color="#64748B" />
                )}
              </Pressable>
            </View>
          </View>

          {showSchematicFallback && (
            <View className="gap-2 p-3 border border-indigo-200 rounded-xl bg-indigo-50/50">
              <Text className="text-xs font-bold text-indigo-900">
                No CAD/PDF Drawing Ready? Generate Illustrative Revision Diagram into Studio
              </Text>
              <TextInput
                value={specInput}
                onChangeText={setSpecInput}
                placeholder="e.g. OD 150 mm, ID 80 mm, M8 Hole at 65.10 mm"
                className="px-3 py-2 text-xs text-slate-900 bg-white border border-indigo-200 rounded-lg"
              />
              <Pressable
                onPress={handleApplyIllustrativeSchematic}
                className="self-start px-3.5 py-2 bg-indigo-600 rounded-lg"
              >
                <Text className="text-xs font-bold text-white">
                  Render Old + Highlighted New into Studio
                </Text>
              </Pressable>
            </View>
          )}

          {/* Mode Tabs + Annotation Toolbar */}
          <View className="gap-2.5 p-3 border rounded-xl bg-slate-900 border-slate-800">
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              {/* View Modes */}
              <View className="flex-row items-center gap-1.5">
                {(
                  [
                    { id: 'SIDE_BY_SIDE', label: 'Side-by-Side' },
                    { id: 'OVERLAY', label: 'Overlay (Old + New)' },
                    { id: 'AUTO_DIFF', label: 'Auto-Diff Heatmap' },
                  ] as const
                ).map((m) => (
                  <Pressable
                    key={m.id}
                    onPress={() => setViewMode(m.id)}
                    className={`px-3 py-1.5 rounded-lg ${
                      viewMode === m.id ? 'bg-blue-600' : 'bg-slate-800'
                    }`}
                  >
                    <Text className="text-xs font-bold text-white">{m.label}</Text>
                  </Pressable>
                ))}
              </View>

              {/* Zoom & Undo */}
              <View className="flex-row items-center gap-1.5">
                <Pressable
                  onPress={() => setStudioZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                  className="p-1.5 rounded-lg bg-slate-800"
                >
                  <ZoomOut size={14} color="#E2E8F0" />
                </Pressable>
                <Text className="text-xs font-bold text-slate-200 px-1">{studioZoom}x</Text>
                <Pressable
                  onPress={() => setStudioZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
                  className="p-1.5 rounded-lg bg-slate-800"
                >
                  <ZoomIn size={14} color="#E2E8F0" />
                </Pressable>
                <Pressable
                  onPress={() => setAnnotations((prev) => prev.slice(0, -1))}
                  disabled={annotations.length === 0}
                  className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800"
                >
                  <Undo2 size={13} color="#E2E8F0" />
                  <Text className="text-[11px] font-bold text-slate-200">Undo</Text>
                </Pressable>
                <Pressable
                  onPress={() => setAnnotations([])}
                  disabled={annotations.length === 0}
                  className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-900/70"
                >
                  <Trash2 size={13} color="#FCA5A5" />
                  <Text className="text-[11px] font-bold text-rose-200">Clear</Text>
                </Pressable>
              </View>
            </View>

            {/* Overlay Opacity Control */}
            {viewMode === 'OVERLAY' && (
              <View className="flex-row flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
                <Text className="text-[11px] font-semibold text-slate-300">
                  New Revision Overlay Opacity: {Math.round(overlayOpacity * 100)}%
                </Text>
                {[0.25, 0.45, 0.65, 0.85].map((op) => (
                  <Pressable
                    key={op}
                    onPress={() => setOverlayOpacity(op)}
                    className={`px-2.5 py-1 rounded ${
                      Math.abs(overlayOpacity - op) < 0.05 ? 'bg-blue-500' : 'bg-slate-800'
                    }`}
                  >
                    <Text className="text-[11px] font-bold text-white">
                      {Math.round(op * 100)}%
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}

            {/* Highlight Brush & Callout Label Bar */}
            <View className="flex-row flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
              {(['CHANGED', 'ADDED', 'REMOVED'] as HighlightKind[]).map((kind) => {
                const active = toolMode === kind;
                return (
                  <Pressable
                    key={kind}
                    onPress={() => setToolMode(kind)}
                    style={{
                      backgroundColor: active ? HIGHLIGHT_COLORS[kind].badge : '#1E293B',
                      borderColor: HIGHLIGHT_COLORS[kind].stroke,
                      borderWidth: 1,
                    }}
                    className="px-2.5 py-1.5 rounded-lg"
                  >
                    <Text className="text-[11px] font-bold text-white">
                      + {HIGHLIGHT_COLORS[kind].label}
                    </Text>
                  </Pressable>
                );
              })}

              <Pressable
                onPress={() => {
                  setToolMode('MEASURE');
                  setMeasurePts([]);
                }}
                className={`flex-row items-center gap-1 px-2.5 py-1.5 rounded-lg border ${
                  toolMode === 'MEASURE'
                    ? 'bg-cyan-600 border-cyan-400'
                    : 'bg-slate-800 border-slate-700'
                }`}
              >
                <Ruler size={12} color="#FFFFFF" />
                <Text className="text-[11px] font-bold text-white">
                  {measuredMm ? `Measured: ${measuredMm} mm` : 'Measure (2 clicks)'}
                </Text>
              </Pressable>

              {/* Shape + Size */}
              {toolMode !== 'MEASURE' && (
                <View className="flex-row flex-wrap items-center gap-1.5 ml-1">
                  {(
                    [
                      { id: 'BOX', label: 'Box' },
                      { id: 'CIRCLE', label: 'Circle / Hole' },
                      { id: 'TEXT', label: 'Data Tag' },
                    ] as const
                  ).map((sh) => (
                    <Pressable
                      key={sh.id}
                      onPress={() => setShapeMode(sh.id)}
                      className={`px-2 py-1 rounded ${
                        shapeMode === sh.id ? 'bg-blue-500' : 'bg-slate-800'
                      }`}
                    >
                      <Text className="text-[10px] font-bold text-white">{sh.label}</Text>
                    </Pressable>
                  ))}

                  {(['COMPACT', 'MEDIUM', 'WIDE'] as BoxSizePreset[]).map((sz) => (
                    <Pressable
                      key={sz}
                      onPress={() => setBoxPreset(sz)}
                      className={`px-2 py-1 rounded ${
                        boxPreset === sz ? 'bg-slate-600' : 'bg-slate-800'
                      }`}
                    >
                      <Text className="text-[10px] font-bold text-slate-200">
                        {BOX_SIZE_MAP[sz].label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}

              {/* Direct Data Inputs placed onto the New Diagram */}
              <View className="flex-row flex-wrap items-center gap-2 w-full pt-1">
                <TextInput
                  value={pendingLabel}
                  onChangeText={setPendingLabel}
                  placeholder="Feature / Dimension (e.g. M8 Hole)"
                  placeholderTextColor="#94A3B8"
                  className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs text-white bg-slate-800 border border-slate-700 rounded-lg"
                />
                <TextInput
                  value={pendingOldVal}
                  onChangeText={setPendingOldVal}
                  placeholder="Old Value (opt, e.g. 62.0mm)"
                  placeholderTextColor="#94A3B8"
                  className="w-40 px-2.5 py-1.5 text-xs text-white bg-slate-800 border border-slate-700 rounded-lg"
                />
                <TextInput
                  value={pendingNewVal}
                  onChangeText={setPendingNewVal}
                  placeholder="New Data (e.g. 65.10mm)"
                  placeholderTextColor="#94A3B8"
                  className="w-44 px-2.5 py-1.5 text-xs font-bold text-emerald-300 bg-slate-800 border border-emerald-700 rounded-lg"
                />
                <Text className="text-[11px] font-semibold text-amber-300">
                  → Click anywhere on the New Revision diagram below to stamp it
                </Text>
              </View>
            </View>
          </View>

          {/* Interactive Comparison Canvas */}
          <ScrollView horizontal showsHorizontalScrollIndicator>
            <View
              style={{ minWidth: 680 * studioZoom }}
              className="flex-row flex-wrap gap-3"
            >
              {viewMode === 'SIDE_BY_SIDE' && (
                <>
                  {/* OLD REVISION PANEL */}
                  <View className="flex-1 min-w-[320px] p-2.5 bg-slate-50 border border-slate-300 rounded-xl">
                    <Text className="mb-1.5 text-xs font-extrabold text-slate-700">
                      OLD REVISION — {oldRev}
                    </Text>
                    <View
                      style={{ height: 340 * studioZoom }}
                      className="items-center justify-center bg-white border border-slate-200 rounded-lg overflow-hidden"
                    >
                      {oldPngUrl ? (
                        <Image
                          source={{ uri: oldPngUrl }}
                          style={{ width: '100%', height: '100%' }}
                          resizeMode="contain"
                        />
                      ) : (
                        <Text className="text-xs text-slate-400">
                          Upload Old drawing or Load from Vault
                        </Text>
                      )}
                    </View>
                  </View>

                  {/* NEW REVISION INTERACTIVE HIGHLIGHT PANEL */}
                  <View className="flex-1 min-w-[320px] p-2.5 bg-amber-50/40 border border-amber-300 rounded-xl">
                    <Text className="mb-1.5 text-xs font-extrabold text-amber-800">
                      NEW REVISION — {newRev} (Click diagram to add {toolMode} mark)
                    </Text>
                    <Pressable
                      onLayout={handleCanvasLayout}
                      onPress={handleNewCanvasPress}
                      style={{ height: 340 * studioZoom, position: 'relative' }}
                      className="items-center justify-center bg-white border border-amber-200 rounded-lg overflow-hidden"
                    >
                      {newPngUrl ? (
                        <Image
                          source={{ uri: newPngUrl }}
                          style={{ width: '100%', height: '100%' }}
                          resizeMode="contain"
                        />
                      ) : (
                        <Text className="text-xs text-slate-400">
                          Upload New drawing or generate illustrative schematic
                        </Text>
                      )}

                      {/* Live Annotation Boxes / Circles / Data Tags */}
                      {annotations.map((ann, idx) => {
                        const c = HIGHLIGHT_COLORS[ann.kind] || HIGHLIGHT_COLORS.CHANGED;
                        const shape = ann.shape || 'BOX';
                        const delta =
                          ann.oldValue && ann.newValue
                            ? `${ann.oldValue} → ${ann.newValue}`
                            : ann.newValue || ann.oldValue || '';
                        const tagText = [ann.label, delta].filter(Boolean).join(': ') || ann.kind;

                        if (shape === 'TEXT') {
                          return (
                            <View
                              key={ann.id}
                              pointerEvents="none"
                              style={{
                                position: 'absolute',
                                left: `${ann.x * 100}%`,
                                top: `${ann.y * 100}%`,
                                backgroundColor: '#FFFFFF',
                                borderWidth: 2,
                                borderColor: c.stroke,
                                paddingHorizontal: 7,
                                paddingVertical: 3,
                                borderRadius: 6,
                              }}
                            >
                              <Text style={{ color: c.badge }} className="text-[10px] font-extrabold">
                                #{idx + 1} {tagText}
                              </Text>
                            </View>
                          );
                        }

                        return (
                          <View
                            key={ann.id}
                            pointerEvents="none"
                            style={{
                              position: 'absolute',
                              left: `${ann.x * 100}%`,
                              top: `${ann.y * 100}%`,
                              width: `${ann.w * 100}%`,
                              height: `${ann.h * 100}%`,
                              borderWidth: 2,
                              borderColor: c.stroke,
                              backgroundColor: c.fill,
                              borderRadius: shape === 'CIRCLE' ? 999 : 4,
                            }}
                          >
                            <View
                              style={{
                                position: 'absolute',
                                top: -17,
                                left: 0,
                                backgroundColor: c.badge,
                                paddingHorizontal: 5,
                                paddingVertical: 1,
                                borderRadius: 4,
                              }}
                            >
                              <Text className="text-[9px] font-bold text-white" numberOfLines={1}>
                                #{idx + 1} {tagText}
                              </Text>
                            </View>
                          </View>
                        );
                      })}

                      {/* Measure points */}
                      {measurePts.map((pt, i) => (
                        <View
                          key={i}
                          pointerEvents="none"
                          style={{
                            position: 'absolute',
                            left: `${pt.x * 100}%`,
                            top: `${pt.y * 100}%`,
                            width: 10,
                            height: 10,
                            marginLeft: -5,
                            marginTop: -5,
                            borderRadius: 5,
                            backgroundColor: '#06B6D4',
                            borderWidth: 2,
                            borderColor: '#FFFFFF',
                          }}
                        />
                      ))}
                    </Pressable>
                  </View>
                </>
              )}

              {viewMode === 'OVERLAY' && (
                <View className="flex-1 min-w-[640px] p-2.5 bg-slate-50 border border-blue-300 rounded-xl">
                  <Text className="mb-1.5 text-xs font-extrabold text-blue-800">
                    SUPERIMPOSED OVERLAY — {oldRev} + {newRev}
                  </Text>
                  <View
                    style={{ height: 380 * studioZoom }}
                    className="items-center justify-center bg-white border border-slate-200 rounded-lg overflow-hidden"
                  >
                    {overlayUrl ? (
                      <Image
                        source={{ uri: overlayUrl }}
                        style={{ width: '100%', height: '100%' }}
                        resizeMode="contain"
                      />
                    ) : (
                      <Text className="text-xs text-slate-400">
                        Load both Old and New drawings to view overlay
                      </Text>
                    )}
                  </View>
                </View>
              )}

              {viewMode === 'AUTO_DIFF' && (
                <View className="flex-1 min-w-[640px] p-2.5 bg-slate-50 border border-rose-300 rounded-xl">
                  <Text className="mb-1.5 text-xs font-extrabold text-rose-800">
                    AUTO-DIFF VISUAL DIFFERENCE MAP
                    {diffRatio != null ? ` (${diffRatio}% pixel delta)` : ''}
                  </Text>
                  <View
                    style={{ height: 380 * studioZoom }}
                    className="items-center justify-center bg-white border border-slate-200 rounded-lg overflow-hidden"
                  >
                    {autoDiffUrl ? (
                      <Image
                        source={{ uri: autoDiffUrl }}
                        style={{ width: '100%', height: '100%' }}
                        resizeMode="contain"
                      />
                    ) : (
                      <Text className="text-xs text-slate-400">
                        Click "Auto-Detect Diff" above to align drawings and compute differences
                      </Text>
                    )}
                  </View>
                </View>
              )}
            </View>
          </ScrollView>

          {/* Editable Annotation List */}
          {annotations.length > 0 && (
            <View className="gap-2 p-3 border rounded-xl bg-slate-50 border-slate-200">
              <Text className="text-xs font-bold text-slate-700">
                Marked Engineering Highlights ({annotations.length})
              </Text>
              {annotations.map((ann, idx) => (
                <View
                  key={ann.id}
                  className="flex-row items-center gap-2 px-2.5 py-1.5 bg-white border rounded-lg border-slate-200"
                >
                  <View
                    style={{
                      backgroundColor: HIGHLIGHT_COLORS[ann.kind].badge,
                      paddingHorizontal: 6,
                      paddingVertical: 2,
                      borderRadius: 4,
                    }}
                  >
                    <Text className="text-[10px] font-bold text-white">
                      #{idx + 1} {ann.kind}
                    </Text>
                  </View>
                  <TextInput
                    value={ann.label || ''}
                    onChangeText={(txt) =>
                      setAnnotations((prev) =>
                        prev.map((p) => (p.id === ann.id ? { ...p, label: txt } : p))
                      )
                    }
                    placeholder="Feature / dimension..."
                    className="flex-1 min-w-[140px] px-2 py-1 text-xs text-slate-900 bg-slate-50 border rounded border-slate-200"
                  />
                  <TextInput
                    value={ann.oldValue || ''}
                    onChangeText={(txt) =>
                      setAnnotations((prev) =>
                        prev.map((p) => (p.id === ann.id ? { ...p, oldValue: txt } : p))
                      )
                    }
                    placeholder="Old value"
                    className="w-28 px-2 py-1 text-xs text-slate-700 bg-slate-50 border rounded border-slate-200"
                  />
                  <TextInput
                    value={ann.newValue || ''}
                    onChangeText={(txt) =>
                      setAnnotations((prev) =>
                        prev.map((p) => (p.id === ann.id ? { ...p, newValue: txt } : p))
                      )
                    }
                    placeholder="New value"
                    className="w-28 px-2 py-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded"
                  />
                  <Pressable
                    onPress={() =>
                      setAnnotations((prev) => prev.filter((p) => p.id !== ann.id))
                    }
                    className="p-1"
                  >
                    <Trash2 size={14} color="#DC2626" />
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          {/* Notes & Change Summary + Save */}
          <View className="gap-2.5">
            <View className="flex-row flex-wrap gap-3">
              <View className="flex-1 min-w-[220px]">
                <Text className="mb-1 text-[11px] font-bold text-slate-600">
                  Old Revision Notes
                </Text>
                <TextInput
                  value={oldCalloutNotes}
                  onChangeText={setOldCalloutNotes}
                  placeholder="Baseline notes..."
                  className="px-3 py-2 text-xs text-slate-900 bg-slate-50 border rounded-lg border-slate-300"
                />
              </View>
              <View className="flex-1 min-w-[220px]">
                <Text className="mb-1 text-[11px] font-bold text-slate-600">
                  New Revision Callout Notes
                </Text>
                <TextInput
                  value={newCalloutNotes}
                  onChangeText={setNewCalloutNotes}
                  placeholder="Highlight notes (auto-populated if left blank)..."
                  className="px-3 py-2 text-xs text-slate-900 bg-slate-50 border rounded-lg border-slate-300"
                />
              </View>
            </View>

            <View>
              <Text className="mb-1 text-[11px] font-bold text-slate-600">
                Change Summary (Printed at bottom of Official PDF Page 4)
              </Text>
              <TextInput
                value={highlightSummary}
                onChangeText={setHighlightSummary}
                placeholder="e.g. M8 Hole dimension 65.10 mm added vertical position & chamfer updated"
                multiline
                className="px-3 py-2 text-xs text-slate-900 bg-slate-50 border rounded-lg border-slate-300 min-h-[54px]"
              />
            </View>

            <View className="flex-row items-center justify-end gap-2 pt-1">
              <Pressable
                onPress={() => {
                  setShowStudio(false);
                  setEditingId(null);
                }}
                className="px-4 py-2.5 bg-slate-200 rounded-xl"
              >
                <Text className="text-xs font-bold text-slate-700">Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveComparison}
                disabled={saving}
                className="flex-row items-center gap-1.5 px-5 py-2.5 bg-blue-600 rounded-xl"
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Save size={14} color="#FFFFFF" />
                )}
                <Text className="text-xs font-bold text-white">
                  {saving
                    ? 'Rendering & Syncing to PDF...'
                    : editingId != null
                    ? 'Update Highlighted Comparison'
                    : 'Save Highlighted Comparison (Sync Page 4 PDF)'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {/* SAVED COMPARISONS LIST (SYNCED WITH OFFICIAL PDF PAGE 4) */}
      {comparisons.length === 0 ? (
        <View className="p-6 items-center bg-white border border-dashed rounded-2xl border-slate-300">
          <Text className="text-xs font-semibold text-slate-500">
            No highlighted drawing comparison saved yet. Use the Comparison Studio above to compare
            Old vs New drawings and sync them to Official PDF Page 4.
          </Text>
        </View>
      ) : (
        comparisons.map((c) => {
          const isValidated = c.validationStatus === 'ENGINEERING_VALIDATED';
          const canEditCard = !readOnly && (!isValidated || isEngineering);
          return (
            <View
              key={c.id}
              className="gap-3 p-5 bg-white border shadow-sm rounded-2xl border-slate-200"
            >
              {/* Card Header */}
              <View className="flex-row flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <View>
                  <Text className="text-sm font-extrabold text-slate-900">
                    {c.drawingNumber} — {c.partName}
                  </Text>
                  <Text className="text-[11px] text-slate-500 mt-0.5">
                    {c.oldRevision} → {c.newRevision} • Prepared by {c.createdBy}
                  </Text>
                </View>

                <View className="flex-row flex-wrap items-center gap-2">
                  {isValidated ? (
                    <View className="flex-row items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200">
                      <Lock size={12} color="#059669" />
                      <Text className="text-[11px] font-bold text-emerald-700">
                        Engineering Validated{c.validatedBy ? ` (${c.validatedBy})` : ''}
                      </Text>
                    </View>
                  ) : (
                    <View className="flex-row items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200">
                      <ShieldCheck size={12} color="#D97706" />
                      <Text className="text-[11px] font-bold text-amber-700">
                        Pending Engineering Validation
                      </Text>
                    </View>
                  )}

                  {canEditCard && (
                    <Pressable
                      onPress={() => handleEditComparison(c)}
                      className="flex-row items-center gap-1 px-2.5 py-1.5 bg-slate-100 border border-slate-300 rounded-lg"
                    >
                      <Edit3 size={12} color="#0F172A" />
                      <Text className="text-[11px] font-bold text-slate-800">
                        Edit Highlights
                      </Text>
                    </Pressable>
                  )}

                  {!readOnly && !isValidated && isEngineering && (
                    <Pressable
                      onPress={() => handleValidateComparison(c)}
                      disabled={validatingId === c.id}
                      className="flex-row items-center gap-1 px-3 py-1.5 bg-emerald-600 rounded-lg"
                    >
                      <CheckCircle2 size={12} color="#FFFFFF" />
                      <Text className="text-[11px] font-bold text-white">
                        {validatingId === c.id ? 'Validating...' : 'Validate & Lock'}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>

              {/* Zoom Toolbar for Saved Images */}
              <View className="flex-row items-center justify-end gap-1.5">
                <Pressable
                  onPress={() => setCardZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                  className="p-1.5 rounded-lg bg-slate-100 border border-slate-200"
                >
                  <ZoomOut size={13} color="#334155" />
                </Pressable>
                <Text className="text-[11px] font-bold text-slate-600 px-1">{cardZoom}x</Text>
                <Pressable
                  onPress={() => setCardZoom((z) => Math.min(2.5, Number((z + 0.5).toFixed(1))))}
                  className="p-1.5 rounded-lg bg-slate-100 border border-slate-200"
                >
                  <ZoomIn size={13} color="#334155" />
                </Pressable>
              </View>

              {/* Side-by-Side Saved Snapshots */}
              <ScrollView horizontal showsHorizontalScrollIndicator>
                <View
                  style={{ minWidth: 640 * cardZoom }}
                  className="flex-row flex-wrap gap-3"
                >
                  <View className="flex-1 min-w-[280px] p-3 border rounded-xl bg-slate-50 border-slate-200">
                    <Text className="mb-1.5 text-xs font-extrabold text-slate-700">
                      OLD REVISION — {c.oldRevision}
                    </Text>
                    {c.oldRevisionImageUrl ? (
                      <Pressable onPress={() => setExpandedImg(c.oldRevisionImageUrl || null)}>
                        <DrawingImage
                          url={c.oldRevisionImageUrl}
                          style={{ width: '100%', height: 220 * cardZoom }}
                        />
                      </Pressable>
                    ) : null}
                    <Text className="mt-2 text-xs text-slate-600">
                      {c.oldCalloutNotes || 'Baseline drawing state'}
                    </Text>
                  </View>

                  <View className="flex-1 min-w-[280px] p-3 border rounded-xl bg-amber-50/50 border-amber-200">
                    <Text className="mb-1.5 text-xs font-extrabold text-amber-800">
                      NEW REVISION (HIGHLIGHTED) — {c.newRevision}
                    </Text>
                    {c.newRevisionImageUrl ? (
                      <Pressable onPress={() => setExpandedImg(c.newRevisionImageUrl || null)}>
                        <DrawingImage
                          url={c.newRevisionImageUrl}
                          style={{ width: '100%', height: 220 * cardZoom }}
                        />
                      </Pressable>
                    ) : null}
                    <Text className="mt-2 text-xs font-semibold text-slate-900">
                      {c.newCalloutNotes || c.highlightSummary}
                    </Text>
                  </View>
                </View>
              </ScrollView>

              {c.combinedComparisonImageUrl ? (
                <View className="p-2.5 bg-white border border-slate-200 rounded-xl">
                  <View className="flex-row items-center justify-between mb-1">
                    <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Combined PDF Comparison Sheet
                    </Text>
                    <Pressable
                      onPress={() => setExpandedImg(c.combinedComparisonImageUrl || null)}
                      className="flex-row items-center gap-1"
                    >
                      <Eye size={12} color="#2563EB" />
                      <Text className="text-[11px] font-bold text-blue-600">Full View</Text>
                    </Pressable>
                  </View>
                  <DrawingImage
                    url={c.combinedComparisonImageUrl}
                    style={{ width: '100%', height: 210 }}
                  />
                </View>
              ) : null}

              <View className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                <Text className="text-xs font-semibold text-slate-800">
                  Change Summary: <Text className="font-normal">{c.highlightSummary}</Text>
                </Text>
              </View>
            </View>
          );
        })
      )}

      {/* Fullscreen Image Lightbox Modal */}
      <Modal
        visible={!!expandedImg}
        transparent
        animationType="fade"
        onRequestClose={() => setExpandedImg(null)}
      >
        <View className="flex-1 bg-black/80 items-center justify-center p-4">
          <View className="w-full max-w-5xl bg-white rounded-2xl p-4 gap-3">
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-bold text-slate-900">Drawing Comparison Preview</Text>
              <Pressable
                onPress={() => setExpandedImg(null)}
                className="px-3 py-1.5 bg-slate-900 rounded-lg"
              >
                <Text className="text-xs font-bold text-white">Close</Text>
              </Pressable>
            </View>
            {expandedImg && <DrawingImage url={expandedImg} style={{ width: '100%', height: 520 }} />}
          </View>
        </View>
      </Modal>
    </View>
  );
}
