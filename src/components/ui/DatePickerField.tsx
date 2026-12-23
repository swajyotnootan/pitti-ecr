import React, { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react-native';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function toIsoDate(y: number, mZeroBased: number, d: number): string {
  return `${y}-${String(mZeroBased + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function getLocalTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

export function formatDisplayDate(iso?: string, placeholder = 'Select date'): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return placeholder;
  const [y, m, d] = iso.split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
}

export interface DatePickerFieldProps {
  label?: string;
  value?: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  clearable?: boolean;
  minDate?: string;
  maxDate?: string;
  compact?: boolean;
  containerClassName?: string;
}

export function DatePickerField({
  label,
  value = '',
  onChange,
  placeholder = 'Select date',
  required = false,
  disabled = false,
  clearable = false,
  minDate,
  maxDate,
  compact = false,
  containerClassName = '',
}: DatePickerFieldProps) {
  const [open, setOpen] = useState(false);

  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());

  const openPicker = () => {
    if (disabled) return;
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m] = value.split('-').map(Number);
      setViewYear(y);
      setViewMonth(m - 1);
    } else {
      const cur = new Date();
      setViewYear(cur.getFullYear());
      setViewMonth(cur.getMonth());
    }
    setOpen(true);
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array<null>(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  const todayIso = getLocalTodayIso();
  const isOutOfRange = (iso: string) =>
    (!!minDate && iso < minDate) || (!!maxDate && iso > maxDate);

  return (
    <View className={containerClassName}>
      {label ? (
        <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
          {label}
          {required ? ' *' : ''}
        </Text>
      ) : null}

      <Pressable
        disabled={disabled}
        onPress={openPicker}
        className={`flex-row items-center justify-between rounded-xl border ${
          compact ? 'px-2.5 py-2' : 'px-3.5 py-2.5'
        } ${
          disabled
            ? 'bg-slate-100 border-slate-200 opacity-70'
            : 'bg-white border-slate-300 hover:border-blue-500'
        }`}
      >
        <View className="flex-row items-center flex-1 min-w-0 gap-2">
          <Calendar size={compact ? 13 : 15} color={disabled ? '#94A3B8' : '#2563EB'} />
          <Text
            className={`${compact ? 'text-xs' : 'text-sm'} font-medium ${
              value ? 'text-slate-900' : 'text-slate-400'
            }`}
            numberOfLines={1}
          >
            {formatDisplayDate(value, placeholder)}
          </Text>
        </View>
        {!compact && value ? (
          <Text className="text-[11px] font-mono text-slate-400 ml-2">{value}</Text>
        ) : null}
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          className="items-center justify-center flex-1 p-4 bg-black/35"
          onPress={() => setOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full max-w-xs overflow-hidden bg-white border shadow-2xl rounded-2xl border-slate-200"
          >
            {/* Header */}
            <View className="flex-row items-center justify-between px-4 py-3 bg-slate-900">
              <Text className="text-xs font-bold tracking-wider uppercase text-slate-200">
                {label || 'Select Date'}
              </Text>
              <Pressable onPress={() => setOpen(false)} className="p-1 rounded-lg bg-slate-800">
                <X size={14} color="#CBD5E1" />
              </Pressable>
            </View>

            {/* Month & Year Controls */}
            <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-100">
              <View className="flex-row items-center gap-1">
                <Pressable
                  onPress={() => setViewYear((y) => y - 1)}
                  className="items-center justify-center h-8 px-2 rounded-lg bg-slate-100"
                >
                  <Text className="text-xs font-bold text-slate-600">«</Text>
                </Pressable>
                <Pressable
                  onPress={prevMonth}
                  className="items-center justify-center w-8 h-8 rounded-lg bg-slate-100"
                >
                  <ChevronLeft size={16} color="#334155" />
                </Pressable>
              </View>

              <Text className="text-sm font-bold text-slate-900">
                {MONTHS[viewMonth]} {viewYear}
              </Text>

              <View className="flex-row items-center gap-1">
                <Pressable
                  onPress={nextMonth}
                  className="items-center justify-center w-8 h-8 rounded-lg bg-slate-100"
                >
                  <ChevronRight size={16} color="#334155" />
                </Pressable>
                <Pressable
                  onPress={() => setViewYear((y) => y + 1)}
                  className="items-center justify-center h-8 px-2 rounded-lg bg-slate-100"
                >
                  <Text className="text-xs font-bold text-slate-600">»</Text>
                </Pressable>
              </View>
            </View>

            {/* Calendar Grid */}
            <View className="px-3 pt-3">
              <View className="flex-row mb-1">
                {WEEKDAYS.map((w) => (
                  <View key={w} className="items-center flex-1 py-1">
                    <Text className="text-[11px] font-bold text-slate-400">{w}</Text>
                  </View>
                ))}
              </View>

              <View className="gap-1 pb-3">
                {weeks.map((week, wIdx) => (
                  <View key={wIdx} className="flex-row">
                    {week.map((day, dIdx) => {
                      if (day === null) {
                        return <View key={dIdx} className="flex-1 h-9" />;
                      }
                      const iso = toIsoDate(viewYear, viewMonth, day);
                      const isSelected = value === iso;
                      const isToday = todayIso === iso;
                      const blocked = isOutOfRange(iso);
                      return (
                        <Pressable
                          key={dIdx}
                          disabled={blocked}
                          onPress={() => {
                            onChange(iso);
                            setOpen(false);
                          }}
                          className={`flex-1 h-9 rounded-lg items-center justify-center ${
                            blocked
                              ? 'opacity-30'
                              : isSelected
                              ? 'bg-blue-600'
                              : isToday
                              ? 'bg-blue-50 border border-blue-200'
                              : 'hover:bg-slate-100'
                          }`}
                        >
                          <Text
                            className={`text-xs font-semibold ${
                              isSelected
                                ? 'text-white'
                                : isToday
                                ? 'text-blue-700'
                                : 'text-slate-700'
                            }`}
                          >
                            {day}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            </View>

            {/* Footer */}
            <View className="flex-row items-center justify-between px-4 py-2.5 bg-slate-50 border-t border-slate-100">
              <View className="flex-row items-center gap-2">
                <Pressable
                  disabled={isOutOfRange(todayIso)}
                  onPress={() => {
                    onChange(todayIso);
                    setOpen(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200"
                >
                  <Text className="text-xs font-bold text-blue-700">Today</Text>
                </Pressable>
                {clearable && !!value && (
                  <Pressable
                    onPress={() => {
                      onChange('');
                      setOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-200/70"
                  >
                    <Text className="text-xs font-semibold text-slate-700">Clear</Text>
                  </Pressable>
                )}
              </View>
              <Pressable onPress={() => setOpen(false)} className="px-3 py-1.5 rounded-lg">
                <Text className="text-xs font-semibold text-slate-600">Cancel</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}