import './global.css';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Bell, CheckCheck, X } from 'lucide-react-native';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { AppShell, NavRoute } from '@/components/layout/AppShell';
import { LoginScreen } from '@/screens/LoginScreen';
import { DashboardScreen } from '@/screens/DashboardScreen';
import { EcrListScreen } from '@/screens/EcrListScreen';
import { NewEcrWizardScreen } from '@/screens/NewEcrWizardScreen';
import { DetailTab, EcrDetailScreen } from '@/screens/EcrDetailScreen';
import { DrawingsVaultScreen } from '@/screens/DrawingsVaultScreen';
import { SkillMatrixScreen } from '@/screens/SkillMatrixScreen';
import { UsersScreen } from '@/screens/UsersScreen';
import { ForumScreen } from '@/screens/ForumScreen';
import { qmsApi } from '@/services/qmsApi';
import { initAudioUnlockListener, playNotificationSound } from '@/utils/notificationSound';

function QmsNavigator() {
  const { user, loading } = useAuth();
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [selectedEcrId, setSelectedEcrId] = useState<number>(1);
  const [initialEcrTab, setInitialEcrTab] = useState<DetailTab | undefined>(undefined);
  const [selectedPlant, setSelectedPlant] = useState<string>('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<
    {
      id: number;
      title: string;
      message: string;
      type: string;
      referenceId?: number;
      readFlag: boolean;
      createdAt: string;
    }[]
  >([]);

  const playedLoginSoundForUserRef = useRef<number | null>(null);
  const knownNotifIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    initAudioUnlockListener();
  }, []);

  const refreshNotifications = () => {
    if (!user) return;
    qmsApi
      .listNotifications()
      .then((list) => {
        setNotifications(list);

        const isFirstFetchForLogin = playedLoginSoundForUserRef.current !== user.id;
        if (isFirstFetchForLogin) {
          playedLoginSoundForUserRef.current = user.id;
          knownNotifIdsRef.current = new Set(list.map((n) => n.id));
          if (list.some((n) => !n.readFlag)) {
            playNotificationSound();
          }
          return;
        }

        const hasNewUnread = list.some(
          (n) => !n.readFlag && !knownNotifIdsRef.current.has(n.id)
        );
        list.forEach((n) => knownNotifIdsRef.current.add(n.id));
        if (hasNewUnread) {
          playNotificationSound();
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (!user) {
      playedLoginSoundForUserRef.current = null;
      knownNotifIdsRef.current.clear();
      setNotifications([]);
      return;
    }
    refreshNotifications();
    const timer = setInterval(refreshNotifications, 15000);
    return () => clearInterval(timer);
  }, [user?.id, route]);

  const unreadCount = notifications.filter((n) => !n.readFlag).length;

  if (loading) {
    return (
      <View className="items-center justify-center flex-1 bg-slate-950">
        <ActivityIndicator size="large" color="#DC2626" />
      </View>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  const openEcr = (id: number, targetTab?: DetailTab) => {
  setSelectedEcrId(id);
  setInitialEcrTab(targetTab);
  setRoute('ecr-detail');
};

  return (
    <>
      <AppShell
        activeRoute={route}
        onNavigate={setRoute}
        selectedPlant={selectedPlant}
        onSelectPlant={setSelectedPlant}
        unreadNotifications={unreadCount}
        onOpenNotifications={() => {
          refreshNotifications();
          setNotifOpen(true);
        }}
      >
        {route === 'dashboard' && (
          <DashboardScreen
            plantCode={selectedPlant}
            onOpenEcr={openEcr}
            onNewEcr={() => setRoute('new-ecr')}
            onViewAll={() => setRoute('ecrs')}
          />
        )}
        {route === 'ecrs' && (
          <EcrListScreen plantCode={selectedPlant} onOpenEcr={openEcr} />
        )}
              {route === 'new-ecr' && (
          <NewEcrWizardScreen selectedPlant={selectedPlant} onCreated={() => setRoute('ecrs')} />
        )}
        {route === 'ecr-detail' && (
  <EcrDetailScreen
    ecrId={selectedEcrId}
    initialTab={initialEcrTab}
    onBack={() => setRoute('ecrs')}
  />
)}
        {route === 'drawings' && <DrawingsVaultScreen />}
        {route === 'skill-matrix' && <SkillMatrixScreen plantCode={selectedPlant} />}
        {route === 'forum' && <ForumScreen />}
        {route === 'users' && <UsersScreen />}
      </AppShell>

      <Modal visible={notifOpen} transparent animationType="fade" onRequestClose={() => setNotifOpen(false)}>
        <View className="items-end justify-start flex-1 p-4 pt-16 bg-black/50">
          <View className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[75%]">
            <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
              <View className="flex-row items-center gap-2">
                <Bell size={16} color="#2563EB" />
                <Text className="text-sm font-bold text-slate-900">Notifications ({unreadCount})</Text>
              </View>
              <View className="flex-row items-center gap-2">
                {unreadCount > 0 && (
                  <Pressable
                    onPress={() => {
                      qmsApi.markAllNotificationsRead().then(refreshNotifications).catch(() => {});
                    }}
                    className="flex-row items-center gap-1 px-2 py-1 rounded-lg bg-sky-50"
                  >
                    <CheckCheck size={13} color="#2563EB" />
                    <Text className="text-blue-700 text-[11px] font-semibold">Read All</Text>
                  </Pressable>
                )}
                <Pressable onPress={() => setNotifOpen(false)} className="p-1 rounded-lg bg-slate-200">
                  <X size={14} color="#334155" />
                </Pressable>
              </View>
            </View>
            <ScrollView className="p-3" contentContainerStyle={{ gap: 8 }}>
              {notifications.length === 0 ? (
                <Text className="py-8 text-xs text-center text-slate-400">No notifications yet.</Text>
              ) : (
                notifications.map((n) => (
                  <Pressable
                    key={n.id}
                    onPress={() => {
                      if (!n.readFlag) {
                        qmsApi.markNotificationRead(n.id).then(refreshNotifications).catch(() => {});
                      }
                    }}
                    className={`p-3 rounded-xl border ${
                      n.readFlag ? 'bg-white border-slate-200' : 'bg-sky-50 border-sky-200'
                    }`}
                  >
                    <Text className="text-xs font-bold text-slate-900">{n.title}</Text>
                    <Text className="text-slate-600 text-[11px] mt-1">{n.message}</Text>
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ToastProvider>
        <AuthProvider>
          <StatusBar style="dark" />
          <QmsNavigator />
        </AuthProvider>
      </ToastProvider>
    </SafeAreaProvider>
  );
}
