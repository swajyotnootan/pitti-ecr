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
  const [pin, setPin] = useState('');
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
      await onSubmit(pin, comments, decision);
      setPin('');
      setComments('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black/60 items-center justify-center p-4">
        <View className="w-full max-w-md bg-white rounded-2xl p-6 border border-slate-200 shadow-xl">
          <View className="flex-row items-center justify-between mb-4">
            <View className="flex-row items-center gap-2.5">
              <View className="w-9 h-9 rounded-xl bg-sky-50 items-center justify-center">
                <ShieldCheck size={20} color="#2563EB" />
              </View>
              <View>
                <Text className="text-slate-900 font-bold text-base">Electronic Signature</Text>
                <Text className="text-slate-500 text-xs">{ecrNumber} • {departmentTitle}</Text>
              </View>
            </View>
            <Pressable onPress={onClose} className="p-1.5 rounded-lg bg-slate-100">
              <X size={16} color="#475569" />
            </Pressable>
          </View>

          <Text className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200 mb-3">
            Per Rule D5, re-authentication binds a SHA-256 cryptographic signature hash to this ECR snapshot so any later tampering is detectable. (Demo PIN: 1234)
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

          <Text className="text-xs font-semibold text-slate-700 mb-1">Signature PIN or Account Password</Text>
          <TextInput value={pin} onChangeText={setPin} secureTextEntry placeholder="Enter PIN (e.g. 1234)" className="border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm mb-3" />

          <Text className="text-xs font-semibold text-slate-700 mb-1">Approval Remarks (Optional)</Text>
          <TextInput value={comments} onChangeText={setComments} placeholder="Feasible and approved for implementation" className="border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm mb-5" />

          <View className="flex-row gap-2.5">
            <Pressable disabled={submitting || !pin} onPress={() => handleConfirm('REJECTED')} className="flex-1 py-3 rounded-xl border border-red-300 bg-red-50 items-center">
              <Text className="text-red-700 font-bold text-sm">Reject</Text>
            </Pressable>
            <Pressable disabled={submitting || !pin} onPress={() => handleConfirm('APPROVED')} className={`flex-1 py-3 rounded-xl items-center ${pin ? 'bg-slate-900' : 'bg-slate-300'}`}>
              <Text className="text-white font-bold text-sm">{submitting ? 'Signing...' : 'Sign & Approve'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
