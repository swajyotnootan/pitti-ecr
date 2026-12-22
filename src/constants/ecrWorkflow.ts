import { EcrStatus, UserRole } from '@/types/qms';

export const STAGE_WHO_DOES_WHAT: Record<EcrStatus, string> = {
  DRAFT: 'Initiator (Marketing or Quality) prepares ECR details and submits to Feasibility Review.',
  FEASIBILITY_REVIEW: 'Engineering & QA Managers review technical feasibility, cost impact (INR), and route for Cross-Functional Approvals.',
  PENDING_APPROVAL: 'Assigned Department Managers (GM / Quality Mgr / Eng Mgr / Sales / Purchase) must digitally Approve or Reject their slot.',
  IMPLEMENTATION: '6 Department Champions (HSE, Engineering, Machine Setter, Production, Quality, Purchase) execute checklist items & cut-off plan.',
  TRAINING: 'Trainer records affected operator training signoffs (syncing Skill Matrix); Plant Head / HOD QA performs formal Closure.',
  CLOSED: 'Record is formally closed & locked by SHA-256 hash. 6-month Effectiveness Check is scheduled.',
  REJECTED: 'Rejected during review/approval. Marketing or Quality must revise details and resubmit to Feasibility.',
};

export const TRANSITION_PERMISSIONS: Record<EcrStatus, UserRole[]> = {
  DRAFT: ['MARKETING', 'QUALITY', 'HOD_QA', 'ADMIN'],
  FEASIBILITY_REVIEW: ['ENGINEERING_MGR', 'HOD_QA', 'ADMIN'],
  PENDING_APPROVAL: ['ENGINEERING_MGR', 'HOD_QA', 'PLANT_HEAD', 'GM', 'ADMIN'],
  IMPLEMENTATION: ['ENGINEERING_MGR', 'HOD_QA', 'PRODUCTION', 'ADMIN'],
  TRAINING: ['PLANT_HEAD', 'HOD_QA', 'ADMIN'],
  CLOSED: [],
  REJECTED: ['MARKETING', 'QUALITY', 'HOD_QA', 'ADMIN'],
};