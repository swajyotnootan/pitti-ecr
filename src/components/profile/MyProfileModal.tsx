import React, { useEffect, useState } from 'react';
import { Image, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {
  Camera,
  Lock,
  PenTool,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  UserCircle2,
  X,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { qmsApi } from '@/services/qmsApi';

interface MyProfileModalProps {
  visible: boolean;
  onClose: () => void;
}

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

function TooltipIconBtn({
  tooltip,
  onPress,
  className,
  placement = 'top',
  children,
}: {
  tooltip: string;
  onPress: () => void;
  className: string;
  placement?: 'top' | 'bottom';
  children: React.ReactNode;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <View className="relative items-center justify-center" style={{ zIndex: hovered ? 60 : 1 }}>
      <Pressable
        accessibilityLabel={tooltip}
        onPress={onPress}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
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

export function MyProfileModal({ visible, onClose }: MyProfileModalProps) {
  const auth = useAuth();
  const { user, logout } = auth;
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [newPassword, setNewPassword] = useState('');
  const [profileImage, setProfileImage] = useState(user?.profileImage || '');
  const [signatureImage, setSignatureImage] = useState(user?.signatureImage || '');
  const [clearProfileImage, setClearProfileImage] = useState(false);
  const [clearSignatureImage, setClearSignatureImage] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    qmsApi
      .getMyProfile()
      .then((p) => {
        setFullName(p.fullName);
        setNewPassword('');
        setProfileImage(p.profileImage || '');
        setSignatureImage(p.signatureImage || '');
        setClearProfileImage(false);
        setClearSignatureImage(false);
      })
      .catch(() => {});
  }, [visible]);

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

  const handleSave = async () => {
    if (!fullName.trim()) {
      showToast('Full Name is required', 'error');
      return;
    }
    setSaving(true);
    try {
      const updated = await qmsApi.updateMyProfile({
        fullName: fullName.trim(),
        newPassword: newPassword.trim() || undefined,
        profileImage: clearProfileImage ? undefined : profileImage || undefined,
        signatureImage: clearSignatureImage ? undefined : signatureImage || undefined,
        clearProfileImage,
        clearSignatureImage,
      });

      await (auth as any).updateCurrentUser?.(updated);

      if (newPassword.trim()) {
        showToast('Profile & password updated. Please sign in with your new password.', 'success');
        onClose();
        await logout();
        return;
      }

      showToast('Profile & signature updated successfully', 'success');
      onClose();
    } catch (e: any) {
      showToast(e?.message || 'Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="items-center justify-center flex-1 p-4 bg-slate-950/70">
        <View className="w-full max-w-xl max-h-[90%] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
          {/* Pinned Enterprise Header */}
          <View className="flex-row items-center justify-between px-6 py-4 border-b bg-slate-950 border-slate-800">
            <View className="flex-row items-center flex-1 gap-3 pr-3">
              <View className="items-center justify-center bg-blue-600 rounded-lg w-9 h-9">
                <ShieldCheck size={19} color="#FFFFFF" />
              </View>
              <View className="flex-1">
                <Text className="text-base font-bold text-white">My Profile & Signature</Text>
                <Text className="text-slate-400 text-[11px] mt-0.5">
                  @{user?.username} • {user?.role} • {user?.plantCode}
                </Text>
              </View>
            </View>
            <TooltipIconBtn tooltip="Close" placement="bottom" onPress={onClose} className="bg-slate-800">
              <X size={16} color="#CBD5E1" />
            </TooltipIconBtn>
          </View>

          {/* Scrollable Body */}
          <ScrollView
            className="flex-1"
            contentContainerStyle={{ padding: 24, gap: 18 }}
            showsVerticalScrollIndicator={true}
          >
            {/* Read-Only Account Summary Strip */}
            <View className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex-row flex-wrap gap-y-2">
              <View className="w-1/2 min-w-[160px]">
                <Text className="text-[10px] font-semibold text-slate-400 uppercase">Employee Code</Text>
                <Text className="text-xs font-bold text-slate-800 mt-0.5">
                  {user?.employeeCode || '—'}
                </Text>
              </View>
              <View className="w-1/2 min-w-[160px]">
                <Text className="text-[10px] font-semibold text-slate-400 uppercase">Department</Text>
                <Text className="text-xs font-bold text-slate-800 mt-0.5">
                  {user?.department || '—'}
                </Text>
              </View>
              <View className="w-1/2 min-w-[160px]">
                <Text className="text-[10px] font-semibold text-slate-400 uppercase">Work Email</Text>
                <Text className="text-xs font-bold text-slate-800 mt-0.5" numberOfLines={1}>
                  {user?.email || '—'}
                </Text>
              </View>
              <View className="w-1/2 min-w-[160px]">
                <Text className="text-[10px] font-semibold text-slate-400 uppercase">Role & Plant</Text>
                <Text className="text-xs font-bold text-slate-800 mt-0.5">
                  {user?.role} • {user?.plantCode}
                </Text>
              </View>
            </View>

            {/* Section 1: Editable Account Fields (Name & Password Only) */}
            <View className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 gap-3.5">
              <View className="flex-row items-center gap-2 pb-2 border-b border-slate-200">
                <User size={14} color="#0F172A" />
                <Text className="text-xs font-bold tracking-wider uppercase text-slate-800">
                  1. Personal Details & Password
                </Text>
              </View>

              <View>
                <Text className="text-[11px] font-semibold text-slate-600 mb-1">
                  Full Name <Text className="text-red-600">*</Text>
                </Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Enter your full name"
                  placeholderTextColor={PLACEHOLDER_COLOR}
                  className="bg-white border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-900"
                />
              </View>

              <View>
                <Text className="text-[11px] font-semibold text-slate-600 mb-1">
                  New Password (optional)
                </Text>
                <View className="flex-row items-center px-3 bg-white border rounded-lg border-slate-300">
                  <Lock size={14} color="#94A3B8" />
                  <TextInput
                    value={newPassword}
                    onChangeText={setNewPassword}
                    secureTextEntry
                    placeholder="Leave blank to keep current password"
                    placeholderTextColor={PLACEHOLDER_COLOR}
                    className="flex-1 py-2.5 pl-2 text-sm text-slate-900"
                  />
                </View>
              </View>
            </View>

            {/* Section 2 (Downside): Profile Photo & Signature Image */}
            <View className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 gap-3.5">
              <View className="flex-row items-center justify-between pb-2 border-b border-slate-200">
                <View className="flex-row items-center gap-2">
                  <Camera size={14} color="#0F172A" />
                  <Text className="text-xs font-bold tracking-wider uppercase text-slate-800">
                    2. Profile Photo & Signature Image
                  </Text>
                </View>
                <Text className="text-[10px] text-slate-400">PNG / JPG / WEBP • Max 1.5 MB</Text>
              </View>

              <View className="flex-row flex-wrap gap-3">
                {/* Profile Photo Card */}
                <View className="flex-1 min-w-[220px] bg-white border border-slate-200 rounded-xl p-3.5 justify-between gap-3">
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
                        <Text className="text-[10px] text-slate-400">No photo uploaded</Text>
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
                      <TooltipIconBtn
                        tooltip="Delete Profile Photo"
                        onPress={handleRemoveProfileImage}
                        className="border border-red-200 bg-red-50"
                      >
                        <Trash2 size={14} color="#DC2626" />
                      </TooltipIconBtn>
                    ) : null}
                  </View>
                </View>

                {/* Signature Image Card */}
                <View className="flex-1 min-w-[220px] bg-white border border-slate-200 rounded-xl p-3.5 justify-between gap-3">
                  <View className="flex-row items-center gap-1.5">
                    <PenTool size={13} color="#334155" />
                    <Text className="text-xs font-bold text-slate-800">Signature Image</Text>
                  </View>

                  <View className="items-center justify-center h-20 px-2 overflow-hidden border border-dashed rounded-lg bg-slate-50 border-slate-300">
                    {signatureImage ? (
                      <Image
                        source={{ uri: signatureImage }}
                        style={{ width: 190, height: 64 }}
                        resizeMode="contain"
                      />
                    ) : (
                      <Text className="text-[11px] text-slate-400">No signature uploaded</Text>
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
                      <TooltipIconBtn
                        tooltip="Delete Signature Image"
                        onPress={handleRemoveSignatureImage}
                        className="border border-red-200 bg-red-50"
                      >
                        <Trash2 size={14} color="#DC2626" />
                      </TooltipIconBtn>
                    ) : null}
                  </View>
                </View>
              </View>
            </View>
          </ScrollView>

          {/* Pinned Enterprise Footer */}
          <View className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex-row justify-end gap-2.5">
            <Pressable
              onPress={onClose}
              className="px-5 py-2.5 rounded-lg bg-white border border-slate-300"
            >
              <Text className="text-xs font-bold text-slate-700">Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-blue-600"
            >
              <Text className="text-xs font-bold text-white">
                {saving ? 'Saving...' : 'Save My Profile'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}