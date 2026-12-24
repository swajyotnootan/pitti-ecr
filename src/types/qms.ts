export type UserRole =
  | 'MARKETING'
  | 'QUALITY'
  | 'HOD_QA'
  | 'ENGINEERING'
  | 'ENGINEERING_MGR'
  | 'PLANT_HEAD'
  | 'PRODUCTION'
  | 'PURCHASE'
  | 'HSE'
  | 'GM'
  | 'SALES'
  | 'ADMIN'
  | (string & {});

export interface RoleDefinition {
  role: string;
  label: string;
  canInitiateEcr: boolean;
  canViewObsoleteDrawings: boolean;
  canCloseEcr: boolean;
  canManageUsers: boolean;
  canRejectOrReturnEcr: boolean;
}

export type EcrStatus =
  | 'DRAFT'
  | 'FEASIBILITY_REVIEW'
  | 'PENDING_APPROVAL'
  | 'IMPLEMENTATION'
  | 'TRAINING'
  | 'CLOSED'
  | 'REJECTED';

export interface UserSummary {
  id: number;
  username: string;
  fullName: string;
  employeeCode: string;
  email: string;
  role: UserRole;
  department: string;
  plantCode: string;
  active?: boolean;
  hasSignature?: boolean;
  hasProfileImage?: boolean;
  profileImage?: string;
  signatureImage?: string;
}

export interface RoleResponsibility {
  stage: string;
  action: string;
  allowedRoles: UserRole[];
  ruleRef: string;
}

export interface Plant {
  id: number;
  code: string;
  name: string;
  location: string;
  active?: boolean;
}


export interface Customer {
  id: number;
  code: string;
  name: string;
  contactEmail: string;
  portalName: string;
  active?: boolean;
}

export interface RoleDefinition {
  role: string;
  label: string;
  canInitiateEcr: boolean;
  canViewObsoleteDrawings: boolean;
  canCloseEcr: boolean;
  canManageUsers: boolean;
  canRejectOrReturnEcr: boolean;
  active?: boolean;
}

export interface Customer {
  id: number;
  code: string;
  name: string;
  contactEmail: string;
  portalName: string;
}

export interface PartMaster {
  id: number;
  partNumber?: string;
  drawingNumber: string;
  partName: string;
  customerId?: number;
  plantId?: number;
  currentRevision: string;
  developingPart: boolean;
}

export interface ChangeTypeMaster {
  id: number;
  code: string;
  name: string;
  core: boolean;
  displayOrder: number;
}

export interface ChecklistCustomCatalog {
  id: number;
  sectionCode: string;
  label: string;
  createdBy: string;
}

export interface EcrRecord {
  id: number;
  ecrNumber: string;
  formatNo: string;
  formatRev: string;
  issueDate: string;
  targetImplementationDate?: string;
  actualImplementationDate?: string;
  closeDate?: string;
  status: EcrStatus;
  changeSource: 'CUSTOMER' | 'INTERNAL';
  intakeChannel: string;
  newDevelopingPart: boolean;
  retrospectiveWarning: boolean;
  plantId?: number;
  plantCode: string;
  customerId?: number;
  customerName?: string;
  partId?: number;
  partNumber?: string;
  drawingNumber?: string;
  partName: string;
  originatorId?: number;
  originatorName: string;
  originatorRole?: UserRole;           // ← new: for D4 segregation
  referenceText?: string;
  originalLanguage?: string;
  originalDescription?: string;
  changeDescription: string;
  changeReason?: string;
  effectProductInField: boolean;
  effectProductInInventory: boolean;
  effectFixtureToolsGauges: boolean;
  effectDocumentation: boolean;
  effectOthers?: string;
  costApplicable: boolean;
  costProdRework: number;
  costProdScrap: number;
  costRawMatlScrap: number;
  costRevisedTooling: number;
  costRecertification: number;
  costOther: number;
  totalCostInr: number;
  engineeringAlertGenerated: boolean;
  customerApprovalRequired: boolean;
  feasibilityDate?: string;
  feasibilityComments?: string;
  leaderEngMgrName?: string;
  leaderEngMgrSignedAt?: string;
  leaderEngSignatureImage?: string;    // ← new: ECR leader signature
  leaderQaMgrName?: string;
  leaderQaMgrSignedAt?: string;
  leaderQaSignatureImage?: string;     // ← new
  leaderCustomerName?: string;
  leaderOthersName?: string;
  materialDisposition: 'QUARANTINED' | 'USE_AS_IS' | 'REWORK' | 'SCRAP' | 'OTHER' | 'NA';
  dispositionOtherText?: string;
  cutoffPelPartSrNo?: string;
  cutoffDate?: string;
  affectedWipQty?: number;
  affectedFgQty?: number;
  trainingApplicable: boolean;
  trainerName?: string;
  closedByName?: string;
  closedByRole?: string;
  closureSignatureImage?: string;      // ← new: closure signature
  recordIntegrityHash?: string;
}

export interface ChecklistItem {
  id: number;
  ecrId: number;
  sectionCode: string;
  sectionTitle: string;
  itemOrder: number;
  itemLabel: string;
  otherRow: boolean;
  applicability: 'APPLICABLE' | 'NA';
  championName?: string;
  targetDate?: string;
  initials?: string;
  implementationDate?: string;
  comments?: string;
  signatureImage?: string;            // ← new (optional handwritten initials image)
}

export interface SecondaryComplianceDoc {
  id: number;
  ecrId: number;
  docCode: string;
  docLabel: string;
  applicable: boolean;
  fileName?: string;
  notes?: string;
  uploadedBy?: string;
  uploadedAt?: string;
}

export interface EcrApproval {
  id: number;
  ecrId: number;
  displayOrder: number;
  departmentTitle: string;
  requiredFlag: boolean;
  status: 'PENDING' | 'APPROVED' | 'NOT_APPLICABLE' | 'REJECTED';
  approverName?: string;
  signatureHash?: string;
  signatureImage?: string;            // ← new: captured signature for the slot
  signedAt?: string;
  comments?: string;
}

export interface ApprovalAuditLog {
  id: number;
  ecrId: number;
  ecrNumber: string;
  actionType: string;
  actorName: string;
  actorRole: string;
  snapshotHash: string;
  signatureHash: string;
  notes?: string;
  createdAt: string;
}

export interface TrainingSignoff {
  id: number;
  ecrId: number;
  employeeCode: string;
  employeeName: string;
  operationName?: string;
  trainingDate: string;
  signedFlag: boolean;
  signatureHash?: string;
  signatureImage?: string;            // ← new: operator signature
  trainerName?: string;               // ← new
  remarks?: string;
}

export interface EffectivenessCheck {
  id: number;
  ecrId: number;
  dueDate: string;
  checkedDate?: string;
  checkedBy?: string;
  result: 'PENDING' | 'EFFECTIVE' | 'NOT_EFFECTIVE';
  observations?: string;
  reopenedFlag: boolean;
}

export interface ControlledDrawing {
  id: number;
  drawingNumber: string;
  partNumber?: string;
  partName: string;
  revisionNo: string;
  status: 'ACTIVE' | 'OBSOLETE' | 'PROPOSED';
  fileName: string;
  sourceType?: 'UPLOADED' | 'GENERATED';
  illustrativeSvg?: string;
  dimensionsJson?: string;
  contentType?: string;               // ← new
  fileSize?: number;                  // ← new
  changeSummary?: string;
  ecrId?: number;
  uploadedBy: string;
  uploadedAt: string;
}

export type HighlightKind = 'CHANGED' | 'ADDED' | 'REMOVED';
export type HighlightShape = 'BOX' | 'CIRCLE' | 'TEXT';

export interface DrawingHighlightAnnotation {
  id: string;
  kind: HighlightKind;
  shape?: HighlightShape;
  /** Normalized [0..1] bounding box coordinates relative to drawing canvas */
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  oldValue?: string;
  newValue?: string;
  source?: 'AUTO' | 'MANUAL';
}

export interface DrawingComparison {
  id: number;
  ecrId: number;
  drawingNumber: string;
  partName: string;
  oldRevision: string;
  newRevision: string;
  highlightSummary: string;
  oldCalloutNotes?: string;
  newCalloutNotes?: string;
  oldRevisionImageUrl?: string;
  newRevisionImageUrl?: string;
  combinedComparisonImageUrl?: string;
  annotationsJson?: string;
  validationStatus?: 'PENDING_REVIEW' | 'ENGINEERING_VALIDATED' | string;
  validatedBy?: string;
  validatedAt?: string;
  createdBy: string;
  createdAt?: string;
}

export interface EcrAttachment {
  id: number;
  ecrId: number;
  category: string;
  fileName: string;
  contentType?: string;
  fileSize: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface EngineeringAlertLog {
  id: number;
  ecrId?: number;
  drawingNumber: string;
  revisionNo: string;
  recipients: string;
  subject: string;
  bodySummary?: string;
  sentBy: string;
  sentAt: string;
}

export interface EcrDetailBundle {
  record: EcrRecord;
  changeTypeIds: number[];
  changeTypeNames: string[];
  checklist: ChecklistItem[];
  complianceDocs: SecondaryComplianceDoc[];
  approvals: EcrApproval[];
  auditLogs: ApprovalAuditLog[];
  trainingSignoffs: TrainingSignoff[];
  effectivenessCheck?: EffectivenessCheck | null;
  comparisons: DrawingComparison[];
  drawings: ControlledDrawing[];
  attachments: EcrAttachment[];
  alerts: EngineeringAlertLog[];
}

export interface SkillMatrixRecord {
  id: number;
  employeeCode: string;
  employeeName: string;
  operationName: string;
  plantCode: string;
  lastEcrNumber?: string;
  competencyLevel: string;
  trainedDate: string;
  trainerName?: string;
}

export interface DashboardKpis {
  totalEcrs: number;
  openEcrs: number;
  closedEcrs: number;
  overdueSlaEcrs: number;
  customerDrivenCount: number;
  internalCount: number;
  customerSharePercent: number;
  avgCycleDays: number;
  slaTargetDays: number;
  onTimeClosedCount: number;
  onTimePercent: number;
  totalCostInr: number;
  pendingEffectivenessChecks: number;
  departmentProgress: {
    department: string;
    applicableCount: number;
    completedCount: number;
  }[];
}


export interface PendingLeaderTask {
  ecrId: number;
  ecrNumber: string;
  partName: string;
  plantCode: string;
  leaderType: 'ENG_MGR' | 'QA_MGR';
  roleLabel: string;
}

export interface PendingApprovalTask {
  approvalId: number;
  ecrId: number;
  ecrNumber: string;
  partName: string;
  plantCode: string;
  departmentTitle: string;
}

export interface PendingChecklistTask {
  itemId: number;
  ecrId: number;
  ecrNumber: string;
  partName: string;
  plantCode: string;
  sectionTitle: string;
  itemLabel: string;
  targetDate?: string;
}

export interface PendingTrainingTask {
  signoffId: number;
  ecrId: number;
  ecrNumber: string;
  partName: string;
  plantCode: string;
  employeeCode: string;
  employeeName: string;
  trainerName?: string;
  trainingDate?: string;
  remarks?: string;
}

export interface MyPendingTasksResponse {
  leaderReviews: PendingLeaderTask[];
  approvals: PendingApprovalTask[];
  checklistTasks: PendingChecklistTask[];
  trainingSignoffs: PendingTrainingTask[];
}