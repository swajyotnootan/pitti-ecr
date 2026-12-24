import { apiRequest, API_BASE_URL } from './apiClient';
import {
  ChecklistCustomCatalog,
  ChecklistItem,
  ChangeTypeMaster,
  ControlledDrawing,
  Customer,
  DashboardKpis,
  DrawingComparison,
  EcrApproval,
  EcrAttachment,
  EcrDetailBundle,
  EcrRecord,
  EcrStatus,
  EffectivenessCheck,
  EngineeringAlertLog,
  PartMaster,
  Plant,
  RoleResponsibility,
  SecondaryComplianceDoc,
  SkillMatrixRecord,
  TrainingSignoff,
  UserRole,
  UserSummary,
  RoleDefinition,
  MyPendingTasksResponse,
} from '@/types/qms';

const plantListeners = new Set<() => void>();

function notifyPlantsChanged() {
  plantListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export function onPlantsChanged(listener: () => void): () => void {
  plantListeners.add(listener);
  return () => {
    plantListeners.delete(listener);
  };
}

export const qmsApi = {
    login: (username: string, password: string) =>
    apiRequest<{ token: string; user: UserSummary }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  listLoginDirectory: () =>
    apiRequest<{ username: string; fullName: string; role: string; department: string; plantCode: string }[]>(
      '/auth/login-directory'
    ),
  listUsers: () => apiRequest<UserSummary[]>('/auth/users'),
  listAllUsers: () => apiRequest<UserSummary[]>('/auth/users/all'),
  createUser: (payload: {
    username: string;
    fullName: string;
    employeeCode?: string;
    email: string;
    password: string;
    signaturePin?: string;
    profileImage?: string;
    signatureImage?: string;
    role: UserRole;
    department: string;
    plantCode?: string;
  }) =>
    apiRequest<UserSummary>('/auth/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
 updateUser: (
    id: number,
    payload: {
      fullName?: string;
      employeeCode?: string;
      email?: string;
      role?: UserRole;
      department?: string;
      plantCode?: string;
      active?: boolean;
      newPassword?: string;
      newSignaturePin?: string;
      profileImage?: string;
      signatureImage?: string;
      clearProfileImage?: boolean;
      clearSignatureImage?: boolean;
    }
  ) =>
    apiRequest<UserSummary>(`/auth/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

     deleteUser: (id: number) =>
    apiRequest<{ id: number; permanentlyDeleted: boolean; message: string }>(`/auth/users/${id}`, {
      method: 'DELETE',
    }),
      getMyProfile: () => apiRequest<UserSummary>('/auth/me/profile'),


       updateMyProfile: (payload: {
    fullName?: string;
    employeeCode?: string;
    email?: string;
    department?: string;
    plantCode?: string;
    newPassword?: string;
    newSignaturePin?: string;
    profileImage?: string;
    signatureImage?: string;
    clearProfileImage?: boolean;
    clearSignatureImage?: boolean;
  }) =>
    apiRequest<UserSummary>('/auth/me/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),


    getMySignature: () =>
    apiRequest<{ hasSignature: boolean; signatureImage?: string }>('/auth/me/signature'),

  saveMySignature: (signatureImage: string) =>
    apiRequest<{ hasSignature: boolean; signatureImage?: string }>('/auth/me/signature', {
      method: 'POST',
      body: JSON.stringify({ signatureImage }),
    }),


  deleteMySignature: () =>
    apiRequest<{ hasSignature: boolean; signatureImage?: string }>('/auth/me/signature', {
      method: 'DELETE',
    }),

  deleteMyProfileImage: () =>
    apiRequest<void>('/auth/me/profile-image', { method: 'DELETE' }),

  deleteUserSignature: (id: number) =>
    apiRequest<{ hasSignature: boolean; signatureImage?: string }>(`/auth/users/${id}/signature`, {
      method: 'DELETE',
    }),

  deleteUserProfileImage: (id: number) =>
    apiRequest<void>(`/auth/users/${id}/profile-image`, { method: 'DELETE' }),

  getRoleMatrix: () => apiRequest<RoleResponsibility[]>('/auth/role-matrix'),


  createPlant: async (payload: { code: string; name: string; location?: string }) => {
    const res = await apiRequest<Plant>('/master/plants', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    notifyPlantsChanged();
    return res;
  },

  listRoles: () => apiRequest<RoleDefinition[]>('/auth/roles'),

  createRole: (payload: {
    code: string;
    label?: string;
    canInitiateEcr?: boolean;
    canViewObsoleteDrawings?: boolean;
    canCloseEcr?: boolean;
    canManageUsers?: boolean;
    canRejectOrReturnEcr?: boolean;
  }) =>
    apiRequest<RoleDefinition>('/auth/roles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),



  updatePlant: async (id: number, payload: { name: string; location?: string }) => {
    const res = await apiRequest<Plant>(`/master/plants/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    notifyPlantsChanged();
    return res;
  },

  deletePlant: async (id: number) => {
    await apiRequest<void>(`/master/plants/${id}`, { method: 'DELETE' });
    notifyPlantsChanged();
  },

  updateRole: (
    code: string,
    payload: {
      label?: string;
      canInitiateEcr: boolean;
      canViewObsoleteDrawings: boolean;
      canCloseEcr: boolean;
      canManageUsers: boolean;
      canRejectOrReturnEcr: boolean;
    }
  ) =>
    apiRequest<RoleDefinition>(`/auth/roles/${encodeURIComponent(code)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteRole: (code: string) =>
    apiRequest<void>(`/auth/roles/${encodeURIComponent(code)}`, { method: 'DELETE' }),



    listAllPlants: () => apiRequest<Plant[]>('/master/plants/all'),

  setPlantStatus: async (id: number, active: boolean) => {
    const res = await apiRequest<Plant>(`/master/plants/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    });
    notifyPlantsChanged();
    return res;
  },

  listAllRoles: () => apiRequest<RoleDefinition[]>('/auth/roles/all'),

  setRoleStatus: (code: string, active: boolean) =>
    apiRequest<RoleDefinition>(`/auth/roles/${encodeURIComponent(code)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),
    
  getKpis: (plantCode?: string) =>
    apiRequest<DashboardKpis>(
      `/analytics/kpis${plantCode ? `?plantCode=${encodeURIComponent(plantCode)}` : ''}`
    ),

  listPlants: () => apiRequest<Plant[]>('/master/plants'),
  searchCustomers: (q = '') =>
    apiRequest<Customer[]>(`/master/customers?q=${encodeURIComponent(q)}`),


    listAllCustomers: () => apiRequest<Customer[]>('/master/customers/all'),
  createCustomer: (payload: { code?: string; name: string; contactEmail?: string; portalName?: string }) =>
    apiRequest<Customer>('/master/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCustomer: (id: number, payload: { name: string; contactEmail?: string; portalName?: string }) =>
    apiRequest<Customer>(`/master/customers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  setCustomerStatus: (id: number, active: boolean) =>
    apiRequest<Customer>(`/master/customers/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),


      getNextEcrNumber: (issueDate?: string) =>
    apiRequest<string>(
      `/ecrs/next-number${issueDate ? `?issueDate=${encodeURIComponent(issueDate)}` : ''}`
    ),
    
  searchParts: (q = '') =>
    apiRequest<PartMaster[]>(`/master/parts?q=${encodeURIComponent(q)}`),
  createPart: (payload: {
    partNumber?: string;
    drawingNumber: string;
    partName: string;
    customerId?: number;
    plantId?: number;
    currentRevision?: string;
    developingPart: boolean;
  }) =>
    apiRequest<PartMaster>('/master/parts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listChangeTypes: () => apiRequest<ChangeTypeMaster[]>('/master/change-types'),
  addChangeType: (name: string) =>
    apiRequest<ChangeTypeMaster>('/master/change-types', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  listCustomChecklistOptions: (sectionCode?: string) =>
    apiRequest<ChecklistCustomCatalog[]>(
      `/master/checklist-custom-options${sectionCode ? `?sectionCode=${encodeURIComponent(sectionCode)}` : ''}`
    ),
  listSkillMatrix: (plantCode?: string) =>
    apiRequest<SkillMatrixRecord[]>(
      `/master/skill-matrix${plantCode ? `?plantCode=${encodeURIComponent(plantCode)}` : ''}`
    ),

  listEcrs: (filters: { status?: string; plantCode?: string; source?: string; q?: string } = {}) => {
    const params = new URLSearchParams();
    if (filters.status) params.append('status', filters.status);
    if (filters.plantCode) params.append('plantCode', filters.plantCode);
    if (filters.source) params.append('source', filters.source);
    if (filters.q) params.append('q', filters.q);
    const qs = params.toString();
    return apiRequest<EcrRecord[]>(`/ecrs${qs ? `?${qs}` : ''}`);
  },
  getEcrBundle: (id: number) => apiRequest<EcrDetailBundle>(`/ecrs/${id}`),
  createEcr: (payload: Record<string, unknown>) =>
    apiRequest<EcrDetailBundle>('/ecrs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateEcr: (id: number, payload: Record<string, unknown>) =>
    apiRequest<EcrDetailBundle>(`/ecrs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  transitionEcr: (
    id: number,
    payload: {
      targetStatus: EcrStatus;
      actualImplementationDate?: string;
      closeDate?: string;
      comments?: string;
    }
  ) =>
    apiRequest<EcrDetailBundle>(`/ecrs/${id}/transition`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  signFeasibilityLeader: (ecrId: number, leaderType: 'ENG_MGR' | 'QA_MGR') =>
    apiRequest<EcrDetailBundle>(`/ecrs/${ecrId}/sign-leader?leaderType=${leaderType}`, {
      method: 'POST',
    }),

  updateChecklistItem: (
    ecrId: number,
    itemId: number,
    payload: {
      applicability: 'APPLICABLE' | 'NA';
      itemLabel?: string;
      championName?: string;
      targetDate?: string;
      initials?: string;
      implementationDate?: string;
      comments?: string;
    }
  ) =>
    apiRequest<ChecklistItem>(`/ecrs/${ecrId}/checklist/items/${itemId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  toggleChecklistSection: (ecrId: number, sectionCode: string, applicability: 'APPLICABLE' | 'NA') =>
    apiRequest<ChecklistItem[]>(`/ecrs/${ecrId}/checklist/section`, {
      method: 'PATCH',
      body: JSON.stringify({ sectionCode, applicability }),
    }),
  updateComplianceDoc: (
    ecrId: number,
    docId: number,
    payload: { applicable: boolean; notes?: string; fileName?: string }
  ) =>
    apiRequest<SecondaryComplianceDoc>(`/ecrs/${ecrId}/checklist/compliance-docs/${docId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  toggleApprovalRequired: (ecrId: number, approvalId: number, required: boolean) =>
    apiRequest<EcrApproval>(`/ecrs/${ecrId}/approvals/${approvalId}/required`, {
      method: 'PATCH',
      body: JSON.stringify({ required }),
    }),
  signApproval: (
    ecrId: number,
    approvalId: number,
    payload: {
      decision: 'APPROVED' | 'REJECTED' | 'NOT_APPLICABLE';
      pinOrPassword?: string;
      comments?: string;
      ecrNumber: string;
      recordSnapshot: string;
    }
  ) =>
    apiRequest<EcrApproval>(`/ecrs/${ecrId}/approvals/${approvalId}/sign`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  addTrainingSignoff: (ecrId: number, payload: Record<string, unknown>) =>
    apiRequest<TrainingSignoff>(`/ecrs/${ecrId}/training`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  recordEffectiveness: (
    ecrId: number,
    payload: { result: 'EFFECTIVE' | 'NOT_EFFECTIVE'; observations: string; reopenEcr: boolean }
  ) =>
    apiRequest<EffectivenessCheck>(`/ecrs/${ecrId}/effectiveness`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listEffectivenessChecks: () => apiRequest<EffectivenessCheck[]>('/effectiveness-checks'),

  listDrawings: (drawingNumber?: string) =>
    apiRequest<ControlledDrawing[]>(
      `/drawings${drawingNumber ? `?drawingNumber=${encodeURIComponent(drawingNumber)}` : ''}`
    ),
      listDrawingsForEcr: (ecrId: number) =>
    apiRequest<ControlledDrawing[]>(`/ecrs/${ecrId}/drawings`),
  listAlerts: (ecrId?: number) =>
    apiRequest<EngineeringAlertLog[]>(
      `/alerts${ecrId != null ? `?ecrId=${ecrId}` : ''}`
    ),
  publishDrawing: (body: FormData) =>
    apiRequest<ControlledDrawing>('/drawings/publish', { method: 'POST', body }),
    saveComparison: (
    ecrId: number,
    payload: {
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
    }
  ) =>
    apiRequest<DrawingComparison>(`/ecrs/${ecrId}/comparisons`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateComparison: (
    ecrId: number,
    comparisonId: number,
    payload: {
      highlightSummary?: string;
      oldCalloutNotes?: string;
      newCalloutNotes?: string;
      oldRevisionImageUrl?: string;
      newRevisionImageUrl?: string;
      combinedComparisonImageUrl?: string;
      annotationsJson?: string;
    }
  ) =>
    apiRequest<DrawingComparison>(`/ecrs/${ecrId}/comparisons/${comparisonId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  validateComparison: (
    ecrId: number,
    comparisonId: number,
    payload?: { highlightSummary?: string; newCalloutNotes?: string }
  ) =>
    apiRequest<DrawingComparison>(`/ecrs/${ecrId}/comparisons/${comparisonId}/validate`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),
  uploadAttachment: (ecrId: number, category: string, formData: FormData) =>
    apiRequest<EcrAttachment>(`/ecrs/${ecrId}/attachments?category=${encodeURIComponent(category)}`, {
      method: 'POST',
      body: formData,
    }),
  uploadEcrDrawing: (ecrId: number, formData: FormData, revisionNo?: string) =>
    apiRequest<ControlledDrawing>(
      `/ecrs/${ecrId}/drawings${revisionNo ? `?revisionNo=${encodeURIComponent(revisionNo)}` : ''}`,
      { method: 'POST', body: formData }
    ),
  attachmentDownloadUrl: (attachmentId: number) =>
    `${API_BASE_URL}/attachments/${attachmentId}/download`,
  generateSchematic: (
    ecrId: number,
    payload: { dimensionsJson: string; svg: string }
  ) =>
    apiRequest<ControlledDrawing>(`/ecrs/${ecrId}/schematics`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  drawingFileUrl: (drawingId: number) => `${API_BASE_URL}/drawings/${drawingId}/file`,
  

  listNotifications: () =>
    apiRequest<{ id: number; title: string; message: string; type: string; referenceId?: number; readFlag: boolean; createdAt: string }[]>('/notifications'),

  markNotificationRead: (id: number) =>
    apiRequest<void>(`/notifications/${id}/read`, { method: 'POST' }),

  markAllNotificationsRead: () =>
    apiRequest<void>('/notifications/read-all', { method: 'POST' }),

  
      listForumGroups: () =>
    apiRequest<{
      id: number;
      name: string;
      description: string;
      ecrId?: number;
      ecrNumber?: string;
      status?: string;
      plantCode?: string;
      systemGenerated: boolean;
      memberCount: number;
      lastMessageAt?: string;
      members?: {
        id: number;
        fullName: string;
        role: string;
        department: string;
        profileImage?: string;
        ecrRoles: string[];
      }[];
      
    }[]>('/forum/groups'),

  getForumGroupForEcr: (ecrId: number) =>
    apiRequest<{
      id: number;
      name: string;
      description: string;
      ecrId?: number;
      ecrNumber?: string;
      status?: string;
      plantCode?: string;
      systemGenerated: boolean;
      memberCount: number;
      lastMessageAt?: string;
      members?: {
        id: number;
        fullName: string;
        role: string;
        department: string;
        profileImage?: string;
        ecrRoles: string[];
      }[];
    }>(`/forum/ecrs/${ecrId}/group`),

  listForumMessages: (groupId: number) =>
    apiRequest<{
      id: number;
      groupId: number;
      senderId: number;
      senderName: string;
      senderRole: string;
      senderProfileImage?: string;
      content: string;
      mediaType: 'TEXT' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';
      mediaFileName?: string;
      mediaContentType?: string;
      mediaSize?: number;
      hasMedia: boolean;
      replyToSender?: string;
      replyToPreview?: string;
      createdAt: string;
      reactions?: { emoji: string; count: number; reactedByMe: boolean }[];
    }[]>(`/forum/groups/${groupId}/messages`),

  sendForumMessage: (
    groupId: number,
    content: string,
    replyToSender?: string,
    replyToPreview?: string
  ) =>
    apiRequest<{
      id: number;
      groupId: number;
      senderId: number;
      senderName: string;
      senderRole: string;
      senderProfileImage?: string;
      content: string;
      mediaType: 'TEXT' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';
      mediaFileName?: string;
      mediaContentType?: string;
      mediaSize?: number;
      hasMedia: boolean;
      replyToSender?: string;
      replyToPreview?: string;
      createdAt: string;
      reactions?: { emoji: string; count: number; reactedByMe: boolean }[];
    }>(`/forum/groups/${groupId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, replyToSender, replyToPreview }),
    }),

  sendForumMedia: (groupId: number, formData: FormData) =>
    apiRequest<{
      id: number;
      groupId: number;
      senderId: number;
      senderName: string;
      senderRole: string;
      senderProfileImage?: string;
      content: string;
      mediaType: 'TEXT' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';
      mediaFileName?: string;
      mediaContentType?: string;
      mediaSize?: number;
      hasMedia: boolean;
      replyToSender?: string;
      replyToPreview?: string;
      createdAt: string;
      reactions?: { emoji: string; count: number; reactedByMe: boolean }[];
    }>(`/forum/groups/${groupId}/media`, {
      method: 'POST',
      body: formData,
    }),

      reactForumMessage: (messageId: number, emoji: string) =>
    apiRequest<{
      id: number;
      groupId: number;
      senderId: number;
      senderName: string;
      senderRole: string;
      senderProfileImage?: string;
      content: string;
      mediaType: 'TEXT' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';
      mediaFileName?: string;
      mediaContentType?: string;
      mediaSize?: number;
      hasMedia: boolean;
      replyToSender?: string;
      replyToPreview?: string;
      reactions?: { emoji: string; count: number; reactedByMe: boolean }[];
      createdAt: string;
    }>(`/forum/messages/${messageId}/react`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    }),

      editForumMessage: (messageId: number, content: string) =>
    apiRequest<any>(`/forum/messages/${messageId}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),

  deleteForumMessage: (messageId: number) =>
    apiRequest<any>(`/forum/messages/${messageId}`, {
      method: 'DELETE',
    }),

  forumMediaUrl: (messageId: number) => `${API_BASE_URL}/forum/messages/${messageId}/media`,


  getEcrReportPdfUrl: (ecrId: number) => `${API_BASE_URL}/reports/ecr/${ecrId}/pdf`,
  getQmsSummaryPdfUrl: (plantCode?: string) =>
    `${API_BASE_URL}/reports/qms-summary/pdf${plantCode ? `?plantCode=${encodeURIComponent(plantCode)}` : ''}`,


    getMyTasks: (plantCode?: string) =>
    apiRequest<MyPendingTasksResponse>(
      `/ecrs/my-tasks${plantCode ? `?plantCode=${encodeURIComponent(plantCode)}` : ''}`
    ),

  completeChecklistItem: (
    ecrId: number,
    itemId: number,
    payload: { implementationDate?: string; comments?: string } = {}
  ) =>
    apiRequest<ChecklistItem>(`/ecrs/${ecrId}/checklist/items/${itemId}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  signTrainingSignoff: (
    ecrId: number,
    signoffId: number,
    payload: { trainingDate?: string; remarks?: string } = {}
  ) =>
    apiRequest<TrainingSignoff>(`/ecrs/${ecrId}/training/${signoffId}/sign`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
