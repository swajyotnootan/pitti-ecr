import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {
  ArrowDown,
  Camera,
  CheckCircle2,
  ChevronDown,
  Eye,
  Lock,
  Pencil,
  PenTool,
  Plus,
  Power,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  UserCheck,
  UserCircle2,
  Users,
  X,
} from 'lucide-react-native';
import { Plant, RoleDefinition, RoleResponsibility, UserRole, UserSummary } from '@/types/qms';
import { qmsApi } from '@/services/qmsApi';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { AnimatedCard } from '@/components/ui/AnimatedCard';

const ALL_ROLES: UserRole[] = [
  'MARKETING',
  'QUALITY',
  'HOD_QA',
  'ENGINEERING',
  'ENGINEERING_MGR',
  'PLANT_HEAD',
  'PRODUCTION',
  'PURCHASE',
  'HSE',
  'GM',
  'SALES',
  'ADMIN',
];

const PLACEHOLDER_COLOR = '#94A3B8';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(blob);
  });
}

async function pickImageAsDataUrl(maxBytes = 1_500_000): Promise<string | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: ['image/png', 'image/jpeg', 'image/webp'],
    copyToCacheDirectory: true,
  });
  if (picked.canceled || !picked.assets?.length) return null;

  const asset = picked.assets[0];
  if (Platform.OS === 'web' && (asset as any).file) {
    const file: File = (asset as any).file;
    if (file.size > maxBytes) {
      throw new Error('Image is too large (max 1.5 MB)');
    }
    return blobToDataUrl(file);
  }

  const resp = await fetch(asset.uri);
  const blob = await resp.blob();
  if (blob.size > maxBytes) {
    throw new Error('Image is too large (max 1.5 MB)');
  }
  return blobToDataUrl(blob);
}

function getInitials(name?: string) {
  if (!name) return 'U';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

interface IconTooltipButtonProps {
  tooltip: string;
  onPress: (e: any) => void;
  className: string;
  placement?: 'top' | 'bottom';
  onHoverChange?: (hovered: boolean) => void;
  children: React.ReactNode;
}

function IconTooltipButton({
  tooltip,
  onPress,
  className,
  placement = 'top',
  onHoverChange,
  children,
}: IconTooltipButtonProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <View className="relative items-center justify-center" style={{ zIndex: hovered ? 60 : 1 }}>
      <Pressable
        accessibilityLabel={tooltip}
        onPress={(e: any) => {
          e?.stopPropagation?.();
          onPress(e);
        }}
        onHoverIn={() => {
          setHovered(true);
          onHoverChange?.(true);
        }}
        onHoverOut={() => {
          setHovered(false);
          onHoverChange?.(false);
        }}
        className={`w-8 h-8 rounded-lg items-center justify-center ${className}`}
      >
        {children}
      </Pressable>

      {hovered && (
        <View
          pointerEvents="none"
          className={`absolute right-0 px-2.5 py-1 rounded-md bg-slate-900 shadow-lg ${
            placement === 'bottom' ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
          }`}
          style={{ zIndex: 100 }}
        >
          <Text className="text-[10px] font-semibold text-white whitespace-nowrap" numberOfLines={1}>
            {tooltip}
          </Text>
        </View>
      )}
    </View>
  );
}

export function UsersScreen() {
  const auth = useAuth();
  const { canManageUsers, user: currentUser } = auth;
  const { showToast } = useToast();

  const [tab, setTab] = useState<'directory' | 'matrix'>('directory');
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [matrix, setMatrix] = useState<RoleResponsibility[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [hoveredRowId, setHoveredRowId] = useState<number | null>(null);

  // Unified Add / View / Edit User Profile Modal
  const [userModalMode, setUserModalMode] = useState<'closed' | 'add' | 'view' | 'edit'>('closed');
  const [selectedUser, setSelectedUser] = useState<UserSummary | null>(null);

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [empCode, setEmpCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('Pitti@2026');
  const [pin, setPin] = useState('1234');
  const [role, setRole] = useState<UserRole>('QUALITY');
  const [department, setDepartment] = useState('Quality Assurance');
  const [plantCode, setPlantCode] = useState('KOTHUR');
  const [active, setActive] = useState(true);

  const [profileImage, setProfileImage] = useState('');
  const [signatureImage, setSignatureImage] = useState('');
  const [clearProfileImage, setClearProfileImage] = useState(false);
  const [clearSignatureImage, setClearSignatureImage] = useState(false);
  const [saving, setSaving] = useState(false);

  // Plant & Role Dropdown + Inline Add/Edit State
  const [plants, setPlants] = useState<Plant[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [openDropdown, setOpenDropdown] = useState<'none' | 'plant' | 'role'>('none');

  const [showAddPlant, setShowAddPlant] = useState(false);
  const [editingPlantId, setEditingPlantId] = useState<number | null>(null);
  const [newPlantCode, setNewPlantCode] = useState('');
  const [newPlantName, setNewPlantName] = useState('');
  const [newPlantLocation, setNewPlantLocation] = useState('');
  const [addingPlant, setAddingPlant] = useState(false);

  const [showAddRole, setShowAddRole] = useState(false);
  const [editingRoleCode, setEditingRoleCode] = useState<string | null>(null);
  const [newRoleCode, setNewRoleCode] = useState('');
  const [newRoleLabel, setNewRoleLabel] = useState('');
  const [newRolePerms, setNewRolePerms] = useState({
    canInitiateEcr: false,
    canViewObsoleteDrawings: false,
    canCloseEcr: false,
    canManageUsers: false,
    canRejectOrReturnEcr: false,
  });
  const [addingRole, setAddingRole] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [uList, rMatrix, pList, roleList] = await Promise.all([
        canManageUsers ? qmsApi.listAllUsers() : qmsApi.listUsers(),
        qmsApi.getRoleMatrix(),
        canManageUsers ? qmsApi.listAllPlants() : qmsApi.listPlants(),
        canManageUsers ? qmsApi.listAllRoles() : qmsApi.listRoles(),
      ]);
      setUsers(uList);
      setMatrix(rMatrix);
      setPlants(pList);
      setRoles(roleList);
    } catch (e: any) {
      showToast(e?.message || 'Failed to load users', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [canManageUsers]);

  const resetSubForms = () => {
    setOpenDropdown('none');
    setShowAddPlant(false);
    setShowAddRole(false);
    setEditingPlantId(null);
    setEditingRoleCode(null);
  };

  const populateFormFromUser = (u: UserSummary) => {
    setSelectedUser(u);
    setUsername(u.username);
    setFullName(u.fullName);
    setEmpCode(u.employeeCode || '');
    setEmail(u.email);
    setRole(u.role);
    setDepartment(u.department);
    setPlantCode(u.plantCode);
    setActive(u.active !== false);
    setPassword('');
    setPin('');
    setProfileImage(u.profileImage || '');
    setSignatureImage(u.signatureImage || '');
    setClearProfileImage(false);
    setClearSignatureImage(false);
    resetSubForms();
  };

  const openAddModal = () => {
    setSelectedUser(null);
    setUsername('');
    setFullName('');
    setEmpCode('');
    setEmail('');
    setPassword('Pitti@2026');
    setPin('1234');
    setRole('QUALITY');
    setDepartment('Quality Assurance');
    setPlantCode('KOTHUR');
    setActive(true);
    setProfileImage('');
    setSignatureImage('');
    setClearProfileImage(false);
    setClearSignatureImage(false);
    resetSubForms();
    setUserModalMode('add');
  };

  const openViewModal = (u: UserSummary) => {
    populateFormFromUser(u);
    setUserModalMode('view');
  };

  const openEditModal = (u: UserSummary) => {
    populateFormFromUser(u);
    setUserModalMode('edit');
  };

  const handlePickProfileImage = async () => {
    try {
      const dataUrl = await pickImageAsDataUrl();
      if (!dataUrl) return;
      setProfileImage(dataUrl);
      setClearProfileImage(false);
    } catch (e: any) {
      showToast(e?.message || 'Could not select profile photo', 'error');
    }
  };

  const handleRemoveProfileImage = () => {
    setProfileImage('');
    setClearProfileImage(true);
  };

  const handlePickSignatureImage = async () => {
    try {
      const dataUrl = await pickImageAsDataUrl();
      if (!dataUrl) return;
      setSignatureImage(dataUrl);
      setClearSignatureImage(false);
    } catch (e: any) {
      showToast(e?.message || 'Could not select signature image', 'error');
    }
  };

  const handleRemoveSignatureImage = () => {
    setSignatureImage('');
    setClearSignatureImage(true);
  };

  const openEditPlantForm = (p: Plant) => {
    setEditingPlantId(p.id);
    setNewPlantCode(p.code);
    setNewPlantName(p.name);
    setNewPlantLocation(p.location || '');
    setShowAddPlant(true);
    setOpenDropdown('none');
  };

  const handleSavePlant = async () => {
    if (!newPlantCode.trim() || !newPlantName.trim()) {
      showToast('Plant Code and Plant Name are required', 'error');
      return;
    }
    setAddingPlant(true);
    try {
      if (editingPlantId != null) {
        const updated = await qmsApi.updatePlant(editingPlantId, {
          name: newPlantName.trim(),
          location: newPlantLocation.trim() || undefined,
        });
        setPlants((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
        showToast(`Plant "${updated.code}" updated`, 'success');
      } else {
        const created = await qmsApi.createPlant({
          code: newPlantCode.trim().toUpperCase(),
          name: newPlantName.trim(),
          location: newPlantLocation.trim() || undefined,
        });
        setPlants((prev) => {
          const withoutDup = prev.filter((x) => x.id !== created.id);
          return [created, ...withoutDup];
        });
        setPlantCode(created.code);
        showToast(`Plant "${created.code}" added`, 'success');
      }
      setEditingPlantId(null);
      setNewPlantCode('');
      setNewPlantName('');
      setNewPlantLocation('');
      setShowAddPlant(false);
    } catch (e: any) {
      showToast(e?.message || 'Failed to save plant', 'error');
    } finally {
      setAddingPlant(false);
    }
  };

  const handleTogglePlantActive = async (p: Plant) => {
    const nextActive = !(p.active !== false);
    try {
      const updated = await qmsApi.setPlantStatus(p.id, nextActive);
      setPlants((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      showToast(`Plant "${p.code}" ${nextActive ? 'activated' : 'deactivated'}`, 'success');
    } catch (e: any) {
      showToast(e?.message || 'Failed to update plant status', 'error');
    }
  };

  const openEditRoleForm = (r: RoleDefinition) => {
    setEditingRoleCode(r.role);
    setNewRoleCode(r.role);
    setNewRoleLabel(r.label);
    setNewRolePerms({
      canInitiateEcr: r.canInitiateEcr,
      canViewObsoleteDrawings: r.canViewObsoleteDrawings,
      canCloseEcr: r.canCloseEcr,
      canManageUsers: r.canManageUsers,
      canRejectOrReturnEcr: r.canRejectOrReturnEcr,
    });
    setShowAddRole(true);
    setOpenDropdown('none');
  };

  const handleSaveRole = async () => {
    if (!newRoleCode.trim()) {
      showToast('Role Code is required', 'error');
      return;
    }
    setAddingRole(true);
    try {
      if (editingRoleCode) {
        const updated = await qmsApi.updateRole(editingRoleCode, {
          label: newRoleLabel.trim() || undefined,
          ...newRolePerms,
        });
        setRoles((prev) => prev.map((x) => (x.role === updated.role ? updated : x)));
        showToast(`Role "${updated.role}" updated`, 'success');
      } else {
        const created = await qmsApi.createRole({
          code: newRoleCode.trim(),
          label: newRoleLabel.trim() || undefined,
          ...newRolePerms,
        });
        setRoles((prev) => {
          const withoutDup = prev.filter((x) => x.role !== created.role);
          return [created, ...withoutDup];
        });
        setRole(created.role);
        showToast(`Role "${created.role}" added`, 'success');
      }
      setEditingRoleCode(null);
      setNewRoleCode('');
      setNewRoleLabel('');
      setNewRolePerms({
        canInitiateEcr: false,
        canViewObsoleteDrawings: false,
        canCloseEcr: false,
        canManageUsers: false,
        canRejectOrReturnEcr: false,
      });
      setShowAddRole(false);
    } catch (e: any) {
      showToast(e?.message || 'Failed to save role', 'error');
    } finally {
      setAddingRole(false);
    }
  };

  const handleToggleRoleActive = async (r: RoleDefinition) => {
    const nextActive = !(r.active !== false);
    try {
      const updated = await qmsApi.setRoleStatus(r.role, nextActive);
      setRoles((prev) => prev.map((x) => (x.role === updated.role ? updated : x)));
      showToast(`Role "${r.role}" ${nextActive ? 'activated' : 'deactivated'}`, 'success');
    } catch (e: any) {
      showToast(e?.message || 'Failed to update role status', 'error');
    }
  };

  const handleSaveUser = async () => {
    if (userModalMode === 'add') {
      if (!username.trim() || !fullName.trim() || !email.trim() || !password.trim()) {
        showToast('Username, Full Name, Email, and Password are required', 'error');
        return;
      }
      setSaving(true);
      try {
        await qmsApi.createUser({
          username: username.trim(),
          fullName: fullName.trim(),
          employeeCode: empCode.trim() || undefined,
          email: email.trim(),
          password,
          signaturePin: pin.trim() || '1234',
          profileImage: profileImage || undefined,
          signatureImage: signatureImage || undefined,
          role,
          department: department.trim() || role,
          plantCode,
        });
        setUserModalMode('closed');
        showToast('User profile created successfully', 'success');
        load();
      } catch (e: any) {
        showToast(e?.message || 'Failed to create user', 'error');
      } finally {
        setSaving(false);
      }
    } else if (userModalMode === 'edit' && selectedUser) {
      if (!fullName.trim() || !email.trim()) {
        showToast('Full Name and Email are required', 'error');
        return;
      }
      setSaving(true);
      try {
        const updated = await qmsApi.updateUser(selectedUser.id, {
          fullName: fullName.trim(),
          employeeCode: empCode.trim(),
          email: email.trim(),
          role,
          department: department.trim() || role,
          plantCode,
          active,
          newPassword: password.trim() || undefined,
          newSignaturePin: pin.trim() || undefined,
          profileImage: clearProfileImage ? undefined : profileImage || undefined,
          signatureImage: clearSignatureImage ? undefined : signatureImage || undefined,
          clearProfileImage,
          clearSignatureImage,
        });
        if (updated.id === currentUser?.id) {
          await (auth as any).updateCurrentUser?.(updated);
        }
        setSelectedUser(updated);
        setUserModalMode('closed');
        showToast('User profile updated successfully', 'success');
        load();
      } catch (e: any) {
        showToast(e?.message || 'Failed to update user', 'error');
      } finally {
        setSaving(false);
      }
    }
  };

  const handleToggleActive = async (target: UserSummary) => {
    try {
      const nextActive = !(target.active !== false);
      const updated = await qmsApi.updateUser(target.id, { active: nextActive });
      if (selectedUser?.id === target.id) {
        setSelectedUser(updated);
        setActive(updated.active !== false);
      }
      showToast(
        `${target.fullName} ${nextActive ? 'activated' : 'deactivated'}`,
        'success'
      );
      load();
    } catch (e: any) {
      showToast(e?.message || 'Failed to update status', 'error');
    }
  };

  const confirmDelete = (title: string, message: string, onConfirm: () => void) => {
    if (Platform.OS === 'web') {
      if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    } else {
      Alert.alert(title, message, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: onConfirm },
      ]);
    }
  };

  const handleDeleteUser = (target: UserSummary) => {
    confirmDelete(
      'Delete User Profile',
      `Delete "${target.fullName}" (@${target.username})?\n\nIf this user has ECR/approval history, their account will be deactivated instead to preserve audit records.`,
      async () => {
        try {
          const res = await qmsApi.deleteUser(target.id);
          if (selectedUser?.id === target.id) {
            setUserModalMode('closed');
          }
          showToast(res.message, 'success');
          load();
        } catch (e: any) {
          showToast(e?.message || 'Failed to delete user', 'error');
        }
      }
    );
  };

  const responsibilitiesForRole = (r: UserRole) =>
    matrix.filter((m) => m.allowedRoles.includes(r));

  const filtered = users.filter((u) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q) ||
      u.department.toLowerCase().includes(q) ||
      (u.employeeCode || '').toLowerCase().includes(q)
    );
  });

  return (
    <ScrollView
      className="flex-1 bg-slate-50"
      contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      {/* Header */}
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View>
          <Text className="text-xl font-extrabold text-slate-900">
            Admin Users, Roles & Workflow
          </Text>
          <Text className="text-slate-500 text-xs mt-0.5">
            Manage user profiles, roles, plant access, status & signature images
          </Text>
        </View>
        {canManageUsers && (
          <Pressable
            onPress={openAddModal}
            className="bg-slate-950 px-4 py-2.5 rounded-lg flex-row items-center gap-1.5 shadow-sm"
          >
            <Plus size={15} color="#FFFFFF" />
            <Text className="text-xs font-bold text-white">Add User Profile</Text>
          </Pressable>
        )}
      </View>

      {/* Tabs */}
      <View className="flex-row gap-2">
        <Pressable
          onPress={() => setTab('directory')}
          className={`flex-row items-center gap-1.5 px-4 py-2.5 rounded-lg border ${
            tab === 'directory'
              ? 'bg-slate-900 border-slate-900'
              : 'bg-white border-slate-200'
          }`}
        >
          <Users size={15} color={tab === 'directory' ? '#FFFFFF' : '#475569'} />
          <Text
            className={`text-xs font-bold ${
              tab === 'directory' ? 'text-white' : 'text-slate-700'
            }`}
          >
            User Directory ({users.length})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setTab('matrix')}
          className={`flex-row items-center gap-1.5 px-4 py-2.5 rounded-lg border ${
            tab === 'matrix'
              ? 'bg-slate-900 border-slate-900'
              : 'bg-white border-slate-200'
          }`}
        >
          <Shield size={15} color={tab === 'matrix' ? '#FFFFFF' : '#475569'} />
          <Text
            className={`text-xs font-bold ${
              tab === 'matrix' ? 'text-white' : 'text-slate-700'
            }`}
          >
            Who Does What Diagram
          </Text>
        </Pressable>
      </View>

      {/* User Directory Table */}
      {tab === 'directory' && (
        <View className="gap-3">
          <View className="flex-row items-center gap-2 px-3 bg-white border rounded-lg border-slate-200">
            <Search size={16} color="#64748B" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search user by name, emp code, role, username, department..."
              placeholderTextColor={PLACEHOLDER_COLOR}
              className="flex-1 py-2.5 text-sm text-slate-900"
            />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={true}
            contentContainerStyle={{ flexGrow: 1 }}
          >
            <View className="w-full min-w-[920px] bg-white rounded-xl border border-slate-200 shadow-sm">
              {/* Table Header */}
              <View className="flex-row items-center px-4 py-3 bg-slate-900 rounded-t-xl">
                <Text className="flex-[2.2] text-[11px] font-bold text-slate-200 uppercase tracking-wider">
                  User
                </Text>
                <Text className="flex-[0.9] text-[11px] font-bold text-slate-200 uppercase tracking-wider">
                  Emp #
                </Text>
                <Text className="flex-[1.3] text-[11px] font-bold text-slate-200 uppercase tracking-wider">
                  Department
                </Text>
                <Text className="flex-[0.9] text-[11px] font-bold text-slate-200 uppercase tracking-wider">
                  Plant
                </Text>
                <Text className="flex-[1.9] text-[11px] font-bold text-slate-200 uppercase tracking-wider">
                  Work Email
                </Text>
                <Text className="flex-[1.1] text-[11px] font-bold text-slate-200 uppercase tracking-wider">
                  Role
                </Text>
                <Text className="flex-[0.9] text-[11px] font-bold text-slate-200 uppercase tracking-wider">
                  Status
                </Text>
                <Text className="w-36 text-right text-[11px] font-bold text-slate-200 uppercase tracking-wider">
                  Actions
                </Text>
              </View>

              {/* Table Body */}
              {filtered.length === 0 ? (
                <View className="items-center justify-center py-10">
                  <Text className="text-xs text-slate-400">No matching users found.</Text>
                </View>
              ) : (
                filtered.map((u, idx) => {
                  const isActive = u.active !== false;
                  const isLast = idx === filtered.length - 1;
                  const tooltipPlacement = idx === 0 ? 'bottom' : 'top';

                  return (
                    <Pressable
                      key={u.id}
                      onPress={() => openViewModal(u)}
                      style={{ zIndex: hoveredRowId === u.id ? 50 : 1 }}
                      className={`flex-row items-center px-4 py-3 ${
                        !isLast ? 'border-b border-slate-100' : 'rounded-b-xl'
                      } ${idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'} hover:bg-slate-50`}
                    >
                      {/* User (Avatar + Name + Username) */}
                      <View className="flex-[2.2] flex-row items-center gap-2.5 pr-2">
                        <View className="items-center justify-center overflow-hidden border rounded-lg w-9 h-9 bg-slate-100 border-slate-200">
                          {u.profileImage ? (
                            <Image
                              source={{ uri: u.profileImage }}
                              style={{ width: 36, height: 36 }}
                              resizeMode="cover"
                            />
                          ) : (
                            <Text className="text-slate-700 font-bold text-[11px]">
                              {getInitials(u.fullName)}
                            </Text>
                          )}
                        </View>
                        <View className="flex-1">
                          <View className="flex-row items-center gap-1.5">
                            <Text className="text-xs font-bold text-slate-900" numberOfLines={1}>
                              {u.fullName}
                            </Text>
                            {u.id === currentUser?.id && (
                              <View className="bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded">
                                <Text className="text-[9px] font-bold text-sky-700">YOU</Text>
                              </View>
                            )}
                          </View>
                          <Text className="text-[11px] text-slate-400" numberOfLines={1}>
                            @{u.username}
                          </Text>
                        </View>
                      </View>

                      {/* Emp # */}
                      <Text className="flex-[0.9] text-xs font-medium text-slate-700 pr-2" numberOfLines={1}>
                        {u.employeeCode || '—'}
                      </Text>

                      {/* Department */}
                      <Text className="flex-[1.3] text-xs text-slate-700 pr-2" numberOfLines={1}>
                        {u.department}
                      </Text>

                      {/* Plant */}
                      <Text className="flex-[0.9] text-xs font-semibold text-slate-700 pr-2" numberOfLines={1}>
                        {u.plantCode}
                      </Text>

                      {/* Work Email */}
                      <Text className="flex-[1.9] text-xs text-slate-500 pr-2" numberOfLines={1}>
                        {u.email}
                      </Text>

                      {/* Role */}
                      <View className="flex-[1.1] items-start pr-2">
                        <View className="px-2 py-1 rounded bg-slate-900">
                          <Text className="text-white text-[10px] font-bold" numberOfLines={1}>
                            {u.role}
                          </Text>
                        </View>
                      </View>

                      {/* Status */}
                      <View className="flex-[0.9] items-start pr-2">
                        <View
                          className={`px-2 py-0.5 rounded border ${
                            isActive
                              ? 'bg-emerald-50 border-emerald-200'
                              : 'bg-red-50 border-red-200'
                          }`}
                        >
                          <Text
                            className={`text-[10px] font-bold ${
                              isActive ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {isActive ? 'Active' : 'Inactive'}
                          </Text>
                        </View>
                      </View>

                      {/* Icon-Only Actions with Tooltips */}
                      <View className="w-36 flex-row items-center justify-end gap-1.5">
                        <IconTooltipButton
                          tooltip="View Profile"
                          placement={tooltipPlacement}
                          onHoverChange={(h) => setHoveredRowId(h ? u.id : null)}
                          onPress={() => openViewModal(u)}
                          className="border bg-slate-100 border-slate-200"
                        >
                          <Eye size={14} color="#475569" />
                        </IconTooltipButton>

                        {canManageUsers && (
                          <>
                            <IconTooltipButton
                              tooltip="Edit Profile"
                              placement={tooltipPlacement}
                              onHoverChange={(h) => setHoveredRowId(h ? u.id : null)}
                              onPress={() => openEditModal(u)}
                              className="bg-slate-900"
                            >
                              <Pencil size={13} color="#FFFFFF" />
                            </IconTooltipButton>

                            {u.id !== currentUser?.id && (
                              <>
                                <IconTooltipButton
                                  tooltip={isActive ? 'Deactivate User' : 'Activate User'}
                                  placement={tooltipPlacement}
                                  onHoverChange={(h) => setHoveredRowId(h ? u.id : null)}
                                  onPress={() => handleToggleActive(u)}
                                  className={`border ${
                                    isActive
                                      ? 'bg-amber-50 border-amber-300'
                                      : 'bg-emerald-50 border-emerald-300'
                                  }`}
                                >
                                  <Power
                                    size={13}
                                    color={isActive ? '#B45309' : '#047857'}
                                  />
                                </IconTooltipButton>

                                <IconTooltipButton
                                  tooltip="Delete User"
                                  placement={tooltipPlacement}
                                  onHoverChange={(h) => setHoveredRowId(h ? u.id : null)}
                                  onPress={() => handleDeleteUser(u)}
                                  className="border border-red-200 bg-red-50"
                                >
                                  <Trash2 size={14} color="#DC2626" />
                                </IconTooltipButton>
                              </>
                            )}
                          </>
                        )}
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>
          </ScrollView>
        </View>
      )}

      {/* Who Does What Matrix */}
      {tab === 'matrix' && (
        <View className="gap-1">
          <View className="p-4 mb-2 bg-slate-900 rounded-2xl">
            <Text className="text-sm font-bold text-white">
              Pitti ECR Process Flow — Who Does What
            </Text>
            <Text className="text-slate-300 text-xs mt-0.5">
              End-to-end authority flow from Create (Step 1) through Approval/Rejection, Checklist, Training & Closure (Step 7).
            </Text>
          </View>

          {matrix.map((row, idx) => {
            const myTurn = currentUser && row.allowedRoles.includes(currentUser.role);
            return (
              <View key={row.stage}>
                <AnimatedCard
                  delay={idx * 30}
                  className={`p-4 border-2 ${
                    myTurn ? 'border-emerald-400 bg-emerald-50/30' : 'border-slate-200'
                  }`}
                >
                  <View className="flex-row items-start justify-between gap-2 mb-1.5">
                    <Text className="flex-1 text-sm font-bold text-slate-900">
                      {row.stage}
                    </Text>
                    <View className="flex-row items-center gap-1.5">
                      {myTurn && (
                        <View className="bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full flex-row items-center gap-1">
                          <UserCheck size={11} color="#047857" />
                          <Text className="text-[10px] font-bold text-emerald-800">
                            Your Role Can Act
                          </Text>
                        </View>
                      )}
                      <View className="bg-slate-100 px-2 py-0.5 rounded">
                        <Text className="text-[10px] font-semibold text-slate-600">
                          {row.ruleRef}
                        </Text>
                      </View>
                    </View>
                  </View>
                  <Text className="text-xs text-slate-600 mb-2.5">{row.action}</Text>
                  <View className="flex-row flex-wrap gap-1.5">
                    {row.allowedRoles.map((r) => (
                      <View
                        key={r}
                        className={`px-2.5 py-1 rounded-lg border ${
                          currentUser?.role === r
                            ? 'bg-red-600 border-red-600'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <Text
                          className={`text-[11px] font-bold ${
                            currentUser?.role === r ? 'text-white' : 'text-slate-700'
                          }`}
                        >
                          {r}
                        </Text>
                      </View>
                    ))}
                  </View>
                </AnimatedCard>
                {idx < matrix.length - 1 && (
                  <View className="items-center py-1">
                    <ArrowDown size={15} color="#94A3B8" />
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* MNC ENTERPRISE DIALOG: ADD / VIEW / EDIT USER PROFILE */}
      <Modal
        visible={userModalMode !== 'closed'}
        transparent
        animationType="fade"
        onRequestClose={() => setUserModalMode('closed')}
      >
        <View className="items-center justify-center flex-1 p-4 bg-slate-950/70">
          <View className="w-full max-w-2xl max-h-[92%] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            {/* Pinned Enterprise Header */}
            <View className="flex-row items-center justify-between px-6 py-4 border-b bg-slate-950 border-slate-800">
              <View className="flex-row items-center flex-1 gap-3 pr-3">
                <View className="items-center justify-center bg-blue-600 rounded-lg w-9 h-9">
                  <ShieldCheck size={19} color="#FFFFFF" />
                </View>
                <View className="flex-1">
                  <Text className="text-base font-bold text-white">
                    {userModalMode === 'add'
                      ? 'Create User Profile'
                      : userModalMode === 'edit'
                      ? `Edit User Profile — ${selectedUser?.fullName}`
                      : 'User Profile & Access Overview'}
                  </Text>
                  <Text className="text-slate-400 text-[11px] mt-0.5">
                    {userModalMode === 'view' && selectedUser
                      ? `@${selectedUser.username} • ${selectedUser.role} • ${selectedUser.plantCode}`
                      : 'Pitti Engineering QMS • User Management & Digital Sign-Off Control'}
                  </Text>
                </View>
              </View>
              <IconTooltipButton
                tooltip="Close"
                placement="bottom"
                onPress={() => setUserModalMode('closed')}
                className="bg-slate-800"
              >
                <X size={16} color="#CBD5E1" />
              </IconTooltipButton>
            </View>

            {/* Internal Scrollable Body */}
            <ScrollView
              className="flex-1"
              contentContainerStyle={{ padding: 24, gap: 18 }}
              showsVerticalScrollIndicator={true}
            >
              {userModalMode === 'view' && selectedUser ? (
                <View className="gap-4">
                  {/* Profile Details Card */}
                  <View className="gap-2 p-4 border bg-slate-50 rounded-xl border-slate-200">
                    <Text className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      Account & Organization Details
                    </Text>
                    <View className="flex-row flex-wrap pt-1 gap-y-2">
                      <View className="w-1/2 min-w-[200px]">
                        <Text className="text-[11px] text-slate-500">Full Name</Text>
                        <Text className="text-xs font-bold text-slate-900 mt-0.5">
                          {selectedUser.fullName}
                        </Text>
                      </View>
                      <View className="w-1/2 min-w-[200px]">
                        <Text className="text-[11px] text-slate-500">Employee Code</Text>
                        <Text className="text-xs font-bold text-slate-900 mt-0.5">
                          {selectedUser.employeeCode || '—'}
                        </Text>
                      </View>
                      <View className="w-1/2 min-w-[200px]">
                        <Text className="text-[11px] text-slate-500">Department</Text>
                        <Text className="text-xs font-bold text-slate-900 mt-0.5">
                          {selectedUser.department}
                        </Text>
                      </View>
                      <View className="w-1/2 min-w-[200px]">
                        <Text className="text-[11px] text-slate-500">Work Email</Text>
                        <Text className="text-xs font-bold text-slate-900 mt-0.5">
                          {selectedUser.email}
                        </Text>
                      </View>
                      <View className="w-1/2 min-w-[200px]">
                        <Text className="text-[11px] text-slate-500">Plant & Role</Text>
                        <Text className="text-xs font-bold text-slate-900 mt-0.5">
                          {selectedUser.plantCode} • {selectedUser.role}
                        </Text>
                      </View>
                      <View className="w-1/2 min-w-[200px]">
                        <Text className="text-[11px] text-slate-500">Account Status</Text>
                        <Text
                          className={`text-xs font-bold mt-0.5 ${
                            selectedUser.active !== false ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {selectedUser.active !== false ? '● Active' : '● Deactivated'}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Workflow Responsibilities */}
                  <View className="gap-2 p-4 bg-slate-900 rounded-xl">
                    <Text className="text-xs font-bold text-white">
                      Assigned Workflow Responsibilities ({selectedUser.role})
                    </Text>
                    {responsibilitiesForRole(selectedUser.role).map((resp) => (
                      <View key={resp.stage} className="flex-row items-start gap-2">
                        <CheckCircle2 size={14} color="#34D399" />
                        <View className="flex-1">
                          <Text className="text-xs font-semibold text-white">{resp.stage}</Text>
                          <Text className="text-slate-300 text-[11px]">{resp.action}</Text>
                        </View>
                      </View>
                    ))}
                  </View>

                  {/* Profile Photo & Signature Preview (Downside) */}
                  <View className="flex-row flex-wrap gap-3">
                    <View className="flex-1 min-w-[220px] bg-slate-50 rounded-xl border border-slate-200 p-4 gap-2">
                      <Text className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                        Profile Photo
                      </Text>
                      <View className="flex-row items-center gap-3">
                        <View className="items-center justify-center w-16 h-16 overflow-hidden bg-white border rounded-xl border-slate-200">
                          {selectedUser.profileImage ? (
                            <Image
                              source={{ uri: selectedUser.profileImage }}
                              style={{ width: 64, height: 64 }}
                              resizeMode="cover"
                            />
                          ) : (
                            <UserCircle2 size={32} color="#94A3B8" />
                          )}
                        </View>
                        <Text className="flex-1 text-xs text-slate-500">
                          {selectedUser.profileImage ? 'Profile photo uploaded' : 'No photo set'}
                        </Text>
                      </View>
                    </View>

                    <View className="flex-1 min-w-[220px] bg-slate-50 rounded-xl border border-slate-200 p-4 gap-2">
                      <Text className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                        Authorized Signature
                      </Text>
                      <View className="items-center justify-center h-16 overflow-hidden bg-white border border-dashed rounded-lg border-slate-300">
                        {selectedUser.signatureImage ? (
                          <Image
                            source={{ uri: selectedUser.signatureImage }}
                            style={{ width: 190, height: 52 }}
                            resizeMode="contain"
                          />
                        ) : (
                          <Text className="text-[11px] text-slate-400">No signature uploaded</Text>
                        )}
                      </View>
                    </View>
                  </View>
                </View>
              ) : (
                /* UNIFIED ADD / EDIT FORM */
                <View className="gap-5">
                  {/* SECTION 1 (TOP): Identity & Credentials */}
                  <View className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 gap-3.5">
                    <View className="flex-row items-center gap-2 pb-2 border-b border-slate-200">
                      <User size={14} color="#0F172A" />
                      <Text className="text-xs font-bold tracking-wider uppercase text-slate-800">
                        1. Identity & Account Credentials
                      </Text>
                    </View>

                    <View>
                      <Text className="text-[11px] font-semibold text-slate-600 mb-1">
                        Full Name <Text className="text-red-600">*</Text>
                      </Text>
                      <TextInput
                        value={fullName}
                        onChangeText={setFullName}
                        placeholder="Enter full name (e.g. Rajesh Kulkarni)"
                        placeholderTextColor={PLACEHOLDER_COLOR}
                        className="bg-white border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                      />
                    </View>

                    <View className="flex-row flex-wrap gap-3">
                      <View className="flex-1 min-w-[200px]">
                        <Text className="text-[11px] font-semibold text-slate-600 mb-1">
                          Username {userModalMode === 'add' ? <Text className="text-red-600">*</Text> : '(Read-only)'}
                        </Text>
                        <TextInput
                          value={username}
                          onChangeText={setUsername}
                          editable={userModalMode === 'add'}
                          autoCapitalize="none"
                          placeholder="e.g. rajesh.k"
                          placeholderTextColor={PLACEHOLDER_COLOR}
                          className={`border rounded-lg px-3 py-2.5 text-sm ${
                            userModalMode === 'add'
                              ? 'bg-white border-slate-300 text-slate-900'
                              : 'bg-slate-100 border-slate-200 text-slate-500'
                          }`}
                        />
                      </View>

                      <View className="flex-1 min-w-[200px]">
                        <Text className="text-[11px] font-semibold text-slate-600 mb-1">
                          Employee Code
                        </Text>
                        <TextInput
                          value={empCode}
                          onChangeText={setEmpCode}
                          placeholder="e.g. PEL-1042"
                          placeholderTextColor={PLACEHOLDER_COLOR}
                          className="bg-white border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                        />
                      </View>
                    </View>

                    <View className="flex-row flex-wrap gap-3">
                      <View className="flex-1 min-w-[200px]">
                        <Text className="text-[11px] font-semibold text-slate-600 mb-1">
                          Work Email <Text className="text-red-600">*</Text>
                        </Text>
                        <TextInput
                          value={email}
                          onChangeText={setEmail}
                          autoCapitalize="none"
                          keyboardType="email-address"
                          placeholder="name@pitti.in"
                          placeholderTextColor={PLACEHOLDER_COLOR}
                          className="bg-white border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                        />
                      </View>

                      <View className="flex-1 min-w-[200px]">
                        <Text className="text-[11px] font-semibold text-slate-600 mb-1">
                          Department <Text className="text-red-600">*</Text>
                        </Text>
                        <TextInput
                          value={department}
                          onChangeText={setDepartment}
                          placeholder="e.g. Quality Assurance"
                          placeholderTextColor={PLACEHOLDER_COLOR}
                          className="bg-white border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                        />
                      </View>
                    </View>

                    <View className="flex-row flex-wrap gap-3">
                      <View className="flex-1 min-w-[200px]">
                        <Text className="text-[11px] font-semibold text-slate-600 mb-1">
                          {userModalMode === 'edit' ? (
                            'New Password (optional)'
                          ) : (
                            <>
                              Password <Text className="text-red-600">*</Text>
                            </>
                          )}
                        </Text>
                        <View className="flex-row items-center px-3 bg-white border rounded-lg border-slate-300">
                          <Lock size={14} color="#94A3B8" />
                          <TextInput
                            value={password}
                            onChangeText={setPassword}
                            secureTextEntry
                            placeholder={
                              userModalMode === 'edit' ? 'Leave blank to keep current' : 'Enter password'
                            }
                            placeholderTextColor={PLACEHOLDER_COLOR}
                            className="flex-1 py-2.5 pl-2 text-sm text-slate-900"
                          />
                        </View>
                      </View>

                      <View className="flex-1 min-w-[200px]">
                        <Text className="text-[11px] font-semibold text-slate-600 mb-1">
                          {userModalMode === 'edit' ? 'New Signature PIN (optional)' : 'Signature PIN (Default: 1234)'}
                        </Text>
                        <TextInput
                          value={pin}
                          onChangeText={setPin}
                          secureTextEntry
                          placeholder={userModalMode === 'edit' ? 'Leave blank to keep current' : '1234'}
                          placeholderTextColor={PLACEHOLDER_COLOR}
                          className="bg-white border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                        />
                      </View>
                    </View>
                  </View>

                  {/* SECTION 2 (MIDDLE): Plant Dropdown, Status & Role Dropdown */}
                  <View className="gap-4 p-4 border bg-slate-50/80 border-slate-200 rounded-xl">
                    <View className="flex-row items-center gap-2 pb-2 border-b border-slate-200">
                      <Shield size={14} color="#0F172A" />
                      <Text className="text-xs font-bold tracking-wider uppercase text-slate-800">
                        2. Plant Assignment, Status & Role Access
                      </Text>
                    </View>

                    {/* Plant Dropdown + Direct Add / Edit / Activate-Deactivate */}
                    <View className="gap-2">
                      <View className="flex-row items-center justify-between">
                        <Text className="text-[11px] font-semibold text-slate-600">
                          Plant Location <Text className="text-red-600">*</Text>
                        </Text>
                        <Pressable
                          onPress={() => {
                            setEditingPlantId(null);
                            setNewPlantCode('');
                            setNewPlantName('');
                            setNewPlantLocation('');
                            setShowAddPlant((v) => !v);
                            setOpenDropdown('none');
                          }}
                          className="flex-row items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200"
                        >
                          <Plus size={12} color="#2563EB" />
                          <Text className="text-[11px] font-bold text-blue-700">Add Plant</Text>
                        </Pressable>
                      </View>

                      <Pressable
                        onPress={() => setOpenDropdown((d) => (d === 'plant' ? 'none' : 'plant'))}
                        className="flex-row items-center justify-between bg-white border border-slate-300 rounded-lg px-3 py-2.5 hover:border-slate-400"
                      >
                        {plantCode ? (
                          <View className="flex-row items-center flex-1 gap-2 pr-2">
                            <View className="bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                              <Text className="text-[11px] font-semibold text-slate-700">{plantCode}</Text>
                            </View>
                            <Text className="text-[13px] font-normal text-slate-700 flex-1" numberOfLines={1}>
                              {plants.find((p) => p.code === plantCode)?.name || 'Selected Plant'}
                            </Text>
                          </View>
                        ) : (
                          <Text className="text-[13px] font-normal text-slate-400">Select plant location...</Text>
                        )}
                        <ChevronDown size={15} color="#64748B" />
                      </Pressable>

                      {openDropdown === 'plant' && (
                        <View className="mt-1 bg-white border shadow-lg border-slate-200 rounded-xl max-h-56">
                          <ScrollView nestedScrollEnabled>
                            {plants.map((p, i) => {
                              const selected = plantCode === p.code;
                              const isPlantActive = p.active !== false;
                              return (
                                <Pressable
                                  key={p.code}
                                  onPress={() => {
                                    if (!isPlantActive) {
                                      showToast(`Plant "${p.code}" is deactivated. Activate it first.`, 'error');
                                      return;
                                    }
                                    setPlantCode(p.code);
                                    setOpenDropdown('none');
                                  }}
                                  className={`px-3.5 py-2.5 flex-row items-center justify-between ${
                                    i < plants.length - 1 ? 'border-b border-slate-100' : ''
                                  } ${
                                    !isPlantActive
                                      ? 'bg-slate-50/80 opacity-75'
                                      : selected
                                      ? 'bg-blue-50/70'
                                      : 'bg-white hover:bg-slate-50'
                                  }`}
                                >
                                  <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                                    <View
                                      className={`px-2 py-0.5 rounded border ${
                                        selected
                                          ? 'bg-blue-100/70 border-blue-200'
                                          : 'bg-slate-100 border-slate-200'
                                      }`}
                                    >
                                      <Text
                                        className={`text-[11px] font-semibold ${
                                          selected ? 'text-blue-700' : 'text-slate-600'
                                        }`}
                                      >
                                        {p.code}
                                      </Text>
                                    </View>
                                    <Text
                                      className={`text-[13px] flex-1 ${
                                        selected ? 'font-medium text-blue-700' : 'font-normal text-slate-600'
                                      }`}
                                      numberOfLines={1}
                                    >
                                      {p.name}
                                    </Text>
                                  </View>

                                  <View className="flex-row items-center gap-1.5">
                                    <View
                                      className={`px-1.5 py-0.5 rounded border ${
                                        isPlantActive
                                          ? 'bg-emerald-50 border-emerald-200'
                                          : 'bg-red-50 border-red-200'
                                      }`}
                                    >
                                      <Text
                                        className={`text-[9px] font-bold ${
                                          isPlantActive ? 'text-emerald-700' : 'text-red-700'
                                        }`}
                                      >
                                        {isPlantActive ? 'Active' : 'Inactive'}
                                      </Text>
                                    </View>
                                    {selected && <CheckCircle2 size={15} color="#2563EB" />}
                                    <IconTooltipButton
                                      tooltip="Edit Plant"
                                      placement={i === 0 ? 'bottom' : 'top'}
                                      onPress={() => openEditPlantForm(p)}
                                      className="border bg-slate-100 border-slate-200"
                                    >
                                      <Pencil size={12} color="#334155" />
                                    </IconTooltipButton>
                                    <IconTooltipButton
                                      tooltip={isPlantActive ? 'Deactivate Plant' : 'Activate Plant'}
                                      placement={i === 0 ? 'bottom' : 'top'}
                                      onPress={() => handleTogglePlantActive(p)}
                                      className={`border ${
                                        isPlantActive
                                          ? 'bg-amber-50 border-amber-300'
                                          : 'bg-emerald-50 border-emerald-300'
                                      }`}
                                    >
                                      <Power
                                        size={12}
                                        color={isPlantActive ? '#B45309' : '#047857'}
                                      />
                                    </IconTooltipButton>
                                  </View>
                                </Pressable>
                              );
                            })}
                          </ScrollView>
                        </View>
                      )}

                      {showAddPlant && (
                        <View className="bg-white border border-blue-200 rounded-xl p-3.5 gap-2.5">
                          <Text className="text-[11px] font-bold text-slate-700 uppercase">
                            {editingPlantId != null ? `Edit Plant: ${newPlantCode}` : 'New Plant Details'}
                          </Text>
                          <View className="flex-row flex-wrap gap-2">
                            <TextInput
                              value={newPlantCode}
                              onChangeText={setNewPlantCode}
                              editable={editingPlantId == null}
                              autoCapitalize="characters"
                              placeholder="Plant Code * (e.g. CHAKAN)"
                              placeholderTextColor={PLACEHOLDER_COLOR}
                              className={`flex-1 min-w-[150px] border rounded-lg px-3 py-2 text-xs ${
                                editingPlantId == null
                                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                                  : 'bg-slate-100 border-slate-200 text-slate-500'
                              }`}
                            />
                            <TextInput
                              value={newPlantName}
                              onChangeText={setNewPlantName}
                              placeholder="Plant Name * (e.g. Chakan Unit)"
                              placeholderTextColor={PLACEHOLDER_COLOR}
                              className="flex-1 min-w-[170px] bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900"
                            />
                          </View>
                          <TextInput
                            value={newPlantLocation}
                            onChangeText={setNewPlantLocation}
                            placeholder="Location (optional, e.g. Pune, Maharashtra)"
                            placeholderTextColor={PLACEHOLDER_COLOR}
                            className="px-3 py-2 text-xs border rounded-lg bg-slate-50 border-slate-300 text-slate-900"
                          />
                          <View className="flex-row justify-end gap-2">
                            <Pressable
                              onPress={() => {
                                setEditingPlantId(null);
                                setShowAddPlant(false);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200"
                            >
                              <Text className="text-xs font-semibold text-slate-700">Cancel</Text>
                            </Pressable>
                            <Pressable
                              onPress={handleSavePlant}
                              disabled={addingPlant}
                              className="px-3.5 py-1.5 rounded-lg bg-blue-600"
                            >
                              <Text className="text-xs font-bold text-white">
                                {addingPlant
                                  ? 'Saving...'
                                  : editingPlantId != null
                                  ? 'Update Plant'
                                  : 'Save Plant'}
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      )}
                    </View>

                    {/* Functional Role Dropdown + Direct Add / Edit / Activate-Deactivate */}
                    <View className="gap-2">
                      <View className="flex-row items-center justify-between">
                        <Text className="text-[11px] font-semibold text-slate-600">
                          Functional Role <Text className="text-red-600">*</Text>
                        </Text>
                        <Pressable
                          onPress={() => {
                            setEditingRoleCode(null);
                            setNewRoleCode('');
                            setNewRoleLabel('');
                            setNewRolePerms({
                              canInitiateEcr: false,
                              canViewObsoleteDrawings: false,
                              canCloseEcr: false,
                              canManageUsers: false,
                              canRejectOrReturnEcr: false,
                            });
                            setShowAddRole((v) => !v);
                            setOpenDropdown('none');
                          }}
                          className="flex-row items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200"
                        >
                          <Plus size={12} color="#2563EB" />
                          <Text className="text-[11px] font-bold text-blue-700">Add Role</Text>
                        </Pressable>
                      </View>

                      <Pressable
                        onPress={() => setOpenDropdown((d) => (d === 'role' ? 'none' : 'role'))}
                        className="flex-row items-center justify-between bg-white border border-slate-300 rounded-lg px-3 py-2.5 hover:border-slate-400"
                      >
                        {role ? (
                          <View className="flex-row items-center flex-1 gap-2 pr-2">
                            <View className="bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                              <Text className="text-[11px] font-semibold text-slate-700">{role}</Text>
                            </View>
                            <Text className="text-[13px] font-normal text-slate-700 flex-1" numberOfLines={1}>
                              {roles.find((r) => r.role === role)?.label || role.replace(/_/g, ' ')}
                            </Text>
                          </View>
                        ) : (
                          <Text className="text-[13px] font-normal text-slate-400">Select functional role...</Text>
                        )}
                        <ChevronDown size={15} color="#64748B" />
                      </Pressable>

                      {openDropdown === 'role' && (
                        <View className="mt-1 bg-white border shadow-lg border-slate-200 rounded-xl max-h-56">
                          <ScrollView nestedScrollEnabled>
                            {(roles.length > 0
                              ? roles
                              : ALL_ROLES.map((r) => ({ role: r, label: r.replace(/_/g, ' ') }))
                            ).map((r, i, arr) => {
                              const selected = role === r.role;
                              const isPersisted = 'canInitiateEcr' in r;
                              const isRoleActive = !isPersisted || (r as RoleDefinition).active !== false;
                              return (
                                <Pressable
                                  key={r.role}
                                  onPress={() => {
                                    if (!isRoleActive) {
                                      showToast(`Role "${r.role}" is deactivated. Activate it first.`, 'error');
                                      return;
                                    }
                                    setRole(r.role);
                                    setOpenDropdown('none');
                                  }}
                                  className={`px-3.5 py-2.5 flex-row items-center justify-between ${
                                    i < arr.length - 1 ? 'border-b border-slate-100' : ''
                                  } ${
                                    !isRoleActive
                                      ? 'bg-slate-50/80 opacity-75'
                                      : selected
                                      ? 'bg-blue-50/70'
                                      : 'bg-white hover:bg-slate-50'
                                  }`}
                                >
                                  <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                                    <View
                                      className={`px-2 py-0.5 rounded border ${
                                        selected
                                          ? 'bg-blue-100/70 border-blue-200'
                                          : 'bg-slate-100 border-slate-200'
                                      }`}
                                    >
                                      <Text
                                        className={`text-[11px] font-semibold ${
                                          selected ? 'text-blue-700' : 'text-slate-600'
                                        }`}
                                      >
                                        {r.role}
                                      </Text>
                                    </View>
                                    <Text
                                      className={`text-[13px] flex-1 ${
                                        selected ? 'font-medium text-blue-700' : 'font-normal text-slate-600'
                                      }`}
                                      numberOfLines={1}
                                    >
                                      {r.label}
                                    </Text>
                                  </View>

                                  <View className="flex-row items-center gap-1.5">
                                    {isPersisted && (
                                      <View
                                        className={`px-1.5 py-0.5 rounded border ${
                                          isRoleActive
                                            ? 'bg-emerald-50 border-emerald-200'
                                            : 'bg-red-50 border-red-200'
                                        }`}
                                      >
                                        <Text
                                          className={`text-[9px] font-bold ${
                                            isRoleActive ? 'text-emerald-700' : 'text-red-700'
                                          }`}
                                        >
                                          {isRoleActive ? 'Active' : 'Inactive'}
                                        </Text>
                                      </View>
                                    )}
                                    {selected && <CheckCircle2 size={15} color="#2563EB" />}
                                    {isPersisted && (
                                      <>
                                        <IconTooltipButton
                                          tooltip="Edit Role"
                                          placement={i === 0 ? 'bottom' : 'top'}
                                          onPress={() => openEditRoleForm(r as RoleDefinition)}
                                          className="border bg-slate-100 border-slate-200"
                                        >
                                          <Pencil size={12} color="#334155" />
                                        </IconTooltipButton>
                                        {r.role !== 'ADMIN' && (
                                          <IconTooltipButton
                                            tooltip={isRoleActive ? 'Deactivate Role' : 'Activate Role'}
                                            placement={i === 0 ? 'bottom' : 'top'}
                                            onPress={() => handleToggleRoleActive(r as RoleDefinition)}
                                            className={`border ${
                                              isRoleActive
                                                ? 'bg-amber-50 border-amber-300'
                                                : 'bg-emerald-50 border-emerald-300'
                                            }`}
                                          >
                                            <Power
                                              size={12}
                                              color={isRoleActive ? '#B45309' : '#047857'}
                                            />
                                          </IconTooltipButton>
                                        )}
                                      </>
                                    )}
                                  </View>
                                </Pressable>
                              );
                            })}
                          </ScrollView>
                        </View>
                      )}

                      {showAddRole && (
                        <View className="bg-white border border-blue-200 rounded-xl p-3.5 gap-2.5">
                          <Text className="text-[11px] font-bold text-slate-700 uppercase">
                            {editingRoleCode ? `Edit Role: ${editingRoleCode}` : 'New Functional Role'}
                          </Text>
                          <View className="flex-row flex-wrap gap-2">
                            <TextInput
                              value={newRoleCode}
                              onChangeText={setNewRoleCode}
                              editable={!editingRoleCode}
                              autoCapitalize="characters"
                              placeholder="Role Code * (e.g. MAINTENANCE)"
                              placeholderTextColor={PLACEHOLDER_COLOR}
                              className={`flex-1 min-w-[160px] border rounded-lg px-3 py-2 text-xs ${
                                !editingRoleCode
                                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                                  : 'bg-slate-100 border-slate-200 text-slate-500'
                              }`}
                            />
                            <TextInput
                              value={newRoleLabel}
                              onChangeText={setNewRoleLabel}
                              placeholder="Display Label (e.g. Maintenance)"
                              placeholderTextColor={PLACEHOLDER_COLOR}
                              className="flex-1 min-w-[160px] bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900"
                            />
                          </View>

                          <View className="flex-row flex-wrap gap-1.5">
                            {[
                              ['canInitiateEcr', 'Initiate ECR'],
                              ['canViewObsoleteDrawings', 'Obsolete Drawings'],
                              ['canCloseEcr', 'Close ECR'],
                              ['canRejectOrReturnEcr', 'Reject / Return'],
                              ['canManageUsers', 'Manage Users'],
                            ].map(([key, label]) => {
                              const k = key as keyof typeof newRolePerms;
                              const on = newRolePerms[k];
                              return (
                                <Pressable
                                  key={key}
                                  onPress={() =>
                                    setNewRolePerms((prev) => ({ ...prev, [k]: !prev[k] }))
                                  }
                                  className={`px-2.5 py-1 rounded-md border ${
                                    on
                                      ? 'bg-slate-900 border-slate-900'
                                      : 'bg-slate-50 border-slate-300'
                                  }`}
                                >
                                  <Text
                                    className={`text-[10px] font-bold ${
                                      on ? 'text-white' : 'text-slate-700'
                                    }`}
                                  >
                                    {on ? '✓ ' : '+ '}
                                    {label}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>

                          <View className="flex-row justify-end gap-2">
                            <Pressable
                              onPress={() => {
                                setEditingRoleCode(null);
                                setShowAddRole(false);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200"
                            >
                              <Text className="text-xs font-semibold text-slate-700">Cancel</Text>
                            </Pressable>
                            <Pressable
                              onPress={handleSaveRole}
                              disabled={addingRole}
                              className="px-3.5 py-1.5 rounded-lg bg-blue-600"
                            >
                              <Text className="text-xs font-bold text-white">
                                {addingRole
                                  ? 'Saving...'
                                  : editingRoleCode
                                  ? 'Update Role'
                                  : 'Save Role'}
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      )}
                    </View>

                    {/* Account Status (Edit mode only, for other users) */}
                    {userModalMode === 'edit' && selectedUser?.id !== currentUser?.id && (
                      <View>
                        <Text className="text-[11px] font-semibold text-slate-600 mb-1.5">
                          Account Status
                        </Text>
                        <View className="flex-row gap-2">
                          <Pressable
                            onPress={() => setActive(true)}
                            className={`px-3 py-1.5 rounded-lg border ${
                              active
                                ? 'bg-emerald-600 border-emerald-600'
                                : 'bg-white border-slate-300'
                            }`}
                          >
                            <Text
                              className={`text-xs font-bold ${
                                active ? 'text-white' : 'text-slate-700'
                              }`}
                            >
                              Active
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => setActive(false)}
                            className={`px-3 py-1.5 rounded-lg border ${
                              !active ? 'bg-red-600 border-red-600' : 'bg-white border-slate-300'
                            }`}
                          >
                            <Text
                              className={`text-xs font-bold ${
                                !active ? 'text-white' : 'text-slate-700'
                              }`}
                            >
                              Deactivated
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    )}

                    {/* Effective Permissions Preview */}
                    <View className="gap-1 p-3 bg-white border rounded-lg border-slate-200">
                      <Text className="text-[11px] font-bold text-slate-700">
                        Effective Permissions for {role}:
                      </Text>
                      {responsibilitiesForRole(role).length === 0 ? (
                        <Text className="text-[11px] text-slate-400">
                          Custom/standard role permissions applied
                        </Text>
                      ) : (
                        responsibilitiesForRole(role).map((resp) => (
                          <Text key={resp.stage} className="text-[11px] text-slate-600">
                            • {resp.stage}: {resp.action}
                          </Text>
                        ))
                      )}
                    </View>
                  </View>

                  {/* SECTION 3 (DOWNSIDE): Profile Photo & Authorized Signature Image */}
                  <View className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 gap-3.5">
                    <View className="flex-row items-center justify-between pb-2 border-b border-slate-200">
                      <View className="flex-row items-center gap-2">
                        <Camera size={14} color="#0F172A" />
                        <Text className="text-xs font-bold tracking-wider uppercase text-slate-800">
                          3. Profile Photo & Digital Signature
                        </Text>
                      </View>
                      <Text className="text-[10px] text-slate-400">
                        PNG / JPG / WEBP • Max 1.5 MB
                      </Text>
                    </View>

                    <View className="flex-row flex-wrap gap-3">
                      {/* Profile Photo Card */}
                      <View className="flex-1 min-w-[230px] bg-white border border-slate-200 rounded-xl p-3.5 justify-between gap-3">
                        <View className="flex-row items-center gap-1.5">
                          <Camera size={13} color="#334155" />
                          <Text className="text-xs font-bold text-slate-800">Profile Photo</Text>
                        </View>

                        <View className="items-center justify-center h-20 overflow-hidden border border-dashed rounded-lg bg-slate-50 border-slate-300">
                          {profileImage ? (
                            <Image
                              source={{ uri: profileImage }}
                              style={{ width: 72, height: 72, borderRadius: 10 }}
                              resizeMode="cover"
                            />
                          ) : (
                            <View className="items-center gap-1">
                              <UserCircle2 size={28} color="#94A3B8" />
                              <Text className="text-[10px] text-slate-400">No photo selected</Text>
                            </View>
                          )}
                        </View>

                        <View className="flex-row gap-2">
                          <Pressable
                            onPress={handlePickProfileImage}
                            className="flex-1 flex-row items-center justify-center gap-1.5 bg-slate-100 border border-slate-300 px-3 py-2 rounded-lg"
                          >
                            <Upload size={13} color="#0F172A" />
                            <Text className="text-xs font-semibold text-slate-800">
                              {profileImage ? 'Change Photo' : 'Upload Photo'}
                            </Text>
                          </Pressable>
                          {profileImage ? (
                            <IconTooltipButton
                              tooltip="Remove Profile Photo"
                              onPress={handleRemoveProfileImage}
                              className="border border-red-200 bg-red-50"
                            >
                              <Trash2 size={14} color="#DC2626" />
                            </IconTooltipButton>
                          ) : null}
                        </View>
                      </View>

                      {/* Signature Image Card */}
                      <View className="flex-1 min-w-[230px] bg-white border border-slate-200 rounded-xl p-3.5 justify-between gap-3">
                        <View className="flex-row items-center gap-1.5">
                          <PenTool size={13} color="#334155" />
                          <Text className="text-xs font-bold text-slate-800">Signature Image</Text>
                        </View>

                        <View className="items-center justify-center h-20 px-2 overflow-hidden border border-dashed rounded-lg bg-slate-50 border-slate-300">
                          {signatureImage ? (
                            <Image
                              source={{ uri: signatureImage }}
                              style={{ width: 200, height: 64 }}
                              resizeMode="contain"
                            />
                          ) : (
                            <Text className="text-[11px] text-slate-400">
                              No signature image selected
                            </Text>
                          )}
                        </View>

                        <View className="flex-row gap-2">
                          <Pressable
                            onPress={handlePickSignatureImage}
                            className="flex-1 flex-row items-center justify-center gap-1.5 bg-slate-100 border border-slate-300 px-3 py-2 rounded-lg"
                          >
                            <Upload size={13} color="#0F172A" />
                            <Text className="text-xs font-semibold text-slate-800">
                              {signatureImage ? 'Change Sig' : 'Upload Sig'}
                            </Text>
                          </Pressable>
                          {signatureImage ? (
                            <IconTooltipButton
                              tooltip="Remove Signature Image"
                              onPress={handleRemoveSignatureImage}
                              className="border border-red-200 bg-red-50"
                            >
                              <Trash2 size={14} color="#DC2626" />
                            </IconTooltipButton>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  </View>
                </View>
              )}
            </ScrollView>

            {/* Pinned Enterprise Footer Bar */}
            {userModalMode === 'view' && selectedUser ? (
              <View className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex-row items-center justify-between gap-2">
                <View className="flex-row gap-2">
                  {canManageUsers && selectedUser.id !== currentUser?.id && (
                    <>
                      <IconTooltipButton
                        tooltip={selectedUser.active !== false ? 'Deactivate User' : 'Activate User'}
                        onPress={() => handleToggleActive(selectedUser)}
                        className={`border ${
                          selectedUser.active !== false
                            ? 'bg-amber-50 border-amber-300'
                            : 'bg-emerald-50 border-emerald-300'
                        }`}
                      >
                        <Power
                          size={14}
                          color={selectedUser.active !== false ? '#B45309' : '#047857'}
                        />
                      </IconTooltipButton>

                      <IconTooltipButton
                        tooltip="Delete User"
                        onPress={() => handleDeleteUser(selectedUser)}
                        className="border border-red-300 bg-red-50"
                      >
                        <Trash2 size={14} color="#DC2626" />
                      </IconTooltipButton>
                    </>
                  )}
                </View>

                <View className="flex-row gap-2">
                  <Pressable
                    onPress={() => setUserModalMode('closed')}
                    className="px-4 py-2 bg-white border rounded-lg border-slate-300"
                  >
                    <Text className="text-xs font-bold text-slate-700">Close</Text>
                  </Pressable>

                  {canManageUsers && (
                    <IconTooltipButton
                      tooltip="Edit Profile"
                      onPress={() => setUserModalMode('edit')}
                      className="bg-slate-900"
                    >
                      <Pencil size={14} color="#FFFFFF" />
                    </IconTooltipButton>
                  )}
                </View>
              </View>
            ) : (
              <View className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex-row flex-wrap items-center justify-between gap-2">
                <View>
                  {userModalMode === 'edit' && selectedUser && selectedUser.id !== currentUser?.id && (
                    <IconTooltipButton
                      tooltip="Delete User"
                      onPress={() => handleDeleteUser(selectedUser)}
                      className="border border-red-300 bg-red-50"
                    >
                      <Trash2 size={14} color="#DC2626" />
                    </IconTooltipButton>
                  )}
                </View>

                <View className="flex-row gap-2.5">
                  <Pressable
                    onPress={() => setUserModalMode('closed')}
                    className="px-5 py-2.5 rounded-lg bg-white border border-slate-300"
                  >
                    <Text className="text-xs font-bold text-slate-700">Cancel</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleSaveUser}
                    disabled={saving}
                    className="px-5 py-2.5 rounded-lg bg-blue-600"
                  >
                    <Text className="text-xs font-bold text-white">
                      {saving
                        ? 'Saving...'
                        : userModalMode === 'add'
                        ? 'Create User Profile'
                        : 'Save Changes'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}