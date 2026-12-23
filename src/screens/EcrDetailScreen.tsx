import React, { useEffect, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileDown,
  FileUp,
  Lock,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react-native';
import {
  ChecklistCustomCatalog,
  EcrApproval,
  EcrDetailBundle,
  EcrStatus,
  UserRole,
} from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { SLOT_ROLE_MAP, useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { WorkflowStepper } from '@/components/ecr/WorkflowStepper';
import { WorkflowDiagram } from '@/components/ecr/WorkflowDiagram';
import { ChecklistAccordion } from '@/components/ecr/ChecklistAccordion';
import { DigitalSignModal } from '@/components/ecr/DigitalSignModal';
import { RevComparisonView } from '@/components/ecr/RevComparisonView';
import { DrawingPanel } from '@/components/ecr/DrawingPanel';
import { generateEcrPdf } from '@/utils/ecrPdfGenerator';
import { getStoredToken } from '@/services/apiClient';
import { STAGE_WHO_DOES_WHAT, TRANSITION_PERMISSIONS } from '@/constants/ecrWorkflow';

type DetailTab = 'overview' | 'workflow' | 'checklist' | 'approvals' | 'training' | 'docs';

const DISPOSITIONS = ['QUARANTINED', 'USE_AS_IS', 'REWORK', 'SCRAP', 'OTHER', 'NA'] as const;



export function EcrDetailScreen({
  ecrId,
  onBack,
}: {
  ecrId: number;
  onBack: () => void;
}) {
  const {
    canCloseEcr,
    canInitiateEcr,
    canRejectEcr,
    canSignSlot,
    canViewObsolete,
    user,
  } = useAuth();
  const { showToast } = useToast();
  const [bundle, setBundle] = useState<EcrDetailBundle | null>(null);
  const [customOptions, setCustomOptions] = useState<ChecklistCustomCatalog[]>([]);
  const [tab, setTab] = useState<DetailTab>('overview');
  const [loading, setLoading] = useState(false);

  const [feasibilityComments, setFeasibilityComments] = useState('');
  const [engAlertGen, setEngAlertGen] = useState(false);
  const [custApprReq, setCustApprReq] = useState(false);
  const [disposition, setDisposition] = useState<string>('NA');
  const [dispositionOther, setDispositionOther] = useState('');
  const [cutoffSr, setCutoffSr] = useState('');
  const [cutoffDate, setCutoffDate] = useState('');
  const [wipQty, setWipQty] = useState('');
  const [fgQty, setFgQty] = useState('');
  const [trainingApplicable, setTrainingApplicable] = useState(true);
  const [trainerName, setTrainerName] = useState('');

  const [signSlot, setSignSlot] = useState<EcrApproval | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const [empCode, setEmpCode] = useState('');
  const [empName, setEmpName] = useState('');
  const [opName, setOpName] = useState('');
  const [effObs, setEffObs] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [data, opts] = await Promise.all([
        qmsApi.getEcrBundle(ecrId),
        qmsApi.listCustomChecklistOptions(),
      ]);
      setBundle(data);
      setCustomOptions(opts);
      const r = data.record;
      setFeasibilityComments(r.feasibilityComments || '');
      setEngAlertGen(r.engineeringAlertGenerated);
      setCustApprReq(r.customerApprovalRequired);
      setDisposition(r.materialDisposition);
      setDispositionOther(r.dispositionOtherText || '');
      setCutoffSr(r.cutoffPelPartSrNo || '');
      setCutoffDate(r.cutoffDate || '');
      setWipQty(r.affectedWipQty != null ? String(r.affectedWipQty) : '');
      setFgQty(r.affectedFgQty != null ? String(r.affectedFgQty) : '');
      setTrainingApplicable(r.trainingApplicable);
      setTrainerName(r.trainerName || '');
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [ecrId]);

  if (!bundle) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50">
        <Text className="text-slate-500 text-sm">Loading ECR Workspace...</Text>
      </View>
    );
  }

  const r = bundle.record;
  const readOnly = r.status === 'CLOSED';

  // D4 originator role (Option B: derived client-side until backend returns it).
  const originatorRole: UserRole | undefined =
    user?.fullName === r.originatorName ? user.role : undefined;

  const canTransition =
    !!user && TRANSITION_PERMISSIONS[r.status].includes(user.role);
  const requiredRolesForNext = TRANSITION_PERMISSIONS[r.status];

  const handleGeneratePdf = async () => {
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
          showToast('4-Page Official PDF downloaded from backend', 'success');
          return;
        }
      }
      await generateEcrPdf(bundle);
    } catch (e: any) {
      showToast(`PDF Export failed: ${e.message}`, 'error');
    }
  };

  const saveOverviewChanges = async () => {
    try {
      await qmsApi.updateEcr(r.id, {
        effectProductInField: r.effectProductInField,
        effectProductInInventory: r.effectProductInInventory,
        effectFixtureToolsGauges: r.effectFixtureToolsGauges,
        effectDocumentation: r.effectDocumentation,
        effectOthers: r.effectOthers,
        costApplicable: r.costApplicable,
        costProdRework: r.costProdRework,
        costProdScrap: r.costProdScrap,
        costRawMatlScrap: r.costRawMatlScrap,
        costRevisedTooling: r.costRevisedTooling,
        costRecertification: r.costRecertification,
        costOther: r.costOther,
        engineeringAlertGenerated: engAlertGen,
        customerApprovalRequired: custApprReq,
        feasibilityComments,
        materialDisposition: disposition,
        dispositionOtherText: dispositionOther,
        cutoffPelPartSrNo: cutoffSr,
        cutoffDate: cutoffDate || null,
        affectedWipQty: wipQty ? parseInt(wipQty, 10) : null,
        affectedFgQty: fgQty ? parseInt(fgQty, 10) : null,
        trainingApplicable,
        trainerName,
      });
      showToast('ECR details saved', 'success');
      load();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const handleTransition = async (targetStatus: EcrStatus, comments?: string) => {
    try {
      await qmsApi.transitionEcr(r.id, {
        targetStatus,
        actualImplementationDate: new Date().toISOString().slice(0, 10),
        closeDate:
          targetStatus === 'CLOSED'
            ? new Date().toISOString().slice(0, 10)
            : undefined,
        comments,
      });
      showToast(`ECR moved to ${targetStatus}`, 'success');
      load();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const handleSign = async (
    pin: string,
    comments: string,
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    if (!signSlot) return;
    try {
      await qmsApi.signApproval(r.id, signSlot.id, {
        decision,
        pinOrPassword: pin,
        comments,
        ecrNumber: r.ecrNumber,
        recordSnapshot: `${r.ecrNumber}|${r.drawingNumber}|${r.changeDescription}|${r.totalCostInr}`,
      });
      showToast(
        decision === 'REJECTED'
          ? `ECR rejected by ${signSlot.departmentTitle}`
          : `${signSlot.departmentTitle} signed & approved`,
        decision === 'REJECTED' ? 'error' : 'success'
      );
      load();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const handleUploadAttachment = async (category: string) => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (picked.canceled || !picked.assets?.length) return;
      const asset = picked.assets[0];
      const form = new FormData();

      if (Platform.OS === 'web' && (asset as any).file) {
        form.append('file', (asset as any).file);
      } else {
        form.append('file', {
          uri: asset.uri,
          name: asset.name,
          type: asset.mimeType || 'application/octet-stream',
        } as any);
      }

      await qmsApi.uploadAttachment(r.id, category, form);
      showToast(`Attached ${asset.name}`, 'success');
      load();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const handleAddTrainee = async () => {
    if (!empCode.trim() || !empName.trim()) return;
    try {
      await qmsApi.addTrainingSignoff(r.id, {
        employeeCode: empCode,
        employeeName: empName,
        operationName: opName || 'Machining / Quality Inspection',
        trainingDate: new Date().toISOString().slice(0, 10),
        signedFlag: true,
        trainerName: trainerName || r.trainerName || 'QA Trainer',
        plantCode: r.plantCode,
        ecrNumber: r.ecrNumber,
      });
      setEmpCode('');
      setEmpName('');
      setOpName('');
      showToast('Trainee recorded & Skill Matrix updated', 'success');
      load();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const handleEffectiveness = async (result: 'EFFECTIVE' | 'NOT_EFFECTIVE') => {
    try {
      await qmsApi.recordEffectiveness(r.id, {
        result,
        observations: effObs || `Verified ${result}`,
        reopenEcr: result === 'NOT_EFFECTIVE',
      });
      showToast('6-Month Effectiveness Check saved', 'success');
      load();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const nextActionMap: Partial<Record<EcrStatus, { target: EcrStatus; label: string }>> = {
    DRAFT: { target: 'FEASIBILITY_REVIEW', label: 'Send to Feasibility' },
    FEASIBILITY_REVIEW: { target: 'PENDING_APPROVAL', label: 'Route for Approvals' },
    PENDING_APPROVAL: { target: 'IMPLEMENTATION', label: 'Approve & Start Implementation' },
    IMPLEMENTATION: { target: 'TRAINING', label: 'Move to Training Signoff' },
    TRAINING: { target: 'CLOSED', label: 'Formally Close ECR (Plant Head / HOD QA)' },
  };
  const nextStep = nextActionMap[r.status];

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      >
        {/* Top Record Header */}
        <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-3">
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row items-center gap-2.5">
              <Pressable onPress={onBack} className="p-2 rounded-xl bg-slate-100">
                <ArrowLeft size={16} color="#0F172A" />
              </Pressable>
              <View>
                <View className="flex-row items-center gap-2">
                  <Text className="text-slate-900 font-extrabold text-lg">
                    ECR {r.ecrNumber}
                  </Text>
                  <Text className="text-xs text-slate-400">
                    {r.formatNo} (REV {r.formatRev})
                  </Text>
                </View>
                <Text className="text-slate-600 text-xs">
                  {r.partName} • Drg: {r.drawingNumber || '—'} • Plant: {r.plantCode}
                </Text>
              </View>
            </View>

            <View className="flex-row flex-wrap items-center gap-2">
              <StatusBadge status={r.status} />
              <Pressable
                onPress={handleGeneratePdf}
                className="flex-row items-center gap-1.5 bg-slate-900 px-3 py-2 rounded-xl"
              >
                <FileDown size={14} color="#FFFFFF" />
                <Text className="text-white text-xs font-bold">Export 4-Page PDF</Text>
              </Pressable>
              {(r.status === 'FEASIBILITY_REVIEW' || r.status === 'PENDING_APPROVAL') &&
                canRejectEcr && (
                  <Pressable
                    onPress={() => setShowRejectModal(true)}
                    className="flex-row items-center gap-1 border border-red-300 bg-red-50 px-3 py-2 rounded-xl"
                  >
                    <XCircle size={14} color="#DC2626" />
                    <Text className="text-red-700 text-xs font-bold">Reject ECR</Text>
                  </Pressable>
                )}
              {r.status === 'REJECTED' && canInitiateEcr && (
                <Pressable
                  onPress={() => handleTransition('FEASIBILITY_REVIEW', 'Revised and resubmitted')}
                  className="flex-row items-center gap-1 bg-slate-900 px-3.5 py-2 rounded-xl"
                >
                  <RotateCcw size={14} color="#FFFFFF" />
                  <Text className="text-white text-xs font-bold">
                    Revise & Resubmit
                  </Text>
                </Pressable>
              )}
              {nextStep && (nextStep.target !== 'CLOSED' || canCloseEcr) && (
                canTransition ? (
                  <Pressable
                    onPress={() => handleTransition(nextStep.target)}
                    className="bg-blue-600 px-3.5 py-2 rounded-xl"
                  >
                    <Text className="text-white text-xs font-bold">{nextStep.label}</Text>
                  </Pressable>
                ) : (
                  <View className="flex-row items-center gap-1.5 bg-slate-100 border border-slate-200 px-3 py-2 rounded-xl">
                    <Lock size={13} color="#64748B" />
                    <Text className="text-slate-600 text-[11px] font-semibold">
                      Waiting for {requiredRolesForNext.filter((x) => x !== 'ADMIN').join(' / ')}
                    </Text>
                  </View>
                )
              )}
            </View>
          </View>

          <WorkflowStepper status={r.status} />

          {/* Who Does What Current Stage Banner */}
          <View className="bg-slate-900 rounded-xl p-3 flex-row items-center gap-2.5">
            <UserCheck size={16} color="#38BDF8" />
            <View className="flex-1">
              <Text className="text-sky-300 text-[10px] font-bold uppercase tracking-wider">
                Who Acts Next ({user?.role})
              </Text>
              <Text className="text-white text-xs mt-0.5">
                {STAGE_WHO_DOES_WHAT[r.status]}
              </Text>
            </View>
          </View>

          {r.status === 'REJECTED' && (
            <View className="bg-red-50 border border-red-300 rounded-xl p-3 flex-row items-start gap-2">
              <XCircle size={16} color="#DC2626" />
              <View className="flex-1">
                <Text className="text-red-900 text-xs font-bold">
                  ECR Rejected — Action Required
                </Text>
                <Text className="text-red-800 text-xs mt-0.5">
                  {r.feasibilityComments || 'Returned for revision.'}
                </Text>
              </View>
            </View>
          )}

          {r.retrospectiveWarning && (
            <View className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 flex-row items-center gap-2">
              <AlertTriangle size={15} color="#D97706" />
              <Text className="text-xs text-amber-900 flex-1">
                Retrospective Notice (I1): Target Date ({r.targetImplementationDate}) precedes Issue Date ({r.issueDate}).
              </Text>
            </View>
          )}

          {r.status === 'CLOSED' && (
            <View className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 flex-row items-center gap-2">
              <Lock size={15} color="#059669" />
              <Text className="text-xs text-emerald-900 flex-1">
                Closed on {r.closeDate} by {r.closedByName} ({r.closedByRole}) • Integrity: {r.recordIntegrityHash?.slice(0, 28)}...
              </Text>
            </View>
          )}
        </View>

        {/* Sub-Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-2">
            {(
              [
                { key: 'overview', label: 'Overview & Cut-off' },
                { key: 'workflow', label: 'Workflow Diagram' },
                { key: 'checklist', label: 'Checklist (6 Depts)' },
                { key: 'approvals', label: 'Approvals & Audit' },
                { key: 'training', label: 'Training & 6-Mo Check' },
                { key: 'docs', label: 'Rev Compare & Files' },
              ] as const
            ).map((t) => (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                className={`px-4 py-2.5 rounded-xl border ${
                  tab === t.key
                    ? 'bg-slate-900 border-slate-900'
                    : 'bg-white border-slate-200'
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    tab === t.key ? 'text-white' : 'text-slate-700'
                  }`}
                >
                  {t.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>

        {/* TAB: WORKFLOW DIAGRAM ("WHO DID WHAT") */}
        {tab === 'workflow' && (
          <WorkflowDiagram bundle={bundle} onJumpTab={(target) => setTab(target)} />
        )}

        {/* TAB 1: OVERVIEW, FEASIBILITY, DISPOSITION & CUT-OFF */}
        {tab === 'overview' && (
          <View className="gap-4">
            <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-3">
              <Text className="text-slate-900 font-bold text-sm">
                1-3. Change Details & Multi-Language Record
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {bundle.changeTypeNames.map((name) => (
                  <View
                    key={name}
                    className="bg-red-50 border border-red-200 px-3 py-1 rounded-full"
                  >
                    <Text className="text-xs font-semibold text-red-700">{name}</Text>
                  </View>
                ))}
              </View>
              <Text className="text-xs text-slate-500">
                Originator: {r.originatorName} • Customer: {r.customerName || 'Internal'} • Ref: {r.referenceText || '—'}
              </Text>
              {r.originalDescription ? (
                <View className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <Text className="text-[11px] font-bold text-slate-500">
                    Original ({r.originalLanguage})
                  </Text>
                  <Text className="text-xs text-slate-700 mt-0.5">{r.originalDescription}</Text>
                </View>
              ) : null}
              <Text className="text-sm text-slate-900 leading-5">{r.changeDescription}</Text>
              <View className="flex-row flex-wrap justify-between bg-slate-50 p-3 rounded-xl">
                <Text className="text-xs text-slate-600">Issue: {r.issueDate}</Text>
                <Text className="text-xs text-slate-600">
                  Target: {r.targetImplementationDate || '—'}
                </Text>
                <Text className="text-xs text-slate-600">
                  Actual: {r.actualImplementationDate || '—'}
                </Text>
                <Text className="text-xs font-bold text-slate-900">
                  Cost: {r.costApplicable ? `₹${Number(r.totalCostInr).toLocaleString('en-IN')}` : 'NA'}
                </Text>
              </View>
            </View>

            <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-3">
              <Text className="text-slate-900 font-bold text-sm">
                4. Feasibility Review & ECR Leaders
              </Text>
              <View className="flex-row items-center justify-between">
                <Text className="text-xs text-slate-700">
                  Engineering Alert Generated?
                </Text>
                <Switch disabled={readOnly} value={engAlertGen} onValueChange={setEngAlertGen} />
              </View>
              <View className="flex-row items-center justify-between">
                <Text className="text-xs text-slate-700">
                  Customer Approval / Notification Required?
                </Text>
                <Switch disabled={readOnly} value={custApprReq} onValueChange={setCustApprReq} />
              </View>
              <View className="flex-row flex-wrap gap-2">
                <View className={`flex-1 min-w-[180px] p-2.5 rounded-xl border ${r.leaderEngMgrSignedAt ? 'bg-sky-50 border-sky-200' : 'bg-slate-50 border-slate-200'}`}>
                  <Text className="text-[11px] font-bold text-slate-800">
                    Eng Mgr: {r.leaderEngMgrName || 'Umesh B'}
                  </Text>
                  <Text className={`text-[10px] font-semibold mt-0.5 ${r.leaderEngMgrSignedAt ? 'text-blue-700' : 'text-slate-500'}`}>
                    {r.leaderEngMgrSignedAt ? `✓ Signed (${r.leaderEngMgrSignedAt.slice(0, 10)})` : 'Pending Approval'}
                  </Text>
                  {!readOnly && !r.leaderEngMgrSignedAt && (user?.role === 'ENGINEERING_MGR' || user?.role === 'ADMIN') && (
                    <Pressable
                      onPress={() =>
                        qmsApi.signFeasibilityLeader(r.id, 'ENG_MGR')
                          .then((next) => { setBundle(next); showToast('Eng Mgr signed Section 4', 'success'); })
                          .catch((e: any) => showToast(e.message || 'Sign failed', 'error'))
                      }
                      className="mt-2 self-start bg-blue-600 px-3 py-1 rounded-lg"
                    >
                      <Text className="text-white text-[10px] font-bold">Sign as Eng Mgr</Text>
                    </Pressable>
                  )}
                </View>
                <View className={`flex-1 min-w-[180px] p-2.5 rounded-xl border ${r.leaderQaMgrSignedAt ? 'bg-sky-50 border-sky-200' : 'bg-slate-50 border-slate-200'}`}>
                  <Text className="text-[11px] font-bold text-slate-800">
                    QA Mgr: {r.leaderQaMgrName || 'Senthilnathan C'}
                  </Text>
                  <Text className={`text-[10px] font-semibold mt-0.5 ${r.leaderQaMgrSignedAt ? 'text-blue-700' : 'text-slate-500'}`}>
                    {r.leaderQaMgrSignedAt ? `✓ Signed (${r.leaderQaMgrSignedAt.slice(0, 10)})` : 'Pending Approval'}
                  </Text>
                  {!readOnly && !r.leaderQaMgrSignedAt && (user?.role === 'HOD_QA' || user?.role === 'QUALITY' || user?.role === 'ADMIN') && (
                    <Pressable
                      onPress={() =>
                        qmsApi.signFeasibilityLeader(r.id, 'QA_MGR')
                          .then((next) => { setBundle(next); showToast('QA Mgr signed Section 4', 'success'); })
                          .catch((e: any) => showToast(e.message || 'Sign failed', 'error'))
                      }
                      className="mt-2 self-start bg-blue-600 px-3 py-1 rounded-lg"
                    >
                      <Text className="text-white text-[10px] font-bold">Sign as QA Mgr</Text>
                    </Pressable>
                  )}
                </View>
              </View>
              <TextInput
                editable={!readOnly}
                value={feasibilityComments}
                onChangeText={setFeasibilityComments}
                multiline
                placeholder="Feasibility review comments..."
                className="border border-slate-300 rounded-xl p-3 text-xs bg-slate-50"
              />
            </View>

            <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-3">
              <Text className="text-slate-900 font-bold text-sm">
                6-7. Material Disposition & Cut-off Plan (Rules E1, E2, E3)
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {DISPOSITIONS.map((d) => (
                  <Pressable
                    key={d}
                    disabled={readOnly}
                    onPress={() => setDisposition(d)}
                    className={`px-3 py-1.5 rounded-xl border ${
                      disposition === d
                        ? 'bg-slate-900 border-slate-900'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        disposition === d ? 'text-white' : 'text-slate-700'
                      }`}
                    >
                      {d.replace(/_/g, ' ')}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {disposition === 'OTHER' && (
                <TextInput
                  editable={!readOnly}
                  value={dispositionOther}
                  onChangeText={setDispositionOther}
                  placeholder="Specify other disposition..."
                  className="border border-slate-300 rounded-xl px-3 py-2 text-xs"
                />
              )}

              <View className="flex-row flex-wrap gap-2.5">
                <TextInput
                  editable={!readOnly}
                  value={cutoffSr}
                  onChangeText={setCutoffSr}
                  placeholder="Cut-off PEL Part Sr. No."
                  className="flex-1 min-w-[150px] border border-slate-300 rounded-xl px-3 py-2 text-xs"
                />
                <TextInput
                  editable={!readOnly}
                  value={cutoffDate}
                  onChangeText={setCutoffDate}
                  placeholder="Cut-off Date (YYYY-MM-DD)"
                  className="flex-1 min-w-[150px] border border-slate-300 rounded-xl px-3 py-2 text-xs"
                />
                <TextInput
                  editable={!readOnly}
                  value={wipQty}
                  onChangeText={setWipQty}
                  keyboardType="numeric"
                  placeholder="Manual WIP Qty (E3)"
                  className="flex-1 min-w-[120px] border border-slate-300 rounded-xl px-3 py-2 text-xs"
                />
                <TextInput
                  editable={!readOnly}
                  value={fgQty}
                  onChangeText={setFgQty}
                  keyboardType="numeric"
                  placeholder="Manual FG Qty (E3)"
                  className="flex-1 min-w-[120px] border border-slate-300 rounded-xl px-3 py-2 text-xs"
                />
              </View>

              {!readOnly && (
                <View className="flex-row flex-wrap justify-between items-center pt-2 gap-2">
                  <Pressable
                    onPress={() => handleUploadAttachment('DISPOSITION_PDF')}
                    className="flex-row items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100"
                  >
                    <FileUp size={14} color="#0F172A" />
                    <Text className="text-xs font-semibold text-slate-800">
                      Upload Disposition PDF (E1)
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={saveOverviewChanges}
                    className="bg-slate-900 px-5 py-2.5 rounded-xl"
                  >
                    <Text className="text-white text-xs font-bold">Save Changes</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        )}

        {/* TAB 2: 6-DEPARTMENT CHECKLIST */}
        {tab === 'checklist' && (
          <ChecklistAccordion
            ecrId={r.id}
            readOnly={readOnly}
            items={bundle.checklist}
            complianceDocs={bundle.complianceDocs}
            customOptions={customOptions}
            onRefresh={load}
          />
        )}

        {/* TAB 3: APPROVAL PANEL & SHA-256 AUDIT */}
        {tab === 'approvals' && (
          <View className="gap-4">
            <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-3">
              <Text className="text-slate-900 font-bold text-sm">
                5. Cross-Functional Approval Panel (Role-Enforced Approve / Reject)
              </Text>
              {bundle.approvals.map((slot) => {
                const allowed = SLOT_ROLE_MAP[slot.departmentTitle] || SLOT_ROLE_MAP.Other;
                const authorized = canSignSlot(slot.departmentTitle, originatorRole);
                return (
                  <View
                    key={slot.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex-row flex-wrap items-center justify-between gap-2"
                  >
                    <View className="flex-1 min-w-[200px]">
                      <View className="flex-row items-center gap-2 flex-wrap">
                        <Text className="text-sm font-bold text-slate-900">
                          {slot.departmentTitle}
                        </Text>
                        <Text className="text-[10px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                          {allowed.filter((x) => x !== 'ADMIN').join(' / ')}
                        </Text>
                      </View>
                      <Text className="text-xs text-slate-500 mt-0.5">
                        {slot.approverName
                          ? `${slot.status === 'REJECTED' ? 'Rejected' : 'Signed'} by ${slot.approverName} • ${slot.signedAt?.slice(0, 16)}`
                          : slot.requiredFlag
                          ? 'Signature Required'
                          : 'Optional / Situational cell'}
                      </Text>
                      {slot.comments ? (
                        <Text className="text-xs text-slate-700 mt-0.5">
                          Note: {slot.comments}
                        </Text>
                      ) : null}
                      {slot.signatureHash && (
                        <Text className="text-[10px] text-emerald-700 font-mono mt-0.5">
                          {slot.signatureHash.slice(0, 36)}...
                        </Text>
                      )}
                    </View>

                    <View className="flex-row items-center gap-2">
                      <StatusBadge status={slot.status} />
                      {!readOnly && slot.status !== 'APPROVED' && (
                        authorized ? (
                          <Pressable
                            onPress={() => setSignSlot(slot)}
                            className="flex-row items-center gap-1 bg-slate-900 px-3 py-1.5 rounded-lg"
                          >
                            <ShieldCheck size={13} color="#FFFFFF" />
                            <Text className="text-white text-xs font-bold">
                              Approve / Reject
                            </Text>
                          </Pressable>
                        ) : (
                          <View className="flex-row items-center gap-1 bg-slate-200 px-2.5 py-1.5 rounded-lg">
                            <Lock size={12} color="#475569" />
                            <Text className="text-slate-600 text-[11px] font-semibold">
                              Role Locked
                            </Text>
                          </View>
                        )
                      )}
                    </View>
                  </View>
                );
              })}
            </View>

            <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-2">
              <Text className="text-slate-900 font-bold text-sm">
                Tamper-Evident Digital Signature Audit Log
              </Text>
              {bundle.auditLogs.length === 0 ? (
                <Text className="text-xs text-slate-400">No digital signature events yet.</Text>
              ) : (
                bundle.auditLogs.map((log) => (
                  <View
                    key={log.id}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <Text className="text-xs font-bold text-slate-800">
                      {log.actionType} — {log.actorName} ({log.actorRole})
                    </Text>
                    <Text className="text-[11px] text-slate-500">{log.notes}</Text>
                    <Text className="text-[10px] font-mono text-slate-400 mt-0.5">
                      Sig: {log.signatureHash}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </View>
        )}

        {/* TAB 4: TRAINING SIGNOFF & 6-MONTH EFFECTIVENESS CHECK */}
        {tab === 'training' && (
          <View className="gap-4">
            <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-3">
              <View className="flex-row items-center justify-between">
                <Text className="text-slate-900 font-bold text-sm">
                  ECR Training Signoff & Skill Matrix Sync (Rules F2, F3, F4)
                </Text>
                <Switch
                  disabled={readOnly}
                  value={trainingApplicable}
                  onValueChange={setTrainingApplicable}
                />
              </View>

              <View className="flex-row flex-wrap gap-2 items-center">
                <TextInput
                  editable={!readOnly}
                  value={trainerName}
                  onChangeText={setTrainerName}
                  placeholder="Trainer Name (Rule F3)"
                  className="flex-1 min-w-[180px] border border-slate-300 rounded-xl px-3 py-2 text-xs"
                />
                {!readOnly && (
                  <Pressable
                    onPress={() => handleUploadAttachment('TRAINING_PDF')}
                    className="flex-row items-center gap-1.5 bg-slate-100 px-3 py-2 rounded-xl"
                  >
                    <FileUp size={14} color="#0F172A" />
                    <Text className="text-xs font-semibold text-slate-800">
                      Upload Training Form PDF
                    </Text>
                  </Pressable>
                )}
              </View>

              {!readOnly && (
                <View className="bg-slate-50 p-3 rounded-xl border border-slate-200 gap-2">
                  <Text className="text-xs font-bold text-slate-700">
                    Record Trained Employee (Auto-writes to Skill Matrix)
                  </Text>
                  <View className="flex-row flex-wrap gap-2">
                    <TextInput
                      value={empCode}
                      onChangeText={setEmpCode}
                      placeholder="Emp Code (e.g. 95295)"
                      className="w-28 bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs"
                    />
                    <TextInput
                      value={empName}
                      onChangeText={setEmpName}
                      placeholder="Employee Name"
                      className="flex-1 min-w-[140px] bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs"
                    />
                    <TextInput
                      value={opName}
                      onChangeText={setOpName}
                      placeholder="Affected Operation"
                      className="flex-1 min-w-[150px] bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs"
                    />
                    <Pressable
                      onPress={handleAddTrainee}
                      className="bg-slate-900 px-4 py-2 rounded-lg flex-row items-center gap-1"
                    >
                      <UserCheck size={14} color="#FFFFFF" />
                      <Text className="text-white text-xs font-bold">Record</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              <View className="divide-y divide-slate-100">
                {bundle.trainingSignoffs.map((t) => (
                  <View key={t.id} className="py-2.5 flex-row justify-between items-center">
                    <View>
                      <Text className="text-xs font-bold text-slate-900">
                        {t.employeeCode} — {t.employeeName}
                      </Text>
                      <Text className="text-[11px] text-slate-500">
                        {t.operationName || 'General'} • {t.trainingDate}
                      </Text>
                    </View>
                    <StatusBadge status={t.signedFlag ? 'APPROVED' : 'PENDING'} />
                  </View>
                ))}
              </View>
            </View>

            <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-3">
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <CheckCircle2 size={18} color="#0F172A" />
                  <Text className="text-slate-900 font-bold text-sm">
                    6-Month Periodic Effectiveness Check (Rule F5)
                  </Text>
                </View>
                {bundle.effectivenessCheck && (
                  <StatusBadge status={bundle.effectivenessCheck.result} />
                )}
              </View>

              {!bundle.effectivenessCheck ? (
                <Text className="text-xs text-slate-500">
                  Effectiveness check is automatically scheduled 6 months after formal closure.
                </Text>
              ) : (
                <View className="gap-2.5">
                  <Text className="text-xs text-slate-600">
                    Due Date: {bundle.effectivenessCheck.dueDate} •{' '}
                    {bundle.effectivenessCheck.observations}
                  </Text>
                  {bundle.effectivenessCheck.result === 'PENDING' && (
                    <>
                      <TextInput
                        value={effObs}
                        onChangeText={setEffObs}
                        placeholder="Verification observations after 6 months..."
                        className="border border-slate-300 rounded-xl px-3 py-2 text-xs"
                      />
                      <View className="flex-row gap-2">
                        <Pressable
                          onPress={() => handleEffectiveness('EFFECTIVE')}
                          className="flex-1 bg-emerald-600 py-2.5 rounded-xl items-center"
                        >
                          <Text className="text-white text-xs font-bold">
                            Mark Effective ✓
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => handleEffectiveness('NOT_EFFECTIVE')}
                          className="flex-1 bg-red-600 py-2.5 rounded-xl items-center"
                        >
                          <Text className="text-white text-xs font-bold">
                            Ineffective / Reopen
                          </Text>
                        </Pressable>
                      </View>
                    </>
                  )}
                </View>
              )}
            </View>
          </View>
        )}

        {/* TAB 5: REV COMPARISON & ATTACHMENTS */}
        {tab === 'docs' && (
          <View className="gap-4">
            <DrawingPanel drawings={bundle.drawings || []} />

            <RevComparisonView
              ecrId={r.id}
              drawingNumber={r.drawingNumber || ''}
              partName={r.partName}
              comparisons={bundle.comparisons}
              readOnly={readOnly}
              onRefresh={load}
            />

            <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-3">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Text className="text-slate-900 font-bold text-sm">
                  ECR Attachments (Emails, Translations, Evidence — Rules B2, I4)
                </Text>
                <Pressable
                  onPress={() => handleUploadAttachment('CUSTOMER_EMAIL')}
                  className="flex-row items-center gap-1.5 bg-slate-900 px-3 py-2 rounded-xl"
                >
                  <FileUp size={14} color="#FFFFFF" />
                  <Text className="text-white text-xs font-bold">Attach File</Text>
                </Pressable>
              </View>

              {bundle.attachments.length === 0 ? (
                <Text className="text-xs text-slate-400">
                  No files attached yet. Attach triggering customer email (.msg/.eml/.pdf) or translated Excel sheet.
                </Text>
              ) : (
                bundle.attachments.map((att) => (
                  <Pressable
                    key={att.id}
                    onPress={() => Linking.openURL(qmsApi.attachmentDownloadUrl(att.id))}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex-row justify-between items-center"
                  >
                    <View>
                      <Text className="text-xs font-bold text-slate-900">{att.fileName}</Text>
                      <Text className="text-[11px] text-slate-500">
                        {att.category} • Uploaded by {att.uploadedBy}
                      </Text>
                    </View>
                    <Text className="text-xs font-semibold text-red-600">Download</Text>
                  </Pressable>
                ))
              )}
            </View>
          </View>
        )}
      </ScrollView>

      <DigitalSignModal
        visible={!!signSlot}
        departmentTitle={signSlot?.departmentTitle || ''}
        ecrNumber={r.ecrNumber}
        onClose={() => setSignSlot(null)}
        onSubmit={handleSign}
      />

      <Modal
        visible={showRejectModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRejectModal(false)}
      >
        <View className="flex-1 bg-black/60 items-center justify-center p-4">
          <View className="w-full max-w-md bg-white rounded-2xl p-6 border border-slate-200 gap-3">
            <Text className="text-slate-900 font-bold text-base">
              Reject ECR {r.ecrNumber}
            </Text>
            <Text className="text-xs text-slate-600">
              Provide a clear technical or commercial reason. The ECR will move to REJECTED so the initiator can revise and resubmit.
            </Text>
            <TextInput
              value={rejectReason}
              onChangeText={setRejectReason}
              multiline
              placeholder="Reason for rejection..."
              className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm min-h-[80px]"
            />
            <View className="flex-row gap-2.5 mt-1">
              <Pressable
                onPress={() => setShowRejectModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 items-center"
              >
                <Text className="text-slate-700 text-xs font-bold">Cancel</Text>
              </Pressable>
              <Pressable
                disabled={!rejectReason.trim()}
                onPress={() => {
                  const reason = rejectReason.trim();
                  setRejectReason('');
                  setShowRejectModal(false);
                  handleTransition('REJECTED', reason);
                }}
                className={`flex-1 py-2.5 rounded-xl items-center ${
                  rejectReason.trim() ? 'bg-red-600' : 'bg-slate-300'
                }`}
              >
                <Text className="text-white text-xs font-bold">Confirm Reject</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
