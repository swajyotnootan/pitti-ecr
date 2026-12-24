import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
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
  ArrowRight,
  Check,
  CheckCircle2,
    ChevronDown,
  Eye,
  FileDown,
  FileUp,
  Lock,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react-native';
import {
  ChecklistCustomCatalog,
  EcrApproval,
  EcrDetailBundle,
  EcrStatus,
  UserRole,
  UserSummary,
} from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { SLOT_ROLE_MAP, useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DatePickerField, getLocalTodayIso } from '@/components/ui/DatePickerField';
import { WorkflowStepper } from '@/components/ecr/WorkflowStepper';
import { WorkflowDiagram } from '@/components/ecr/WorkflowDiagram';
import { ChecklistAccordion } from '@/components/ecr/ChecklistAccordion';
import { DigitalSignModal } from '@/components/ecr/DigitalSignModal';
import { RevComparisonView } from '@/components/ecr/RevComparisonView';
import { generateEcrPdf } from '@/utils/ecrPdfGenerator';
import { getStoredToken } from '@/services/apiClient';
import { STAGE_WHO_DOES_WHAT, TRANSITION_PERMISSIONS } from '@/constants/ecrWorkflow';
import { EcrFormPreviewModal } from '@/components/ecr/EcrFormPreviewModal';
import { DrawingPanel } from '@/components/ecr/DrawingPanel';

export type DetailTab =
  | 'overview'
  | 'approvals'
  | 'disposition'
  | 'checklist'
  | 'training'
  | 'docs'
  | 'workflow';

const DISPOSITION_OPTIONS = [
  { value: 'QUARANTINED', label: 'Quarantined pending disposition by QA' },
  { value: 'USE_AS_IS', label: 'Use as Is' },
  { value: 'REWORK', label: 'Rework' },
  { value: 'SCRAP', label: 'Scrap' },
  { value: 'OTHER', label: 'Other' },
  { value: 'NA', label: 'N/A' },
] as const;

function resolveNextIncompleteTab(data: EcrDetailBundle): DetailTab {
  const r = data.record;
  if (r.status === 'REJECTED') return 'overview';
  if (r.status === 'CLOSED') return 'overview';

  const step4Done =
    (Boolean(r.leaderEngMgrSignedAt) && Boolean(r.leaderQaMgrSignedAt)) ||
    !['DRAFT', 'FEASIBILITY_REVIEW', 'REJECTED'].includes(r.status);
  const hasAnyApproval = data.approvals.some((a) => a.status === 'APPROVED');
  const pendingReqApprovals = data.approvals.filter(
    (a) => a.requiredFlag && a.status !== 'APPROVED'
  ).length;
  const step5Done = pendingReqApprovals === 0 && hasAnyApproval;

  const step67Done =
    (!!r.materialDisposition && r.materialDisposition !== 'NA') ||
    !!r.cutoffPelPartSrNo?.trim() ||
    !!r.cutoffDate;

  const appItems = data.checklist.filter((c) => c.applicability === 'APPLICABLE');
  const doneItems = appItems.filter(
    (c) => !!c.championName && !!c.targetDate && !!c.initials && !!c.implementationDate
  );
  const step8Done = appItems.length > 0 && doneItems.length === appItems.length;

  if (!step4Done) return 'overview';
  if (!step5Done) return 'approvals';
  if (!step67Done) return 'disposition';
  if (!step8Done) return 'checklist';
  return 'training';
}

export function EcrDetailScreen({
  ecrId,
  initialTab,
  onBack,
}: {
  ecrId: number;
  initialTab?: DetailTab;
  onBack: () => void;
}) {
  const {
    canCloseEcr,
    canInitiateEcr,
    canRejectEcr,
    canSignSlot,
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
  const [editChangeDesc, setEditChangeDesc] = useState('');
  const [editChangeReason, setEditChangeReason] = useState('');
  const [sec4LeaderModal, setSec4LeaderModal] = useState<'ENG_MGR' | 'QA_MGR' | null>(null);
  const [sec4ModalComments, setSec4ModalComments] = useState('');
  const [sec4ModalSig, setSec4ModalSig] = useState('');
  const [sec4Submitting, setSec4Submitting] = useState(false);

  const [empCode, setEmpCode] = useState('');
  const [empName, setEmpName] = useState('');
  const [trainingDate, setTrainingDate] = useState(getLocalTodayIso());
  const [rowTrainingRemarks, setRowTrainingRemarks] = useState<Record<number, string>>({});
  const [traineePickerOpen, setTraineePickerOpen] = useState(false);
    const [traineeQuery, setTraineeQuery] = useState('');
  const [addingAllParticipants, setAddingAllParticipants] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const initialLoadedForEcrRef = useRef<number | null>(null);
  const prevStatusRef = useRef<EcrStatus | null>(null);

  const load = async (forceAutoTab = false) => {
    setLoading(true);
    try {
      const [data, opts, dir] = await Promise.all([
        qmsApi.getEcrBundle(ecrId),
        qmsApi.listCustomChecklistOptions(),
        qmsApi.listUsers().catch(() => []),
      ]);
      setBundle(data);
      setCustomOptions(opts);
      setUsers(dir);

      const isFirstLoad = initialLoadedForEcrRef.current !== data.record.id;
      const statusChanged =
        prevStatusRef.current !== null && prevStatusRef.current !== data.record.status;
      if (forceAutoTab) {
        setTab(resolveNextIncompleteTab(data));
      } else if (isFirstLoad) {
        setTab(initialTab || resolveNextIncompleteTab(data));
        initialLoadedForEcrRef.current = data.record.id;
      } else if (statusChanged) {
        setTab(resolveNextIncompleteTab(data));
      }
      prevStatusRef.current = data.record.status;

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
      setEditChangeDesc(r.changeDescription || '');
      setEditChangeReason(r.changeReason || '');
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [ecrId]);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab, ecrId]);

  useEffect(() => {
    if (sec4LeaderModal) {
      setSec4ModalComments('');
      qmsApi
        .getMySignature()
        .then((res) => setSec4ModalSig(res.signatureImage || ''))
        .catch(() => setSec4ModalSig(''));
    }
  }, [sec4LeaderModal]);

  if (!bundle) {
    return (
      <View className="items-center justify-center flex-1 bg-slate-100">
        <Text className="text-sm font-semibold text-slate-500">Loading ECR Workspace...</Text>
      </View>
    );
  }

  const r = bundle.record;
  const readOnly = r.status === 'CLOSED';

  const step5Done =
    bundle.approvals.some((a) => a.status === 'APPROVED') &&
    bundle.approvals.every((a) => !a.requiredFlag || a.status === 'APPROVED');

  const step67Done =
    (!!r.materialDisposition && r.materialDisposition !== 'NA') ||
    !!r.cutoffPelPartSrNo?.trim() ||
    !!r.cutoffDate;

  const appChecklist = bundle.checklist.filter((c) => c.applicability === 'APPLICABLE');
  const step8Done =
    appChecklist.length > 0 &&
    appChecklist.every(
      (c) => !!c.championName && !!c.targetDate && !!c.initials && !!c.implementationDate
    );

  const engLeaderUser =
    users.find(
      (u) =>
        !!r.leaderEngMgrName &&
        u.fullName?.trim().toLowerCase() === r.leaderEngMgrName.trim().toLowerCase()
    ) ||
    users.find((u) => u.role === 'ENGINEERING_MGR') ||
    users.find((u) => u.fullName?.trim().toLowerCase() === 'umesh b');

  const qaLeaderUser =
    users.find(
      (u) =>
        !!r.leaderQaMgrName &&
        u.fullName?.trim().toLowerCase() === r.leaderQaMgrName.trim().toLowerCase()
    ) ||
    users.find((u) => u.role === 'HOD_QA') ||
    users.find((u) => u.role === 'QUALITY') ||
    users.find((u) => u.fullName?.trim().toLowerCase() === 'senthilnathan c');

  const engLeaderDisplayName = r.leaderEngMgrName || engLeaderUser?.fullName || 'Umesh B';
  const qaLeaderDisplayName = r.leaderQaMgrName || qaLeaderUser?.fullName || 'Senthilnathan C';

  const sec4Approved = !!r.leaderEngMgrSignedAt && !!r.leaderQaMgrSignedAt;
  const sec4GatePassed =
    sec4Approved || !['DRAFT', 'FEASIBILITY_REVIEW', 'REJECTED'].includes(r.status);
  const sec5GatePassed =
    step5Done ||
    !['DRAFT', 'FEASIBILITY_REVIEW', 'PENDING_APPROVAL', 'REJECTED'].includes(r.status);
  const sec8GatePassed =
    step8Done ||
    !['DRAFT', 'FEASIBILITY_REVIEW', 'PENDING_APPROVAL', 'IMPLEMENTATION', 'REJECTED'].includes(
      r.status
    );

    const canManageTraining =
    !readOnly &&
    !!user &&
    [
      'QUALITY',
      'HOD_QA',
      'PRODUCTION',
      'ENGINEERING',
      'ENGINEERING_MGR',
      'PLANT_HEAD',
      'ADMIN',
    ].includes(user.role);

  const canAssignTraining =
    !readOnly &&
    !!user &&
    ['ENGINEERING', 'ENGINEERING_MGR'].includes(user.role);


  const engLeaderSig = r.leaderEngMgrSignedAt
    ? r.leaderEngSignatureImage || engLeaderUser?.signatureImage
    : undefined;

  const qaLeaderSig = r.leaderQaMgrSignedAt
    ? r.leaderQaSignatureImage || qaLeaderUser?.signatureImage
    : undefined;

  const participantRoleMap = new Map<string, string[]>();
  const addParticipantTag = (name: string | undefined, tag: string) => {
    const clean = name?.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    const list = participantRoleMap.get(key) || [];
    if (!list.includes(tag)) list.push(tag);
    participantRoleMap.set(key, list);
  };

  addParticipantTag(r.originatorName, 'Originator');
  addParticipantTag(r.leaderEngMgrName, 'ECR Leader (Eng)');
  addParticipantTag(r.leaderQaMgrName, 'ECR Leader (QA)');
  bundle.approvals.forEach((a) => {
    if (a.approverName) addParticipantTag(a.approverName, a.departmentTitle);
  });
  bundle.checklist.forEach((c) => {
    if (c.applicability === 'APPLICABLE' && c.championName) {
      addParticipantTag(c.championName, c.sectionTitle);
    }
  });

  const findUserByCodeOrName = (code?: string, name?: string) => {
    if (code?.trim()) {
      const byCode = users.find(
        (u) => u.employeeCode?.trim().toLowerCase() === code.trim().toLowerCase()
      );
      if (byCode) return byCode;
    }
    if (name?.trim()) {
      return users.find(
        (u) => u.fullName?.trim().toLowerCase() === name.trim().toLowerCase()
      );
    }
    return undefined;
  };

  const ecrParticipantUsers = users.filter(
    (u) => u.active !== false && participantRoleMap.has(u.fullName.trim().toLowerCase())
  );

  const otherActiveUsers = users.filter(
    (u) => u.active !== false && !participantRoleMap.has(u.fullName.trim().toLowerCase())
  );

  const matchesTraineeSearch = (u: UserSummary) => {
    const q = traineeQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      (u.employeeCode || '').toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q) ||
      u.department.toLowerCase().includes(q)
    );
  };

  const filteredEcrParticipants = ecrParticipantUsers.filter(matchesTraineeSearch);
  const filteredOtherUsers = otherActiveUsers.filter(matchesTraineeSearch);

  const selectedTraineeUser = findUserByCodeOrName(empCode, empName);

  const isAlreadyRecordedInTraining = (u: UserSummary) =>
    bundle.trainingSignoffs.some(
      (t) =>
        (u.employeeCode &&
          t.employeeCode?.trim().toLowerCase() === u.employeeCode.trim().toLowerCase()) ||
        t.employeeName?.trim().toLowerCase() === u.fullName.trim().toLowerCase()
    );

  const unrecordedParticipantUsers = ecrParticipantUsers.filter(
    (u) => !isAlreadyRecordedInTraining(u)
  );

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

  const saveOverviewChanges = async (
    successMessage = 'ECR details saved',
    advanceToNext = false
  ) => {
        const buildOverviewPayload = (commentsOverride?: string) => ({
      changeDescription: editChangeDesc.trim() || r.changeDescription,
      changeReason: editChangeReason,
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
      feasibilityComments: commentsOverride !== undefined ? commentsOverride : feasibilityComments,
      leaderEngMgrName: r.leaderEngMgrName || undefined,
      leaderQaMgrName: r.leaderQaMgrName || undefined,
      materialDisposition: disposition,
      dispositionOtherText: dispositionOther,
      cutoffPelPartSrNo: cutoffSr,
      cutoffDate: cutoffDate || null,
      affectedWipQty: wipQty ? parseInt(wipQty, 10) : null,
      affectedFgQty: fgQty ? parseInt(fgQty, 10) : null,
      trainingApplicable,
      trainerName,
    });

    try {
      await qmsApi.updateEcr(r.id, buildOverviewPayload());
      showToast(successMessage, 'success');
      await load(advanceToNext);
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const handleSaveAndRouteSec4 = async () => {
    try {
      await qmsApi.updateEcr(r.id, {
        changeDescription: editChangeDesc.trim() || r.changeDescription,
        changeReason: editChangeReason,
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
        leaderEngMgrName: r.leaderEngMgrName || undefined,
        leaderQaMgrName: r.leaderQaMgrName || undefined,
        materialDisposition: disposition,
        dispositionOtherText: dispositionOther,
        cutoffPelPartSrNo: cutoffSr,
        cutoffDate: cutoffDate || null,
        affectedWipQty: wipQty ? parseInt(wipQty, 10) : null,
        affectedFgQty: fgQty ? parseInt(fgQty, 10) : null,
        trainingApplicable,
        trainerName,
      });
      if (sec4Approved && r.status === 'FEASIBILITY_REVIEW') {
        const today = getLocalTodayIso();
        await qmsApi.transitionEcr(r.id, {
          targetStatus: 'PENDING_APPROVAL',
          actualImplementationDate: today,
          comments: 'Section 4 feasibility approved & routed for Step 5 approvals',
        });
        showToast('Feasibility saved & ECR routed to Step 5 Approvals', 'success');
        await load(true);
      } else if (sec4GatePassed) {
        showToast('Feasibility details saved', 'success');
        await load(false);
        setTab('approvals');
      } else {
        showToast('Feasibility details saved. Waiting for both Section 4 leader sign-offs.', 'success');
        await load(false);
      }
    } catch (e: any) {
      showToast(e.message || 'Failed to save & route ECR', 'error');
    }
  };

  const handleReviseAndResubmit = async () => {
    try {
      await qmsApi.updateEcr(r.id, {
        changeDescription: editChangeDesc.trim() || r.changeDescription,
        changeReason: editChangeReason,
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
      await handleTransition('FEASIBILITY_REVIEW', 'Revised and resubmitted');
    } catch (e: any) {
      showToast(e.message || 'Failed to revise & resubmit', 'error');
    }
  };

  const handleSec4LeaderApprove = async () => {
    if (!sec4LeaderModal) return;
    setSec4Submitting(true);
    try {
      const roleLabel = sec4LeaderModal === 'ENG_MGR' ? 'Eng Mgr' : 'QA Mgr';
      const note = sec4ModalComments.trim();
      const nextComments = note
        ? [feasibilityComments.trim(), `[${roleLabel} Approved]: ${note}`].filter(Boolean).join('\n')
        : feasibilityComments;

      await qmsApi.updateEcr(r.id, {
        changeDescription: editChangeDesc.trim() || r.changeDescription,
        changeReason: editChangeReason,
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
        feasibilityComments: nextComments,
        leaderEngMgrName: r.leaderEngMgrName || undefined,
        leaderQaMgrName: r.leaderQaMgrName || undefined,
        materialDisposition: disposition,
        dispositionOtherText: dispositionOther,
        cutoffPelPartSrNo: cutoffSr,
        cutoffDate: cutoffDate || null,
        affectedWipQty: wipQty ? parseInt(wipQty, 10) : null,
        affectedFgQty: fgQty ? parseInt(fgQty, 10) : null,
        trainingApplicable,
        trainerName,
      });

      const updated = await qmsApi.signFeasibilityLeader(r.id, sec4LeaderModal);
      setSec4LeaderModal(null);
      const bothDone =
        !!updated.record.leaderEngMgrSignedAt && !!updated.record.leaderQaMgrSignedAt;
      showToast(
        bothDone
          ? `${roleLabel} approved — Section 4 complete & routed to Step 5 Approvals`
          : `${roleLabel} approved Section 4. Waiting for second leader sign-off.`,
        'success'
      );
      await load(bothDone);
    } catch (e: any) {
      showToast(e.message || 'Section 4 approval failed', 'error');
    } finally {
      setSec4Submitting(false);
    }
  };

  const handleSec4LeaderReject = async () => {
    if (!sec4LeaderModal) return;
    const reason = sec4ModalComments.trim();
    if (!reason) {
      showToast('Please enter a rejection reason to send back for revision.', 'error');
      return;
    }
    setSec4Submitting(true);
    try {
      await qmsApi.transitionEcr(r.id, {
        targetStatus: 'REJECTED',
        actualImplementationDate: getLocalTodayIso(),
        comments: reason,
      });
      setSec4LeaderModal(null);
      showToast('Section 4 rejected — ECR returned to Originator & notified', 'error');
      await load(true);
    } catch (e: any) {
      showToast(e.message || 'Section 4 rejection failed', 'error');
    } finally {
      setSec4Submitting(false);
    }
  };

  const handleTransition = async (targetStatus: EcrStatus, comments?: string) => {
    try {
      const today = getLocalTodayIso();
      await qmsApi.transitionEcr(r.id, {
        targetStatus,
        actualImplementationDate: today,
        closeDate: targetStatus === 'CLOSED' ? today : undefined,
        comments,
      });
               showToast(
        targetStatus === 'CLOSED'
          ? `ECR ${r.ecrNumber} closed & verified — returning to ECR Register`
          : `ECR moved to ${targetStatus}`,
        'success'
      );
      if (targetStatus === 'CLOSED') {
        onBack();
        return;
      }
      await load();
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

   const handleSelectTrainee = (u: UserSummary) => {
    if (isAlreadyRecordedInTraining(u)) {
      showToast(`${u.fullName} is already assigned to this ECR training`, 'error');
      return;
    }
    setEmpName(u.fullName);
    setEmpCode(u.employeeCode || u.username || String(u.id));
    setTraineePickerOpen(false);
    setTraineeQuery('');
  };

  const handleAddTrainee = async (signedNow: boolean) => {
    if (!canAssignTraining) {
      showToast('Only Engineering or Engineering Manager can assign participants', 'error');
      return;
    }
    if (!empName.trim() || !empCode.trim()) {
      showToast('Please select an Employee from the dropdown', 'error');
      return;
    }
    const alreadyAssigned = bundle.trainingSignoffs.some(
      (t) =>
        t.employeeCode?.trim().toLowerCase() === empCode.trim().toLowerCase() ||
        t.employeeName?.trim().toLowerCase() === empName.trim().toLowerCase()
    );
    if (alreadyAssigned) {
      showToast(`${empName.trim()} is already assigned to this ECR training`, 'error');
      return;
    }
    try {
      const tags = participantRoleMap.get(empName.trim().toLowerCase());
      await qmsApi.addTrainingSignoff(r.id, {
        employeeCode: empCode.trim(),
        employeeName: empName.trim(),
        operationName: tags?.[0] || selectedTraineeUser?.department || 'ECR Implementation',
        trainingDate: trainingDate || getLocalTodayIso(),
        signedFlag: signedNow,
        remarks: signedNow ? 'Signed (Operator)' : undefined,
        trainerName: trainerName || r.trainerName || user?.fullName || 'QA Trainer',
        plantCode: r.plantCode,
        ecrNumber: r.ecrNumber,
      });
      setEmpCode('');
      setEmpName('');
      showToast(
        signedNow
          ? 'Training signoff recorded & Skill Matrix certified'
          : 'Training assigned — sent to employee Dashboard for signoff',
        'success'
      );
      load(false);
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

    const handleAutoAddParticipants = async (signedNow: boolean) => {
    if (!canAssignTraining) {
      showToast('Only Engineering or Engineering Manager can assign participants', 'error');
      return;
    }
    if (unrecordedParticipantUsers.length === 0 || addingAllParticipants) return;
    setAddingAllParticipants(true);
    try {
      const dateIso = trainingDate || getLocalTodayIso();
      await Promise.all(
        unrecordedParticipantUsers.map((u) => {
          const tags = participantRoleMap.get(u.fullName.trim().toLowerCase());
          return qmsApi.addTrainingSignoff(r.id, {
            employeeCode: u.employeeCode || u.username || String(u.id),
            employeeName: u.fullName,
            operationName: tags?.[0] || u.department || 'ECR Implementation',
            trainingDate: dateIso,
            signedFlag: signedNow,
            remarks: signedNow ? 'ECR briefed & signed' : undefined,
            trainerName: trainerName || r.trainerName || user?.fullName || 'QA Trainer',
            plantCode: r.plantCode,
            ecrNumber: r.ecrNumber,
          });
        })
      );
      showToast(
        signedNow
          ? `Recorded ${unrecordedParticipantUsers.length} participant(s) as signed`
          : `Assigned ${unrecordedParticipantUsers.length} participant(s) — sent to their Dashboards`,
        'success'
      );
      load(false);
    } catch (e: any) {
      showToast(e?.message || 'Failed to assign participants', 'error');
    } finally {
      setAddingAllParticipants(false);
    }
  };

  const handleSignTrainingRow = async (signoffId: number) => {
    try {
      await qmsApi.signTrainingSignoff(r.id, signoffId, {
        trainingDate: getLocalTodayIso(),
        remarks: rowTrainingRemarks[signoffId]?.trim() || undefined,
      });
      showToast('Training signed & Skill Matrix certified', 'success');
      load(false);
    } catch (e: any) {
      showToast(e?.message || 'Failed to sign training row', 'error');
    }
  };

  
  const nextActionMap: Partial<Record<EcrStatus, { target: EcrStatus; label: string }>> = {
    DRAFT: { target: 'FEASIBILITY_REVIEW', label: 'Send to Feasibility' },
    FEASIBILITY_REVIEW: { target: 'PENDING_APPROVAL', label: 'Route for Approvals' },
    PENDING_APPROVAL: { target: 'IMPLEMENTATION', label: 'Approve & Start Implementation' },
    IMPLEMENTATION: { target: 'TRAINING', label: 'Move to Training Signoff' },
    TRAINING: { target: 'CLOSED', label: 'Formally Close ECR (Plant Head)' },
  };
    const nextStep = nextActionMap[r.status];

  const form1InlineStepper = (
    <View className="flex-row flex-wrap items-center gap-1 p-1 bg-white border rounded-xl border-slate-200">
      {[
        {
          key: 'overview' as DetailTab,
          num: '1',
          label: 'Sec 1–4 • Details',
          done: sec4Approved,
          locked: false,
          msg: '',
        },
        {
          key: 'approvals' as DetailTab,
          num: '2',
          label: 'Sec 5 • Approvals',
          done: step5Done,
          locked: !sec4GatePassed,
          msg: 'Complete Section 4 leader sign-offs first',
        },
        {
          key: 'disposition' as DetailTab,
          num: '3',
          label: 'Sec 6–7 • Cut-Off',
          done: step67Done,
          locked: !sec5GatePassed,
          msg: 'Complete all Step 5 approvals first',
        },
      ].map((sub, idx) => {
        const isSubActive = tab === sub.key;
        return (
          <React.Fragment key={sub.key}>
            <Pressable
              onPress={() => {
                if (sub.locked) {
                  showToast(sub.msg, 'error');
                  return;
                }
                setTab(sub.key);
              }}
              className={`flex-row items-center gap-1.5 px-2.5 py-1.5 rounded-lg ${
                isSubActive
                  ? 'bg-blue-600'
                  : sub.locked
                  ? 'bg-slate-50 opacity-55'
                  : sub.done
                  ? 'bg-emerald-50 hover:bg-emerald-100'
                  : 'bg-transparent hover:bg-slate-100'
              }`}
            >
              <View
                className={`w-4 h-4 rounded-full items-center justify-center ${
                  sub.locked
                    ? 'bg-slate-200'
                    : sub.done && !isSubActive
                    ? 'bg-emerald-600'
                    : isSubActive
                    ? 'bg-white/25'
                    : 'bg-slate-200'
                }`}
              >
                {sub.locked ? (
                  <Lock size={9} color="#64748B" />
                ) : sub.done && !isSubActive ? (
                  <Check size={10} color="#FFFFFF" />
                ) : (
                  <Text
                    className={`text-[9px] font-extrabold ${
                      isSubActive ? 'text-white' : 'text-slate-600'
                    }`}
                  >
                    {sub.num}
                  </Text>
                )}
              </View>
              <Text
                className={`text-[11px] font-bold ${
                  isSubActive
                    ? 'text-white'
                    : sub.locked
                    ? 'text-slate-400'
                    : sub.done
                    ? 'text-emerald-800'
                    : 'text-slate-700'
                }`}
              >
                {sub.label}
              </Text>
            </Pressable>
            {idx < 2 && <Text className="text-[11px] font-bold text-slate-300 px-0.5">›</Text>}
          </React.Fragment>
        );
      })}
    </View>
  );

  return (
    <View className="flex-1 bg-slate-100">
      <ScrollView
        contentContainerStyle={{ padding: 14, gap: 14, paddingBottom: 44 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load(false)} />}
      >
        {/* Top MNC Executive Record Header */}
        <View className="overflow-hidden bg-white border shadow-sm rounded-2xl border-slate-200">
          <View className="h-1 bg-slate-900" />
          <View className="gap-3.5 p-5">
            <View className="flex-row flex-wrap items-center justify-between gap-3">
              <View className="flex-row items-center gap-3">
                <Pressable
                  onPress={onBack}
                  className="items-center justify-center border rounded-xl w-9 h-9 bg-slate-100 border-slate-200 hover:bg-slate-200"
                >
                  <ArrowLeft size={16} color="#0F172A" />
                </Pressable>
                <View>
                  <View className="flex-row flex-wrap items-center gap-2 mb-0.5">
                    <Text className="text-lg font-extrabold tracking-tight text-slate-900">
                      ECR {r.ecrNumber}
                    </Text>
                    <View className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200">
                      <Text className="text-[10px] font-bold text-blue-700">
                        {r.formatNo} • REV {r.formatRev}
                      </Text>
                    </View>
                  </View>
                  <Text className="text-xs text-slate-500">
                    {r.partName} • Drg:{' '}
                    <Text className="font-semibold text-slate-700">{r.drawingNumber || '—'}</Text> •
                    Plant: <Text className="font-semibold text-slate-700">{r.plantCode}</Text>
                  </Text>
                </View>
              </View>

                            <View className="flex-row flex-wrap items-center gap-2">
                <StatusBadge status={r.status} />
                {r.status === 'CLOSED' && (
                  <Pressable
                    onPress={() => setPreviewOpen(true)}
                    className="flex-row items-center gap-1.5 bg-slate-900 hover:bg-slate-800 px-3.5 py-2 rounded-lg shadow-sm"
                  >
                    <Eye size={14} color="#FFFFFF" />
                    <Text className="text-xs font-bold text-white">Preview Full Form</Text>
                  </Pressable>
                )}

                {(r.status === 'FEASIBILITY_REVIEW' || r.status === 'PENDING_APPROVAL') &&
                  canRejectEcr && (
                    <Pressable
                      onPress={() => setShowRejectModal(true)}
                      className="flex-row items-center gap-1 px-3 py-2 border border-red-300 rounded-lg bg-red-50 hover:bg-red-100"
                    >
                      <XCircle size={14} color="#DC2626" />
                      <Text className="text-xs font-bold text-red-700">Reject ECR</Text>
                    </Pressable>
                  )}

                                {r.status === 'REJECTED' && canInitiateEcr && (
                  <Pressable
                    onPress={handleReviseAndResubmit}
                    className="flex-row items-center gap-1 bg-slate-900 px-3.5 py-2 rounded-lg"
                  >
                    <RotateCcw size={14} color="#FFFFFF" />
                    <Text className="text-xs font-bold text-white">Save &amp; Resubmit to Sec 4</Text>
                  </Pressable>
                )}

                {nextStep && (nextStep.target !== 'CLOSED' || canCloseEcr) && (
                  nextStep.target === 'PENDING_APPROVAL' && !sec4Approved ? (
                    <View className="flex-row items-center gap-1.5 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
                      <Lock size={13} color="#B45309" />
                      <Text className="text-amber-800 text-[11px] font-semibold">
                        Waiting for Sec 4 Eng Mgr &amp; QA Mgr Sign-Off ({[r.leaderEngMgrSignedAt, r.leaderQaMgrSignedAt].filter(Boolean).length}/2)
                      </Text>
                    </View>
                  ) : nextStep.target === 'IMPLEMENTATION' && !step5Done ? (
                    <View className="flex-row items-center gap-1.5 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
                      <Lock size={13} color="#B45309" />
                      <Text className="text-amber-800 text-[11px] font-semibold">
                        Waiting for Pending Step 5 Approvals
                      </Text>
                    </View>
                  ) : nextStep.target === 'TRAINING' && !step8Done ? (
                    <View className="flex-row items-center gap-1.5 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg">
                      <Lock size={13} color="#B45309" />
                      <Text className="text-amber-800 text-[11px] font-semibold">
                        Waiting for Pending Step 8 Checklist Sign-Offs
                      </Text>
                    </View>
                  ) : canTransition ? (
                    <Pressable
                      onPress={() => {
                        if (nextStep.target === 'PENDING_APPROVAL') {
                          handleSaveAndRouteSec4();
                        } else {
                          handleTransition(nextStep.target);
                        }
                      }}
                      className="bg-blue-600 hover:bg-blue-700 px-3.5 py-2 rounded-lg shadow-sm"
                    >
                      <Text className="text-xs font-bold text-white">{nextStep.label}</Text>
                    </Pressable>
                  ) : (
                    <View className="flex-row items-center gap-1.5 bg-slate-100 border border-slate-200 px-3 py-2 rounded-lg">
                      <Lock size={13} color="#64748B" />
                      <Text className="text-slate-600 text-[11px] font-semibold">
                        Waiting for {requiredRolesForNext.filter((x) => x !== 'ADMIN').join(' / ')}
                      </Text>
                    </View>
                  )
                )}
              </View>
            </View>

            <WorkflowStepper
              status={r.status}
              bundle={bundle}
              activeTab={tab}
              onSelectTab={(target) => setTab(target)}
            />

            {/* Stage Action Banner */}
            <View className="flex-row items-center gap-3 px-4 py-3 bg-slate-900 rounded-xl">
              <View className="items-center justify-center w-8 h-8 rounded-lg bg-sky-500/15">
                <UserCheck size={16} color="#38BDF8" />
              </View>
              <View className="flex-1">
                <Text className="text-sky-300 text-[10px] font-bold uppercase tracking-wider">
                  Who Acts Next • Logged in as {user?.role}
                </Text>
                <Text className="text-white text-xs mt-0.5">{STAGE_WHO_DOES_WHAT[r.status]}</Text>
              </View>
            </View>

            {r.status === 'REJECTED' && (
              <View className="flex-row items-start gap-2.5 p-3.5 border border-red-300 bg-red-50 rounded-xl">
                <XCircle size={16} color="#DC2626" />
                <View className="flex-1">
                  <Text className="text-xs font-bold text-red-900">
                    ECR Rejected — Revision Required
                  </Text>
                  <Text className="text-red-800 text-xs mt-0.5">
                    {r.feasibilityComments || 'Returned for revision.'}
                  </Text>
                </View>
              </View>
            )}

            {r.retrospectiveWarning && (
              <View className="flex-row items-center gap-2 p-3 border bg-amber-50 border-amber-200 rounded-xl">
                <AlertTriangle size={15} color="#D97706" />
                <Text className="flex-1 text-xs text-amber-900">
                  Retrospective Notice (I1): Target Date ({r.targetImplementationDate}) precedes Issue Date ({r.issueDate}).
                </Text>
              </View>
            )}

                       {r.status === 'CLOSED' && (
              <View className="flex-row flex-wrap items-center justify-between gap-2 p-3 border bg-emerald-50 border-emerald-200 rounded-xl">
                <View className="flex-row items-center flex-1 gap-2 min-w-[240px]">
                  <Lock size={15} color="#059669" />
                  <Text className="flex-1 text-xs text-emerald-900">
                    Closed on {r.closeDate} by {r.closedByName} ({r.closedByRole}) • Integrity:{' '}
                    {r.recordIntegrityHash?.slice(0, 28)}...
                  </Text>
                </View>
                <Pressable
                  onPress={() => setPreviewOpen(true)}
                  className="flex-row items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 rounded-lg"
                >
                  <Eye size={13} color="#FFFFFF" />
                  <Text className="text-[11px] font-bold text-white">Preview &amp; Export PDF</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>

                   {/* MNC Full-Width 4-Form Document Switcher (Matches 4-Page Official PDF) */}
        <View className="w-full flex-row flex-wrap items-stretch gap-1.5 p-1.5 bg-white border shadow-sm border-slate-200 rounded-2xl">
          {[
            {
              key: 'form1',
              label: 'Form 1 • ECR & Cut-Off (Sec 1–7)',
              active: tab === 'overview' || tab === 'approvals' || tab === 'disposition',
              done: sec5GatePassed && step67Done,
              locked: false,
              lockMsg: '',
              targetTab: 'overview' as DetailTab,
            },
            {
              key: 'form2',
              label: 'Form 2 • Implementation Checklist',
              active: tab === 'checklist',
              done: step8Done,
              locked: !sec5GatePassed,
              lockMsg: !sec4GatePassed
                ? 'Complete Section 4 approvals (Eng Mgr & QA Mgr) first'
                : 'All required Step 5 approvals must be signed before Form 2',
              targetTab: 'checklist' as DetailTab,
            },
            {
              key: 'form3',
              label: 'Form 3 • Training & Closure',
              active: tab === 'training',
              done: r.status === 'CLOSED',
              locked: !sec8GatePassed,
              lockMsg: 'All applicable Form 2 checklist tasks must be signed before Form 3',
              targetTab: 'training' as DetailTab,
            },
            {
              key: 'form4',
              label: 'Form 4 • Rev Compare & Files',
              active: tab === 'docs',
              done: bundle.comparisons.length > 0,
              locked: false,
              lockMsg: '',
              targetTab: 'docs' as DetailTab,
            },
            {
              key: 'workflow',
              label: 'Workflow Trace',
              active: tab === 'workflow',
              done: false,
              locked: false,
              lockMsg: '',
              targetTab: 'workflow' as DetailTab,
            },
          ].map((docTab) => (
            <Pressable
              key={docTab.key}
              onPress={() => {
                if (docTab.locked) {
                  showToast(docTab.lockMsg, 'error');
                  return;
                }
                setTab(docTab.targetTab);
              }}
              className={`flex-1 min-w-[160px] flex-row items-center justify-center gap-2 px-3 py-2.5 rounded-xl border ${
                docTab.active
                  ? 'bg-slate-900 border-slate-900 shadow-xs'
                  : docTab.locked
                  ? 'bg-slate-50/70 border-transparent opacity-60'
                  : 'bg-white border-transparent hover:bg-slate-100'
              }`}
            >
              {docTab.locked && <Lock size={12} color="#64748B" />}
              {!docTab.locked && docTab.done && (
                <CheckCircle2 size={13} color={docTab.active ? '#34D399' : '#059669'} />
              )}
              <Text
                numberOfLines={1}
                className={`text-xs font-bold ${
                  docTab.active
                    ? 'text-white'
                    : docTab.locked
                    ? 'text-slate-400'
                    : 'text-slate-700'
                }`}
              >
                {docTab.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* FORM 1 — SEC 1–4: DETAILS & FEASIBILITY */}
        {tab === 'overview' && (
          <View className="gap-4">
            <View className="overflow-hidden bg-white border shadow-sm rounded-2xl border-slate-200">
                            <View className="flex-row flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-slate-50 border-b border-slate-200">
                <View>
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                    Form 1 • {r.formatNo} • REV {r.formatRev}
                  </Text>
                  <Text className="text-sm font-bold text-slate-900">
                    1–3. Change Details &amp; Cost Summary
                  </Text>
                </View>
                <View className="flex-row flex-wrap items-center gap-2.5">
                  {form1InlineStepper}
                  <View className="px-2.5 py-1.5 rounded-lg bg-slate-900">
                    <Text className="text-[11px] font-bold text-white">
                      {r.costApplicable
                        ? `INR ${Number(r.totalCostInr).toLocaleString('en-IN')}`
                        : 'Cost Impact: N/A'}
                    </Text>
                  </View>
                </View>
              </View>
              <View className="gap-4 p-5">
                {bundle.changeTypeNames.length > 0 && (
                  <View className="flex-row flex-wrap gap-2">
                    {bundle.changeTypeNames.map((name) => (
                      <View
                        key={name}
                        className="px-2.5 py-1 border border-blue-200 rounded-md bg-blue-50"
                      >
                        <Text className="text-xs font-semibold text-blue-700">{name}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <View className="flex-row flex-wrap gap-3">
                  {[
                    { label: 'Originator', value: r.originatorName },
                    { label: 'Customer', value: r.customerName || 'Internal' },
                    { label: 'Issue Date', value: r.issueDate },
                    { label: 'Target Implementation', value: r.targetImplementationDate || '—' },
                  ].map((item) => (
                    <View
                      key={item.label}
                      className="flex-1 min-w-[175px] p-3 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {item.label}
                      </Text>
                      <Text className="text-xs font-bold text-slate-900 mt-0.5" numberOfLines={1}>
                        {item.value}
                      </Text>
                    </View>
                  ))}
                </View>

                {r.originalDescription ? (
                  <View className="p-3.5 border bg-slate-50 border-slate-200 rounded-xl">
                    <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Original Request ({r.originalLanguage})
                    </Text>
                    <Text className="mt-1 text-xs text-slate-700">{r.originalDescription}</Text>
                  </View>
                ) : null}

                <View className="p-4 bg-white border border-l-4 border-slate-200 border-l-blue-600 rounded-xl">
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Description of Change &amp; Explanation
                  </Text>
                  <Text className="text-sm leading-5 text-slate-900">{r.changeDescription}</Text>
                </View>
              </View>
            </View>

            {/* Section 4 */}
            <View className="overflow-hidden bg-white border shadow-sm rounded-2xl border-slate-200">
              <View className="flex-row items-center justify-between px-5 py-3.5 bg-slate-50 border-b border-slate-200">
                <Text className="text-sm font-bold text-slate-900">
                  4. Feasibility Review &amp; Permission to Proceed (ECR Leaders)
                </Text>
                <View className="px-2.5 py-0.5 rounded-md bg-blue-50 border border-blue-200">
                  <Text className="text-[10px] font-bold text-blue-700">Step 4</Text>
                </View>
              </View>

              <View className="gap-4 p-5">
                <View className="gap-2.5">
                  {[
                    {
                      question: 'Was an Engineering Alert generated for this change?',
                      note: "If 'yes' attach a copy of the Alert and trial results.",
                      value: engAlertGen,
                      onChange: setEngAlertGen,
                    },
                    {
                      question: 'Is Customer approval / notification required?',
                      note: "If 'yes' attach a copy of Customer approval request.",
                      value: custApprReq,
                      onChange: setCustApprReq,
                    },
                  ].map((q) => (
                    <View
                      key={q.question}
                      className="flex-row flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <View className="flex-1 min-w-[220px]">
                        <Text className="text-xs font-semibold text-slate-800">{q.question}</Text>
                        <Text className="text-[10px] text-slate-500 mt-0.5">{q.note}</Text>
                      </View>

                      <View className="flex-row items-center gap-3">
                        <Pressable
                          disabled={readOnly}
                          onPress={() => q.onChange(true)}
                          className={`flex-row items-center gap-2 px-3 py-1.5 rounded-lg border ${
                            q.value
                              ? 'bg-blue-50 border-blue-500'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          <View
                            className={`w-4 h-4 rounded items-center justify-center border ${
                              q.value
                                ? 'bg-blue-600 border-blue-600'
                                : 'bg-white border-slate-400'
                            }`}
                          >
                            {q.value && <Check size={11} color="#FFFFFF" />}
                          </View>
                          <Text
                            className={`text-xs font-bold ${
                              q.value ? 'text-blue-700' : 'text-slate-600'
                            }`}
                          >
                            Yes
                          </Text>
                        </Pressable>

                        <Pressable
                          disabled={readOnly}
                          onPress={() => q.onChange(false)}
                          className={`flex-row items-center gap-2 px-3 py-1.5 rounded-lg border ${
                            !q.value
                              ? 'bg-blue-50 border-blue-500'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          <View
                            className={`w-4 h-4 rounded items-center justify-center border ${
                              !q.value
                                ? 'bg-blue-600 border-blue-600'
                                : 'bg-white border-slate-400'
                            }`}
                          >
                            {!q.value && <Check size={11} color="#FFFFFF" />}
                          </View>
                          <Text
                            className={`text-xs font-bold ${
                              !q.value ? 'text-blue-700' : 'text-slate-600'
                            }`}
                          >
                            No
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </View>

                <View>
                  <Text className="mb-2 text-xs font-bold tracking-wider uppercase text-slate-500">
                    ECR Leader Sign-Offs
                  </Text>
                  <View className="flex-row flex-wrap gap-3">
                    {/* Engineering Manager Card */}
                    <View
                      className={`flex-1 min-w-[240px] p-4 rounded-xl border ${
                        r.leaderEngMgrSignedAt
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <View className="flex-row items-start justify-between gap-3">
                        <View className="flex-1">
                          <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Engineering Manager
                          </Text>
                          <Text className="text-sm font-bold text-slate-900 mt-0.5">
                            {engLeaderDisplayName}
                          </Text>
                          <Text
                            className={`text-[11px] font-semibold mt-1 ${
                              r.leaderEngMgrSignedAt ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {r.leaderEngMgrSignedAt
                              ? `✓ Signed (${r.leaderEngMgrSignedAt.slice(0, 10)})`
                              : 'Pending Approval'}
                          </Text>
                        </View>

                        {!!r.leaderEngMgrSignedAt && engLeaderSig && (
                          <View className="items-center justify-center h-12 px-1 overflow-hidden bg-white border rounded-lg w-28 border-slate-200">
                            <Image
                              source={{ uri: engLeaderSig }}
                              style={{ width: '100%', height: '100%' }}
                              resizeMode="contain"
                            />
                          </View>
                        )}
                      </View>

                                           {!readOnly &&
                        r.status === 'FEASIBILITY_REVIEW' &&
                        !r.leaderEngMgrSignedAt &&
                        (user?.role === 'ENGINEERING_MGR' || user?.role === 'ADMIN') && (
                          <Pressable
                            onPress={() => setSec4LeaderModal('ENG_MGR')}
                            className="mt-3 self-start flex-row items-center gap-1.5 bg-blue-600 hover:bg-blue-700 px-3.5 py-1.5 rounded-lg"
                          >
                            <ShieldCheck size={13} color="#FFFFFF" />
                            <Text className="text-white text-[11px] font-bold">
                              Review • Approve / Reject
                            </Text>
                          </Pressable>
                        )}
                    </View>

                    {/* Quality Manager Card */}
                    <View
                      className={`flex-1 min-w-[240px] p-4 rounded-xl border ${
                        r.leaderQaMgrSignedAt
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <View className="flex-row items-start justify-between gap-3">
                        <View className="flex-1">
                          <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Quality Manager
                          </Text>
                          <Text className="text-sm font-bold text-slate-900 mt-0.5">
                            {qaLeaderDisplayName}
                          </Text>
                          <Text
                            className={`text-[11px] font-semibold mt-1 ${
                              r.leaderQaMgrSignedAt ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {r.leaderQaMgrSignedAt
                              ? `✓ Signed (${r.leaderQaMgrSignedAt.slice(0, 10)})`
                              : 'Pending Approval'}
                          </Text>
                        </View>

                        {!!r.leaderQaMgrSignedAt && qaLeaderSig && (
                          <View className="items-center justify-center h-12 px-1 overflow-hidden bg-white border rounded-lg w-28 border-slate-200">
                            <Image
                              source={{ uri: qaLeaderSig }}
                              style={{ width: '100%', height: '100%' }}
                              resizeMode="contain"
                            />
                          </View>
                        )}
                      </View>

                      {!readOnly &&
                        r.status === 'FEASIBILITY_REVIEW' &&
                        !r.leaderQaMgrSignedAt &&
                        (user?.role === 'HOD_QA' || user?.role === 'QUALITY' || user?.role === 'ADMIN') && (
                          <Pressable
                            onPress={() => setSec4LeaderModal('QA_MGR')}
                            className="mt-3 self-start flex-row items-center gap-1.5 bg-blue-600 hover:bg-blue-700 px-3.5 py-1.5 rounded-lg"
                          >
                            <ShieldCheck size={13} color="#FFFFFF" />
                            <Text className="text-white text-[11px] font-bold">
                              Review • Approve / Reject
                            </Text>
                          </Pressable>
                        )}
                    </View>
                  </View>
                </View>

                <View>
                  <Text className="text-xs font-semibold text-slate-700 mb-1.5">
                    Feasibility Review Comments
                  </Text>
                  <TextInput
                    editable={!readOnly}
                    value={feasibilityComments}
                    onChangeText={setFeasibilityComments}
                    multiline
                    placeholder="Feasibility review comments..."
                    placeholderTextColor="#94A3B8"
                    className="p-3 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 min-h-[72px]"
                  />
                </View>

                <View className="flex-row flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  {!readOnly ? (
                    <Pressable
                      onPress={handleSaveAndRouteSec4}
                      className="flex-row items-center gap-1.5 bg-slate-900 px-4 py-2.5 rounded-lg"
                    >
                      <Save size={14} color="#FFFFFF" />
                      <Text className="text-xs font-bold text-white">
                        {sec4Approved && r.status === 'FEASIBILITY_REVIEW'
                          ? 'Save Feasibility & Route for Approvals'
                          : 'Save Feasibility'}
                      </Text>
                    </Pressable>
                  ) : (
                    <View />
                  )}

                  {r.status === 'REJECTED' && canInitiateEcr ? (
                    <Pressable
                      onPress={handleReviseAndResubmit}
                      className="flex-row items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600"
                    >
                      <RotateCcw size={14} color="#FFFFFF" />
                      <Text className="text-xs font-bold text-white">
                        Save Revision &amp; Resubmit to Sec 4
                      </Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={() => {
                        if (!sec4GatePassed) {
                          showToast(
                            'Eng Mgr & QA Mgr must both approve Section 4 before moving to Step 5',
                            'error'
                          );
                          return;
                        }
                        if (r.status === 'FEASIBILITY_REVIEW') {
                          handleSaveAndRouteSec4();
                          return;
                        }
                        setTab('approvals');
                      }}
                      className={`flex-row items-center gap-1.5 px-4 py-2.5 rounded-lg ${
                        sec4GatePassed ? 'bg-blue-600' : 'bg-slate-200'
                      }`}
                    >
                      {!sec4GatePassed && <Lock size={13} color="#475569" />}
                      <Text
                        className={`text-xs font-bold ${
                          sec4GatePassed ? 'text-white' : 'text-slate-600'
                        }`}
                      >
                        {r.status === 'FEASIBILITY_REVIEW' && sec4Approved
                          ? 'Route to 5. Approvals'
                          : sec4GatePassed
                          ? 'Next: 5. Approvals'
                          : `Pending Sec 4 Approvals (${[r.leaderEngMgrSignedAt, r.leaderQaMgrSignedAt].filter(Boolean).length}/2)`}
                      </Text>
                      {sec4GatePassed && <ArrowRight size={14} color="#FFFFFF" />}
                    </Pressable>
                  )}
                </View>
              </View>
            </View>
          </View>
        )}

        {/* FORM 1 — SEC 5: APPROVAL PANEL & AUDIT LOG */}
        {tab === 'approvals' && (
          <View className="gap-4">
            <View className="overflow-hidden bg-white border shadow-sm rounded-2xl border-slate-200">
              <View className="flex-row items-center justify-between px-5 py-3.5 bg-slate-50 border-b border-slate-200">
                <Text className="text-sm font-bold text-slate-900">
                  5. Cross-Functional Approval Panel (Role-Enforced Approve / Reject)
                </Text>
                <View className="px-2.5 py-0.5 rounded-md bg-blue-50 border border-blue-200">
                  <Text className="text-[10px] font-bold text-blue-700">Step 5</Text>
                </View>
              </View>

              <View className="gap-3 p-5">
                {bundle.approvals.map((slot) => {
                  const allowed = SLOT_ROLE_MAP[slot.departmentTitle] || SLOT_ROLE_MAP.Other;
                  const authorized = canSignSlot(slot.departmentTitle, originatorRole);
                  return (
                    <View
                      key={slot.id}
                      className={`p-4 rounded-xl border flex-row flex-wrap items-center justify-between gap-2 ${
                        slot.status === 'APPROVED'
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <View className="flex-1 min-w-[200px]">
                        <View className="flex-row flex-wrap items-center gap-2">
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
                              className="flex-row items-center gap-1 bg-slate-900 px-3.5 py-1.5 rounded-lg"
                            >
                              <ShieldCheck size={13} color="#FFFFFF" />
                              <Text className="text-xs font-bold text-white">Approve / Reject</Text>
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

                <View className="flex-row items-center justify-between pt-3 border-t border-slate-100">
                  <Pressable
                    onPress={() => setTab('overview')}
                    className="flex-row items-center gap-1.5 bg-slate-100 border border-slate-200 px-4 py-2.5 rounded-lg"
                  >
                    <ArrowLeft size={14} color="#334155" />
                    <Text className="text-xs font-bold text-slate-700">Back: 1–4. Feasibility</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      if (!sec5GatePassed) {
                        showToast(
                          'All required Step 5 approvals must be signed before moving to Step 6–7',
                          'error'
                        );
                        return;
                      }
                      setTab('disposition');
                    }}
                    className={`flex-row items-center gap-1.5 px-4 py-2.5 rounded-lg ${
                      sec5GatePassed ? 'bg-blue-600' : 'bg-slate-200'
                    }`}
                  >
                    {!sec5GatePassed && <Lock size={13} color="#475569" />}
                    <Text
                      className={`text-xs font-bold ${
                        sec5GatePassed ? 'text-white' : 'text-slate-600'
                      }`}
                    >
                      {sec5GatePassed
                        ? 'Next: 6–7. Disposition & Cut-off'
                        : 'Pending Step 5 Approvals'}
                    </Text>
                    {sec5GatePassed && <ArrowRight size={14} color="#FFFFFF" />}
                  </Pressable>
                </View>
              </View>
            </View>

            <View className="gap-2.5 p-5 bg-white border shadow-sm rounded-2xl border-slate-200">
              <Text className="text-sm font-bold text-slate-900">
                Tamper-Evident Digital Signature Audit Log
              </Text>
              {bundle.auditLogs.length === 0 ? (
                <Text className="text-xs text-slate-400">No digital signature events yet.</Text>
              ) : (
                bundle.auditLogs.map((log) => (
                  <View
                    key={log.id}
                    className="p-3 border rounded-xl bg-slate-50 border-slate-200"
                  >
                    <Text className="text-xs font-bold text-slate-800">
                      {log.actionType} — {log.actorName} ({log.actorRole})
                    </Text>
                    <Text className="text-[11px] text-slate-500 mt-0.5">{log.notes}</Text>
                    <Text className="text-[10px] font-mono text-slate-400 mt-0.5">
                      Sig: {log.signatureHash}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </View>
        )}

        {/* FORM 1 — SEC 6–7: MATERIAL DISPOSITION & CUT-OFF PLAN */}
        {tab === 'disposition' && (
          <View className="overflow-hidden bg-white border shadow-sm rounded-2xl border-slate-200">
                        <View className="flex-row flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-slate-50 border-b border-slate-200">
              <View>
                <Text className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                  Form 1 • {r.formatNo} • REV {r.formatRev}
                </Text>
                <Text className="text-sm font-bold text-slate-900">
                  6–7. Material Disposition &amp; Cut-off Plan
                </Text>
                <Text className="text-[11px] text-slate-500 mt-0.5">
                  Rules E1, E2 • Pre-change WIP disposition &amp; cut-off traceability
                </Text>
              </View>
              {form1InlineStepper}
            </View>

            <View className="gap-4 p-5">
              <View className="p-4 border bg-slate-50 border-slate-200 rounded-xl">
                <Text className="mb-3 text-xs font-bold text-slate-800">
                  Pre-Change Work-in-Process:
                </Text>
                <View className="flex-row flex-wrap items-center" style={{ gap: 10 }}>
                  {DISPOSITION_OPTIONS.map((opt) => {
                    const active = disposition === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        disabled={readOnly}
                        onPress={() => setDisposition(opt.value)}
                        className={`flex-row items-center px-3 py-2 rounded-lg border ${
                          active
                            ? 'bg-blue-50 border-blue-500'
                            : 'bg-white border-slate-300 hover:bg-slate-100'
                        }`}
                        style={{ gap: 8 }}
                      >
                        <View
                          className={`w-4 h-4 rounded items-center justify-center border ${
                            active
                              ? 'bg-blue-600 border-blue-600'
                              : 'bg-white border-slate-400'
                          }`}
                        >
                          {active && <Check size={11} color="#FFFFFF" />}
                        </View>
                        <Text
                          className={`text-xs ${
                            active ? 'font-bold text-blue-800' : 'font-medium text-slate-700'
                          }`}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {disposition === 'OTHER' && (
                <View>
                  <Text className="text-xs font-semibold text-slate-700 mb-1.5">
                    Other Disposition Details
                  </Text>
                  <TextInput
                    editable={!readOnly}
                    value={dispositionOther}
                    onChangeText={setDispositionOther}
                    placeholder="Specify other disposition..."
                    placeholderTextColor="#94A3B8"
                    className="px-3.5 h-[40px] text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                  />
                </View>
              )}

              <View className="flex-row flex-wrap gap-3">
                <View className="flex-1 min-w-[200px]">
                  <Text className="text-xs font-semibold text-slate-700 mb-1.5">
                    Cut-off PEL Part Sr. No.
                  </Text>
                  <TextInput
                    editable={!readOnly}
                    value={cutoffSr}
                    onChangeText={setCutoffSr}
                    placeholder="Enter serial number..."
                    placeholderTextColor="#94A3B8"
                    className="border border-slate-300 rounded-lg px-3.5 h-[40px] text-sm bg-white text-slate-900"
                  />
                </View>

                <DatePickerField
                  label="Cut-off Date"
                  value={cutoffDate}
                  onChange={setCutoffDate}
                  clearable
                  disabled={readOnly}
                  containerClassName="flex-1 min-w-[200px]"
                />
              </View>

              <View className="flex-row flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <View className="flex-row flex-wrap items-center gap-2">
                  <Pressable
                    onPress={() => setTab('approvals')}
                    className="flex-row items-center gap-1.5 bg-slate-100 border border-slate-200 px-4 py-2.5 rounded-lg"
                  >
                    <ArrowLeft size={14} color="#334155" />
                    <Text className="text-xs font-bold text-slate-700">Back: 5. Approvals</Text>
                  </Pressable>
                  {!readOnly && (
                    <>
                      <Pressable
                        onPress={() => handleUploadAttachment('DISPOSITION_PDF')}
                        className="flex-row items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-slate-100 border border-slate-200"
                      >
                        <FileUp size={14} color="#0F172A" />
                        <Text className="text-xs font-semibold text-slate-800">
                          Upload Disposition PDF (E1)
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => saveOverviewChanges('Disposition & cut-off plan saved', true)}
                        className="flex-row items-center gap-1.5 bg-slate-900 px-4 py-2.5 rounded-lg"
                      >
                        <Save size={14} color="#FFFFFF" />
                        <Text className="text-xs font-bold text-white">Save &amp; Continue</Text>
                      </Pressable>
                    </>
                  )}
                </View>

                <Pressable
                  onPress={() => setTab('checklist')}
                  className="flex-row items-center gap-1.5 bg-blue-600 px-4 py-2.5 rounded-lg"
                >
                  <Text className="text-xs font-bold text-white">
                    Next: Form 2 (Checklist)
                  </Text>
                  <ArrowRight size={14} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
          </View>
        )}

        {/* FORM 2 — STEP 8: 6-DEPARTMENT CHECKLIST */}
        {tab === 'checklist' && (
          <View className="gap-4">
            <ChecklistAccordion
              ecrId={r.id}
              readOnly={readOnly}
              items={bundle.checklist}
              complianceDocs={bundle.complianceDocs}
              customOptions={customOptions}
              users={users}
              plantCode={r.plantCode}
              defaultTargetDate={r.targetImplementationDate}
              ecrMeta={{
                ecrNumber: r.ecrNumber,
                issueDate: r.issueDate,
                partName: r.partName,
                drawingNumber: r.drawingNumber,
                plantCode: r.plantCode,
                formatNo: r.formatNo,
                formatRev: r.formatRev,
              }}
              onRefresh={() => load(false)}
            />
            <View className="flex-row items-center justify-between">
              <Pressable
                onPress={() => setTab('disposition')}
                className="flex-row items-center gap-1.5 bg-white border border-slate-200 px-4 py-2.5 rounded-lg shadow-sm"
              >
                <ArrowLeft size={14} color="#334155" />
                <Text className="text-xs font-bold text-slate-700">
                  Back: Form 1 (Disposition &amp; Cut-off)
                </Text>
              </Pressable>
              <Pressable
                disabled={!sec8GatePassed}
                onPress={() => setTab('training')}
                className={`flex-row items-center gap-1.5 px-4 py-2.5 rounded-lg shadow-sm ${
                  sec8GatePassed ? 'bg-blue-600' : 'bg-slate-200 opacity-70'
                }`}
              >
                {!sec8GatePassed && <Lock size={13} color="#475569" />}
                <Text
                  className={`text-xs font-bold ${
                    sec8GatePassed ? 'text-white' : 'text-slate-600'
                  }`}
                >
                  {sec8GatePassed
                    ? 'Next: Form 3 (Training & Closure)'
                    : 'Pending Step 8 Champion Sign-Offs'}
                </Text>
                {sec8GatePassed && <ArrowRight size={14} color="#FFFFFF" />}
              </Pressable>
            </View>
          </View>
        )}

        {/* FORM 3 — STEP 9: TRAINING SIGNOFF & 6-MONTH EFFECTIVENESS CHECK */}
        {tab === 'training' && (
          <View className="gap-4">
            {/* Form 3 Official Document Header (Matches PDF Page 3) */}
            <View className="p-4 bg-white border border-slate-200 rounded-2xl shadow-sm gap-2.5">
              <View className="flex-row flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                <View>
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                    Form 3 • Official Training Record ({r.formatNo} • REV {r.formatRev})
                  </Text>
                  <Text className="text-base font-extrabold text-slate-900">
                    ECR Training Signoff
                  </Text>
                </View>
                <View className="flex-row flex-wrap gap-2">
                  <View className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200">
                    <Text className="text-[11px] font-bold text-slate-800">ECR #: {r.ecrNumber}</Text>
                  </View>
                  <View className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200">
                    <Text className="text-[11px] font-semibold text-slate-700">Issue: {r.issueDate}</Text>
                  </View>
                  <View className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200">
                    <Text className="text-[11px] font-semibold text-slate-700">
                      Close: {r.closeDate || 'Pending'}
                    </Text>
                  </View>
                </View>
              </View>
              <View className="flex-row flex-wrap gap-4">
                <Text className="text-xs text-slate-600">
                  Originator: <Text className="font-semibold text-slate-900">{r.originatorName}</Text>
                </Text>
                <Text className="text-xs text-slate-600">
                  Customer: <Text className="font-semibold text-slate-900">{r.customerName || 'Internal'}</Text>
                </Text>
                <Text className="text-xs text-slate-600">
                  Plant: <Text className="font-semibold text-slate-900">{r.plantCode}</Text>
                </Text>
                <Text className="text-xs text-slate-600">
                  Part: <Text className="font-semibold text-slate-900">{r.partName}</Text>
                </Text>
                <Text className="text-xs text-slate-600">
                  Drawing #: <Text className="font-semibold text-slate-900">{r.drawingNumber || '—'}</Text>
                </Text>
              </View>
            </View>

            <View className="overflow-hidden bg-white border shadow-sm rounded-2xl border-slate-200">
              <View className="flex-row items-center justify-between px-5 py-3.5 bg-slate-50 border-b border-slate-200">
                <View>
                  <Text className="text-sm font-bold text-slate-900">
                    9. ECR Training Signoff (Form Page 3)
                  </Text>
                  <Text className="text-[11px] text-slate-500 mt-0.5">
                    {ecrParticipantUsers.length} ECR participant(s) detected • Assign trainees, then each participant signs from Dashboard or below
                  </Text>
                </View>
                <Switch
                  disabled={!canManageTraining}
                  value={trainingApplicable}
                  onValueChange={setTrainingApplicable}
                />
              </View>

              <View className="gap-4 p-5">
                {/* Trainer & Form Upload Bar */}
                <View className="flex-row flex-wrap items-center gap-2.5">
                  <TextInput
                    editable={canManageTraining}
                    value={trainerName}
                    onChangeText={setTrainerName}
                    placeholder="Trainer Name (Rule F3 — printed on Page 3 & Skill Matrix)"
                    placeholderTextColor="#94A3B8"
                    className={`flex-1 min-w-[200px] border rounded-lg px-3.5 h-[40px] text-xs ${
                      canManageTraining
                        ? 'border-slate-300 bg-white text-slate-900'
                        : 'border-slate-200 bg-slate-100 text-slate-600'
                    }`}
                  />
                  {canManageTraining && (
                    <>
                      <Pressable
                        onPress={() => saveOverviewChanges('Trainer details saved')}
                        className="flex-row items-center gap-1.5 bg-slate-900 px-3.5 h-[40px] rounded-lg"
                      >
                        <Save size={14} color="#FFFFFF" />
                        <Text className="text-xs font-bold text-white">Save Trainer</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => handleUploadAttachment('TRAINING_PDF')}
                        className="flex-row items-center gap-1.5 bg-slate-100 border border-slate-200 px-3.5 h-[40px] rounded-lg"
                      >
                        <FileUp size={14} color="#0F172A" />
                        <Text className="text-xs font-semibold text-slate-800">
                          Upload Training Form PDF
                        </Text>
                      </Pressable>
                    </>
                  )}
                </View>

                                {/* Assign Training Form (Engineering & Engineering Manager Only) */}
                {canAssignTraining ? (
                  <View className="gap-3 p-4 border bg-slate-50 rounded-xl border-slate-200">
                    <View className="flex-row flex-wrap items-center justify-between gap-2">
                      <Text className="text-xs font-bold text-slate-800">
                        Assign Participant for Training Signoff
                      </Text>
                      {unrecordedParticipantUsers.length > 0 && (
                        <Pressable
                          disabled={addingAllParticipants}
                          onPress={() => handleAutoAddParticipants(false)}
                          className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600"
                        >
                          <Sparkles size={12} color="#FFFFFF" />
                          <Text className="text-[11px] font-bold text-white">
                            {addingAllParticipants
                              ? 'Assigning...'
                              : `Assign All ECR Participants (${unrecordedParticipantUsers.length})`}
                          </Text>
                        </Pressable>
                      )}
                    </View>

                    <View className="flex-row flex-wrap items-end gap-2.5">
                      <View className="flex-1 min-w-[210px]">
                        <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                          Employ Name
                        </Text>
                        <Pressable
                          onPress={() => {
                            setTraineeQuery('');
                            setTraineePickerOpen(true);
                          }}
                          className="flex-row items-center justify-between bg-white border border-slate-300 rounded-lg px-3 h-[38px]"
                        >
                          <Text
                            className={`text-xs font-semibold flex-1 ${
                              empName ? 'text-slate-900' : 'text-slate-400'
                            }`}
                            numberOfLines={1}
                          >
                            {empName || 'Select ECR participant...'}
                          </Text>
                          <ChevronDown size={14} color="#64748B" />
                        </Pressable>
                      </View>

                      <View className="w-32">
                        <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                          Employ Code
                        </Text>
                        <TextInput
                          value={empCode}
                          onChangeText={setEmpCode}
                          placeholder="Auto / Code"
                          placeholderTextColor="#94A3B8"
                          className="bg-white border border-slate-300 rounded-lg px-3 h-[38px] text-xs text-slate-900"
                        />
                      </View>

                      <DatePickerField
                        label="Training Date"
                        value={trainingDate}
                        onChange={setTrainingDate}
                        compact
                        containerClassName="w-40"
                      />

                      <Pressable
                        onPress={() => handleAddTrainee(false)}
                        className="flex-row items-center gap-1.5 px-3.5 h-[38px] rounded-lg bg-blue-600"
                      >
                        <UserCheck size={14} color="#FFFFFF" />
                        <Text className="text-xs font-bold text-white">Send for Signoff</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => handleAddTrainee(true)}
                        className="flex-row items-center gap-1.5 px-3.5 h-[38px] rounded-lg bg-slate-900"
                      >
                        <CheckCircle2 size={14} color="#FFFFFF" />
                        <Text className="text-xs font-bold text-white">Sign Now (Operator)</Text>
                                            </Pressable>
                    </View>
                  </View>
                ) : !readOnly ? (
                  <View className="flex-row items-center gap-2 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                    <Lock size={14} color="#64748B" />
                    <Text className="text-xs text-slate-600">
                      Only <Text className="font-bold text-slate-800">Engineering</Text> or{' '}
                      <Text className="font-bold text-slate-800">Engineering Manager</Text> can assign participants for Training Signoff.
                    </Text>
                  </View>
                ) : null}

                {/* PDF-Exact 5-Column Training Signoff Table */}
                <View className="overflow-hidden border rounded-xl border-slate-200">
                  <View className="flex-row items-center px-3 py-2.5 bg-slate-100 border-b border-slate-200">
                    <Text className="w-24 text-[11px] font-bold uppercase text-slate-700">
                      Employ Code
                    </Text>
                    <Text className="flex-1 min-w-[140px] text-[11px] font-bold uppercase text-slate-700">
                      Employ Name
                    </Text>
                    <Text className="w-28 text-[11px] font-bold uppercase text-slate-700 text-center">
                      Training Date
                    </Text>
                    <Text className="w-32 text-[11px] font-bold uppercase text-slate-700 text-center">
                      Signoff
                    </Text>
                    <Text className="flex-1 min-w-[140px] text-[11px] font-bold uppercase text-slate-700 pl-2">
                      Remarks
                    </Text>
                  </View>

                  {bundle.trainingSignoffs.length === 0 ? (
                    <Text className="py-6 text-xs text-center bg-white text-slate-400">
                      No training sign-off records added yet.
                    </Text>
                  ) : (
                    <View className="bg-white divide-y divide-slate-100">
                      {bundle.trainingSignoffs.map((t) => {
                        const matchedUser = findUserByCodeOrName(t.employeeCode, t.employeeName);
                        const sigUri = t.signatureImage || matchedUser?.signatureImage;
                        const canISignThisRow =
                          !readOnly &&
                          !t.signedFlag &&
                          (user?.role === 'ADMIN' ||
                            (!!user?.employeeCode &&
                              user.employeeCode.trim().toLowerCase() ===
                                t.employeeCode?.trim().toLowerCase()) ||
                            user?.fullName?.trim().toLowerCase() ===
                              t.employeeName?.trim().toLowerCase());

                        return (
                          <View key={t.id} className="flex-row items-center px-3 py-2.5">
                            <Text className="w-24 text-xs font-semibold text-slate-700">
                              {t.employeeCode}
                            </Text>
                            <Text className="flex-1 min-w-[140px] text-xs font-bold text-slate-900 pr-2">
                              {t.employeeName}
                            </Text>
                            <Text className="text-xs text-center w-28 text-slate-600">
                              {t.signedFlag ? t.trainingDate : 'Pending'}
                            </Text>
                            <View className="items-center justify-center w-32 h-9">
                              {t.signedFlag ? (
                                sigUri ? (
                                  <Image
                                    source={{ uri: sigUri }}
                                    style={{ width: 96, height: 30 }}
                                    resizeMode="contain"
                                  />
                                ) : (
                                  <StatusBadge status="APPROVED" />
                                )
                              ) : canISignThisRow ? (
                                <Pressable
                                  onPress={() => handleSignTrainingRow(t.id)}
                                  className="px-3 py-1.5 rounded-lg bg-blue-600"
                                >
                                  <Text className="text-[11px] font-bold text-white">Sign Off</Text>
                                </Pressable>
                              ) : (
                                <StatusBadge status="PENDING" />
                              )}
                            </View>
                            <View className="flex-1 min-w-[140px] pl-2">
                              {t.signedFlag ? (
                                <Text className="text-xs text-slate-600">{t.remarks || '-'}</Text>
                              ) : canISignThisRow ? (
                                <TextInput
                                  value={rowTrainingRemarks[t.id] ?? ''}
                                  onChangeText={(val) =>
                                    setRowTrainingRemarks((prev) => ({ ...prev, [t.id]: val }))
                                  }
                                  placeholder="Enter remarks before signing..."
                                  placeholderTextColor="#94A3B8"
                                  className="bg-white border border-slate-300 rounded-lg px-2.5 h-[32px] text-xs text-slate-900"
                                />
                              ) : (
                                <Text className="text-xs text-slate-400">-</Text>
                              )}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              </View>
            </View>

            <View className="flex-row justify-start">
              <Pressable
                onPress={() => setTab('checklist')}
                className="flex-row items-center gap-1.5 bg-white border border-slate-200 px-4 py-2.5 rounded-lg shadow-sm"
              >
                <ArrowLeft size={14} color="#334155" />
                <Text className="text-xs font-bold text-slate-700">
                  Back: Form 2 (Checklist)
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* FORM 4 — REV COMPARISON & ATTACHMENTS */}
        {tab === 'docs' && (
          <View className="gap-4">
                <DrawingPanel drawings={bundle.drawings || []} />
            <RevComparisonView
              ecrId={r.id}
              drawingNumber={r.drawingNumber || ''}
              partName={r.partName}
              changeDescription={r.changeDescription}
              drawings={bundle.drawings || []}
              comparisons={bundle.comparisons}
              readOnly={readOnly}
              onRefresh={() => load(false)}
            />

            <View className="gap-3 p-5 bg-white border shadow-sm rounded-2xl border-slate-200">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Text className="text-sm font-bold text-slate-900">
                  ECR Attachments (Emails, Translations, Evidence — Rules B2, I4)
                </Text>
                {!readOnly && (
                  <Pressable
                    onPress={() => handleUploadAttachment('CUSTOMER_EMAIL')}
                    className="flex-row items-center gap-1.5 bg-slate-900 px-3.5 py-2 rounded-lg"
                  >
                    <FileUp size={14} color="#FFFFFF" />
                    <Text className="text-xs font-bold text-white">Attach File</Text>
                  </Pressable>
                )}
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
                    className="flex-row items-center justify-between p-3 border rounded-xl bg-slate-50 border-slate-200"
                  >
                    <View>
                      <Text className="text-xs font-bold text-slate-900">{att.fileName}</Text>
                      <Text className="text-[11px] text-slate-500">
                        {att.category} • Uploaded by {att.uploadedBy}
                      </Text>
                    </View>
                    <Text className="text-xs font-semibold text-blue-600">Download</Text>
                  </Pressable>
                ))
              )}
            </View>
          </View>
        )}

        {/* WORKFLOW DIAGRAM */}
        {tab === 'workflow' && (
          <WorkflowDiagram
            bundle={bundle}
            onJumpTab={(target) => setTab(target as DetailTab)}
          />
        )}
      </ScrollView>

      <DigitalSignModal
        visible={!!signSlot}
        departmentTitle={signSlot?.departmentTitle || ''}
        ecrNumber={r.ecrNumber}
        onClose={() => setSignSlot(null)}
        onSubmit={handleSign}
      />

      {/* Step 9 Training Participant Picker Modal */}
      <Modal
        visible={traineePickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setTraineePickerOpen(false)}
      >
        <Pressable
          className="items-center justify-center flex-1 p-4 bg-black/40"
          onPress={() => setTraineePickerOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden bg-white border shadow-2xl rounded-2xl border-slate-200"
          >
            <View className="flex-row items-center justify-between px-5 py-3.5 bg-slate-900">
              <View>
                <Text className="text-sm font-bold text-white">Select Trained Employee</Text>
                <Text className="text-[11px] text-slate-400">
                  ECR participants shown first • Emp Code auto-fills
                </Text>
              </View>
              <Pressable
                onPress={() => setTraineePickerOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800"
              >
                <X size={15} color="#CBD5E1" />
              </Pressable>
            </View>

            <View className="p-3.5 border-b border-slate-100 bg-slate-50">
              <View className="flex-row items-center gap-2 bg-white border border-slate-300 rounded-lg px-3 h-[38px]">
                <Search size={14} color="#64748B" />
                <TextInput
                  value={traineeQuery}
                  onChangeText={setTraineeQuery}
                  placeholder="Search by name, employee code, or role..."
                  placeholderTextColor="#94A3B8"
                  className="flex-1 text-xs text-slate-900"
                />
              </View>
            </View>

            <ScrollView style={{ maxHeight: 340 }}>
              {filteredEcrParticipants.length > 0 && (
                <>
                  <View className="px-4 py-1.5 bg-blue-50 border-b border-blue-100">
                    <Text className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                      Participated in this ECR ({filteredEcrParticipants.length})
                    </Text>
                  </View>
                                    {filteredEcrParticipants.map((u) => {
                    const roles = participantRoleMap.get(u.fullName.trim().toLowerCase()) || [];
                    const recorded = isAlreadyRecordedInTraining(u);
                    return (
                      <Pressable
                        key={`p-${u.id}`}
                        disabled={recorded}
                        onPress={() => handleSelectTrainee(u)}
                        className={`flex-row items-center justify-between px-4 py-3 border-b border-slate-100 ${
                          recorded ? 'bg-slate-50/80 opacity-60' : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <View className="flex-1 pr-3">
                          <View className="flex-row flex-wrap items-center gap-1.5">
                            <Text
                              className={`text-xs font-bold ${
                                recorded ? 'text-slate-500' : 'text-slate-900'
                              }`}
                            >
                              {u.fullName}
                            </Text>
                            {recorded && (
                              <View className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200">
                                <Text className="text-[9px] font-bold text-emerald-700">
                                  Already Assigned ✓
                                </Text>
                              </View>
                            )}
                          </View>
                          <Text className="text-[11px] text-slate-500 mt-0.5">
                            Emp #{u.employeeCode || u.username} • {roles.join(', ')}
                          </Text>
                        </View>
                        <View className="px-2 py-1 border rounded bg-slate-100 border-slate-200">
                          <Text className="text-[10px] font-semibold text-slate-600">
                            {recorded ? 'Locked' : u.signatureImage ? 'Sig Ready' : 'No Sig'}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </>
              )}

              {filteredOtherUsers.length > 0 && (
                <>
                  <View className="px-4 py-1.5 bg-slate-100 border-b border-slate-200">
                    <Text className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      Other Active Employees ({filteredOtherUsers.length})
                    </Text>
                  </View>
                  {filteredOtherUsers.map((u) => {
                    const recorded = isAlreadyRecordedInTraining(u);
                    return (
                      <Pressable
                        key={`o-${u.id}`}
                        disabled={recorded}
                        onPress={() => handleSelectTrainee(u)}
                        className={`flex-row items-center justify-between px-4 py-2.5 border-b border-slate-100 ${
                          recorded ? 'bg-slate-50/80 opacity-60' : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <View className="flex-1 pr-3">
                          <View className="flex-row flex-wrap items-center gap-1.5">
                            <Text
                              className={`text-xs font-semibold ${
                                recorded ? 'text-slate-500' : 'text-slate-800'
                              }`}
                            >
                              {u.fullName}
                            </Text>
                            {recorded && (
                              <View className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200">
                                <Text className="text-[9px] font-bold text-emerald-700">
                                  Already Assigned ✓
                                </Text>
                              </View>
                            )}
                          </View>
                          <Text className="text-[11px] text-slate-500">
                            Emp #{u.employeeCode || u.username} • {u.role} • {u.department}
                          </Text>
                        </View>
                        <View className="px-2 py-1 border rounded bg-slate-100 border-slate-200">
                          <Text className="text-[10px] font-semibold text-slate-600">
                            {recorded ? 'Locked' : u.signatureImage ? 'Sig Ready' : 'No Sig'}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </>
              )}

              {filteredEcrParticipants.length === 0 && filteredOtherUsers.length === 0 && (
                <Text className="py-8 text-xs text-center text-slate-400">
                  No matching active employees found.
                </Text>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={showRejectModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRejectModal(false)}
      >
        <View className="items-center justify-center flex-1 p-4 bg-black/60">
          <View className="w-full max-w-md overflow-hidden bg-white border shadow-2xl rounded-2xl border-slate-200">
            <View className="px-5 py-3.5 bg-red-600 flex-row items-center justify-between">
              <Text className="text-sm font-bold text-white">Reject ECR {r.ecrNumber}</Text>
              <Pressable onPress={() => setShowRejectModal(false)}>
                <X size={16} color="#FFFFFF" />
              </Pressable>
            </View>
            <View className="gap-3 p-5">
              <Text className="text-xs text-slate-600">
                Provide a clear technical or commercial reason. The ECR will move to REJECTED so the initiator can revise and resubmit.
              </Text>
              <TextInput
                value={rejectReason}
                onChangeText={setRejectReason}
                multiline
                placeholder="Reason for rejection..."
                placeholderTextColor="#94A3B8"
                className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm min-h-[84px] bg-slate-50"
              />
              <View className="flex-row gap-2.5 mt-1">
                <Pressable
                  onPress={() => setShowRejectModal(false)}
                  className="flex-1 py-2.5 rounded-lg bg-slate-100 border border-slate-200 items-center"
                >
                  <Text className="text-xs font-bold text-slate-700">Cancel</Text>
                </Pressable>
                <Pressable
                  disabled={!rejectReason.trim()}
                  onPress={() => {
                    const reason = rejectReason.trim();
                    setRejectReason('');
                    setShowRejectModal(false);
                    handleTransition('REJECTED', reason);
                  }}
                  className={`flex-1 py-2.5 rounded-lg items-center ${
                    rejectReason.trim() ? 'bg-red-600' : 'bg-slate-300'
                  }`}
                >
                  <Text className="text-xs font-bold text-white">Confirm Reject</Text>
                </Pressable>
              </View>
            </View>
                  </View>
        </View>
      </Modal>
      {/* Section 4 Leader Approve / Reject Pop-up Modal */}
      <Modal
        visible={!!sec4LeaderModal}
        transparent
        animationType="fade"
        onRequestClose={() => !sec4Submitting && setSec4LeaderModal(null)}
      >
        <View className="items-center justify-center flex-1 p-4 bg-black/60">
          <View className="w-full max-w-md overflow-hidden bg-white border shadow-2xl rounded-2xl border-slate-200">
            <View className="flex-row items-center justify-between px-5 py-3.5 bg-slate-900">
              <View className="flex-row items-center gap-2.5">
                <View className="items-center justify-center w-8 h-8 rounded-lg bg-sky-500/20">
                  <ShieldCheck size={17} color="#38BDF8" />
                </View>
                <View>
                  <Text className="text-sm font-bold text-white">
                    Section 4 Feasibility Decision
                  </Text>
                  <Text className="text-[11px] text-slate-300">
                    ECR {r.ecrNumber} •{' '}
                    {sec4LeaderModal === 'ENG_MGR'
                      ? `Engineering Manager (${engLeaderDisplayName})`
                      : `Quality Manager (${qaLeaderDisplayName})`}
                  </Text>
                </View>
              </View>
              <Pressable
                disabled={sec4Submitting}
                onPress={() => setSec4LeaderModal(null)}
                className="p-1.5 rounded-lg bg-slate-800"
              >
                <X size={15} color="#CBD5E1" />
              </Pressable>
            </View>

            <View className="gap-3.5 p-5">
              <View className="items-center justify-center p-3 border bg-slate-50 border-slate-200 rounded-xl">
                {sec4ModalSig ? (
                  <View className="items-center">
                    <Text className="text-[10px] font-bold uppercase tracking-wider text-blue-600 mb-1">
                      Fetched Profile Signature
                    </Text>
                    <Image
                      source={{ uri: sec4ModalSig }}
                      style={{ width: 200, height: 52, resizeMode: 'contain' }}
                    />
                  </View>
                ) : (
                  <Text className="text-[11px] text-slate-400">
                    No saved signature found (signed electronically by {user?.fullName})
                  </Text>
                )}
              </View>

              <View>
                <Text className="text-xs font-semibold text-slate-700 mb-1.5">
                  Review Remarks / Rejection Reason
                </Text>
                <TextInput
                  value={sec4ModalComments}
                  onChangeText={setSec4ModalComments}
                  multiline
                  placeholder="Optional remarks to approve, or mandatory reason to reject & return..."
                  placeholderTextColor="#94A3B8"
                  className="border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 bg-white min-h-[82px]"
                />
              </View>

            

              <View className="flex-row gap-2.5 pt-1">
                <Pressable
                  disabled={sec4Submitting}
                  onPress={handleSec4LeaderReject}
                  className={`flex-1 py-2.5 rounded-xl border items-center ${
                    sec4ModalComments.trim()
                      ? 'bg-red-50 border-red-300'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      sec4ModalComments.trim() ? 'text-red-700' : 'text-slate-400'
                    }`}
                  >
                    {sec4Submitting ? 'Sending...' : 'Reject & Return'}
                  </Text>
                </Pressable>
                <Pressable
                  disabled={sec4Submitting}
                  onPress={handleSec4LeaderApprove}
                  className="items-center flex-1 py-2.5 bg-blue-600 rounded-xl"
                >
                  <Text className="text-xs font-bold text-white">
                    {sec4Submitting ? 'Signing...' : 'Approve & Sign'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <EcrFormPreviewModal
        visible={previewOpen}
        bundle={bundle}
        users={users}
        onClose={() => setPreviewOpen(false)}
        onDownloadPdf={handleGeneratePdf}
      />
    </View>
  );
}