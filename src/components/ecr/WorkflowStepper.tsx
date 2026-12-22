import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { EcrStatus } from '@/types/qms';

const STAGES: { key: EcrStatus; label: string }[] = [
  { key: 'DRAFT', label: 'Initiated' },
  { key: 'FEASIBILITY_REVIEW', label: 'Feasibility' },
  { key: 'PENDING_APPROVAL', label: 'Approvals' },
  { key: 'IMPLEMENTATION', label: 'Checklist & Cut-off' },
  { key: 'TRAINING', label: 'Training' },
  { key: 'CLOSED', label: 'Closed' },
];

export function WorkflowStepper({ status }: { status: EcrStatus }) {
  const currentIdx = STAGES.findIndex((s) => s.key === status);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View className="flex-row items-center py-2 px-1">
        {STAGES.map((stage, idx) => {
          const completed = status === 'CLOSED' ? true : idx < currentIdx;
          const active = idx === currentIdx && status !== 'CLOSED';
          return (
            <View key={stage.key} className="flex-row items-center">
              <View className="items-center">
                <View
                  className={`w-8 h-8 rounded-full items-center justify-center border-2 ${
                    completed
                      ? 'bg-emerald-600 border-emerald-600'
                      : active
                      ? 'bg-red-600 border-red-600'
                      : 'bg-white border-slate-300'
                  }`}
                >
                  {completed ? (
                    <Check size={15} color="#FFFFFF" />
                  ) : (
                    <Text className={`text-xs font-bold ${active ? 'text-white' : 'text-slate-500'}`}>
                      {idx + 1}
                    </Text>
                  )}
                </View>
                <Text
                  className={`text-[11px] font-semibold mt-1.5 ${
                    completed ? 'text-emerald-700' : active ? 'text-red-600' : 'text-slate-400'
                  }`}
                >
                  {stage.label}
                </Text>
              </View>
              {idx < STAGES.length - 1 && (
                <View className={`w-8 md:w-12 h-0.5 mx-1.5 -mt-4 ${completed ? 'bg-emerald-500' : 'bg-slate-200'}`} />
              )}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}
