import React, { createContext, useCallback, useContext, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';

type ToastTone = 'success' | 'error' | 'info';

interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = Date.now();
    setToast({ id, message, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      <View className="flex-1">
        {children}
        {toast && (
          <Animated.View
            entering={FadeInUp.duration(220)}
            exiting={FadeOutUp.duration(180)}
            className="absolute top-10 right-4 left-4 md:left-auto md:w-96 z-50"
          >
            <View
              className={`flex-row items-center gap-3 px-4 py-3.5 rounded-xl shadow-lg border ${
                toast.tone === 'success'
                  ? 'bg-emerald-950 border-emerald-700'
                  : toast.tone === 'error'
                  ? 'bg-red-950 border-red-700'
                  : 'bg-slate-900 border-slate-700'
              }`}
            >
              {toast.tone === 'success' ? (
                <CheckCircle2 size={18} color="#34D399" />
              ) : toast.tone === 'error' ? (
                <AlertCircle size={18} color="#F87171" />
              ) : (
                <Info size={18} color="#60A5FA" />
              )}
              <Text className="text-white text-sm font-medium flex-1">{toast.message}</Text>
            </View>
          </Animated.View>
        )}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
