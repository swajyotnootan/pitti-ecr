import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Camera, CheckCircle2, PenTool, Trash2, Upload, UserCircle2 } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { qmsApi } from '@/services/qmsApi';
import { pickImageAsDataUrl } from '@/utils/imagePicker';

const PLANTS = ['KOTHUR', 'AURANGABAD', 'PUNE'];

export function ProfileScreen() {
  const { user, updateCurrentUser } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [employeeCode, setEmployeeCode] = useState(user?.employeeCode || '');
  const [email, setEmail] = useState(user?.email || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [plantCode, setPlantCode] = useState(user?.plantCode || 'KOTHUR');
  const [newPassword, setNewPassword] = useState('');
  const [newPin, setNewPin] = useState('');

  const [profileImage, setProfileImage] = useState<string>(user?.profileImage || '');
  const [signatureImage, setSignatureImage] = useState<string>(user?.signatureImage || '');
  const [clearProfileImage, setClearProfileImage] = useState(false);
  const [clearSignatureImage, setClearSignatureImage] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    qmsApi
      .getMyProfile()
      .then((p) => {
        setFullName(p.fullName);
        setEmployeeCode(p.employeeCode || '');
        setEmail(p.email);
        setDepartment(p.department);
        setPlantCode(p.plantCode);
        setProfileImage(p.profileImage || '');
        setSignatureImage(p.signatureImage || '');
        setClearProfileImage(false);
        setClearSignatureImage(false);
      })
      .catch(() => {});
  }, []);

  const handlePickProfileImage = async () => {
    try {
      const dataUrl = await pickImageAsDataUrl();
      if (!dataUrl) return;
      setProfileImage(dataUrl);
      setClearProfileImage(false);
    } catch (e: any) {
      showToast(e?.message || 'Could not pick profile image', 'error');
    }
  };

  const handleDeleteProfileImage = async () => {
    try {
      await qmsApi.deleteMyProfileImage();
      setProfileImage('');
      setClearProfileImage(true);
      if (user) await updateCurrentUser({ ...user, profileImage: undefined, hasProfileImage: false });
      showToast('Profile photo removed', 'success');
    } catch (e: any) {
      showToast(e?.message || 'Failed to delete profile photo', 'error');
    }
  };

  const handlePickSignature = async () => {
    try {
      const dataUrl = await pickImageAsDataUrl();
      if (!dataUrl) return;
      setSignatureImage(dataUrl);
      setClearSignatureImage(false);
    } catch (e: any) {
      showToast(e?.message || 'Could not pick signature image', 'error');
    }
  };

  const handleDeleteSignature = async () => {
    try {
      await qmsApi.deleteMySignature();
      setSignatureImage('');
      setClearSignatureImage(true);
      if (user) await updateCurrentUser({ ...user, signatureImage: undefined, hasSignature: false });
      showToast('Signature image removed', 'success');
    } catch (e: any) {
      showToast(e?.message || 'Failed to delete signature image', 'error');
    }
  };

  const handleSaveProfile = async () => {
    if (!fullName.trim() || !email.trim()) {
      showToast('Full Name and Email are required', 'error');
      return;
    }
    setSaving(true);
    try {
      const updated = await qmsApi.updateMyProfile({
        fullName: fullName.trim(),
        employeeCode: employeeCode.trim(),
        email: email.trim(),
        department: department.trim(),
        plantCode,
        newPassword: newPassword.trim() || undefined,
        newSignaturePin: newPin.trim() || undefined,
        profileImage: clearProfileImage ? undefined : profileImage || undefined,
        signatureImage: clearSignatureImage ? undefined : signatureImage || undefined,
        clearProfileImage,
        clearSignatureImage,
      });
      await updateCurrentUser(updated);
      setNewPassword('');
      setNewPin('');
      setClearProfileImage(false);
      setClearSignatureImage(false);
      showToast('Profile & signature updated', 'success');
    } catch (e: any) {
      showToast(e?.message || 'Failed to save profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerStyle={{ padding: 20, gap: 16 }}>
      <View className="self-center w-full max-w-3xl gap-5">
        {/* Profile Header + Photo Add/Edit/Delete */}
        <View className="gap-4 p-6 bg-white border rounded-2xl border-slate-200">
          <View className="flex-row flex-wrap items-center gap-4">
            <View className="items-center justify-center w-20 h-20 overflow-hidden border rounded-2xl bg-sky-50 border-sky-200">
              {profileImage ? (
                <Image source={{ uri: profileImage }} style={{ width: 80, height: 80 }} resizeMode="cover" />
              ) : (
                <UserCircle2 size={42} color="#2563EB" />
              )}
            </View>
            <View className="flex-1 min-w-[180px]">
              <Text className="text-xl font-bold text-slate-900">{fullName || user?.fullName}</Text>
              <Text className="text-blue-600 text-xs font-semibold mt-0.5">
                @{user?.username} • {user?.role} • {plantCode}
              </Text>
              <View className="flex-row flex-wrap gap-2 mt-3">
                <Pressable
                  onPress={handlePickProfileImage}
                  className="flex-row items-center gap-1.5 bg-slate-100 border border-slate-200 px-3 py-2 rounded-xl"
                >
                  <Camera size={14} color="#1E293B" />
                  <Text className="text-xs font-semibold text-slate-800">
                    {profileImage ? 'Change Photo' : 'Add Profile Photo'}
                  </Text>
                </Pressable>
                {profileImage ? (
                  <Pressable
                    onPress={handleDeleteProfileImage}
                    className="flex-row items-center gap-1.5 bg-red-50 border border-red-200 px-3 py-2 rounded-xl"
                  >
                    <Trash2 size={14} color="#DC2626" />
                    <Text className="text-xs font-semibold text-red-700">Delete Photo</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>

          {/* Editable Profile Details */}
          <View className="gap-3 pt-2 border-t border-slate-100">
            <Text className="text-sm font-bold text-slate-900">Edit Profile Details</Text>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              placeholder="Full Name *"
              className="border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-white"
            />
            <View className="flex-row gap-2">
              <TextInput
                value={employeeCode}
                onChangeText={setEmployeeCode}
                placeholder="Employee Code"
                className="flex-1 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-white"
              />
              <TextInput
                value={department}
                onChangeText={setDepartment}
                placeholder="Department"
                className="flex-1 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-white"
              />
            </View>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              placeholder="Work Email *"
              className="border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-white"
            />
            <View className="flex-row gap-2">
              <TextInput
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                placeholder="New Password (optional)"
                className="flex-1 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-white"
              />
              <TextInput
                value={newPin}
                onChangeText={setNewPin}
                secureTextEntry
                placeholder="New Sign PIN (optional)"
                className="w-44 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-white"
              />
            </View>
            <View className="flex-row gap-2">
              {PLANTS.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => setPlantCode(p)}
                  className={`px-3 py-1.5 rounded-lg border ${
                    plantCode === p ? 'bg-slate-900 border-slate-900' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <Text className={`text-xs font-bold ${plantCode === p ? 'text-white' : 'text-slate-700'}`}>
                    {p}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        {/* Signature Image Add / Edit / Delete */}
        <View className="gap-4 p-6 bg-white border rounded-2xl border-slate-200">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <PenTool size={18} color="#2563EB" />
              <Text className="text-base font-bold text-slate-900">Signature Image</Text>
            </View>
            {signatureImage ? (
              <View className="flex-row items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                <CheckCircle2 size={13} color="#059669" />
                <Text className="text-xs font-semibold text-emerald-700">Saved</Text>
              </View>
            ) : null}
          </View>

          <View className="items-center justify-center h-32 overflow-hidden border border-dashed border-slate-300 rounded-xl bg-slate-50">
            {signatureImage ? (
              <Image source={{ uri: signatureImage }} style={{ width: 280, height: 100 }} resizeMode="contain" />
            ) : (
              <Text className="text-xs text-slate-400">No signature image uploaded</Text>
            )}
          </View>

          <View className="flex-row flex-wrap gap-2">
            <Pressable
              onPress={handlePickSignature}
              className="flex-row items-center gap-1.5 bg-slate-100 border border-slate-200 px-3.5 py-2.5 rounded-xl"
            >
              <Upload size={15} color="#1E293B" />
              <Text className="text-xs font-semibold text-slate-800">
                {signatureImage ? 'Change Signature (PNG/JPG)' : 'Upload Signature (PNG/JPG)'}
              </Text>
            </Pressable>
            {signatureImage ? (
              <Pressable
                onPress={handleDeleteSignature}
                className="flex-row items-center gap-1.5 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-xl"
              >
                <Trash2 size={15} color="#DC2626" />
                <Text className="text-xs font-semibold text-red-700">Delete Signature</Text>
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={handleSaveProfile}
            disabled={saving}
            className="items-center py-3 bg-blue-600 rounded-xl"
          >
            <Text className="text-sm font-bold text-white">
              {saving ? 'Saving...' : 'Save Profile & Signature'}
            </Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}