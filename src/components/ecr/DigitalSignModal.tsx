import React, { useEffect, useState } from 'react';
import { Image, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { ShieldCheck, X } from 'lucide-react-native';
import { qmsApi } from '@/services/qmsApi';

interface DigitalSignModalProps {
  visible: boolean;
  departmentTitle: string;
  ecrNumber: string;
  onClose: () => void;
  onSubmit: (pinOrPassword: string, comments: string, decision: 'APPROVED' | 'REJECTED') => Promise<void>;
}

export function DigitalSignModal({
  visible,
  departmentTitle,
  ecrNumber,
  onClose,
  onSubmit,
}: DigitalSignModalProps) {
  const [comments, setComments] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedSignature, setSavedSignature] = useState<string>('');

  useEffect(() => {
    if (visible) {
      qmsApi.getMySignature()
        .then((res) => setSavedSignature(res.signatureImage || ''))
        .catch(() => {});
    }
  }, [visible]);

  const handleConfirm = async (decision: 'APPROVED' | 'REJECTED') => {
    setSubmitting(true);
    try {
      await onSubmit('', comments, decision);
      setComments('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="items-center justify-center flex-1 p-4 bg-black/60">
        <View className="w-full max-w-md p-6 bg-white border shadow-xl rounded-2xl border-slate-200">
          <View className="flex-row items-center justify-between mb-4">
            <View className="flex-row items-center gap-2.5">
              <View className="items-center justify-center w-9 h-9 rounded-xl bg-sky-50">
                <ShieldCheck size={20} color="#2563EB" />
              </View>
              <View>
                <Text className="text-base font-bold text-slate-900">Electronic Signature</Text>
                <Text className="text-xs text-slate-500">{ecrNumber} • {departmentTitle}</Text>
              </View>
            </View>
            <Pressable onPress={onClose} className="p-1.5 rounded-lg bg-slate-100">
              <X size={16} color="#475569" />
            </Pressable>
          </View>

          <Text className="p-3 mb-3 text-xs border text-slate-600 bg-slate-50 rounded-xl border-slate-200">
            Your authenticated session and profile signature bind a SHA-256 cryptographic hash to this ECR snapshot so any later tampering is detectable.
          </Text>

          <View className="border border-slate-200 rounded-xl bg-slate-50 p-2.5 mb-3 items-center justify-center">
            {savedSignature ? (
              <View className="items-center">
                <Text className="text-[10px] font-semibold text-blue-600 mb-1">Fetched Profile Signature</Text>
                <Image source={{ uri: savedSignature }} style={{ width: 200, height: 54, resizeMode: 'contain' }} />
              </View>
            ) : (
              <Text className="text-[11px] text-slate-400">No profile signature saved yet (go to My Profile & Sign to add)</Text>
            )}
          </View>

          <Text className="mb-1 text-xs font-semibold text-slate-700">Approval Remarks (Optional)</Text>
          <TextInput
            value={comments}
            onChangeText={setComments}
            placeholder="Feasible and approved for implementation"
            placeholderTextColor="#94A3B8"
            className="border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 mb-5"
          />

          <View className="flex-row gap-2.5">
            <Pressable
              disabled={submitting}
              onPress={() => handleConfirm('REJECTED')}
              className="items-center flex-1 py-3 border border-red-300 rounded-xl bg-red-50"
            >
              <Text className="text-sm font-bold text-red-700">Reject</Text>
            </Pressable>
            <Pressable
              disabled={submitting}
              onPress={() => handleConfirm('APPROVED')}
              className="items-center flex-1 py-3 bg-blue-600 rounded-xl"
            >
              <Text className="text-sm font-bold text-white">{submitting ? 'Signing...' : 'Sign & Approve'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}