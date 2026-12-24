import './global.css';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Bell, CheckCheck, X } from 'lucide-react-native';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ToastProvider, useToast } from '@/context/ToastContext';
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

function formatNotifDateTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function QmsNavigator() {
  const { user, loading } = useAuth();
  const { showToast } = useToast();
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [selectedEcrId, setSelectedEcrId] = useState<number>(1);
  const [initialEcrTab, setInitialEcrTab] = useState<DetailTab | undefined>(undefined);
  const [initialForumGroupId, setInitialForumGroupId] = useState<number | undefined>(undefined);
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

    const openEcrForum = async (ecrId: number) => {
    try {
      const grp = await qmsApi.getForumGroupForEcr(ecrId);
      setInitialForumGroupId(grp.id);
      setRoute('forum');
    } catch (e: any) {
      showToast(e?.message || 'Only ECR participants can access this ECR forum', 'error');
    }
  };

  const handleOpenNotification = (n: {
    id: number;
    title: string;
    message: string;
    type: string;
    referenceId?: number;
    readFlag: boolean;
  }) => {
    if (!n.readFlag) {
      qmsApi.markNotificationRead(n.id).then(refreshNotifications).catch(() => {});
    }
    setNotifOpen(false);

    const t = (n.type || '').toUpperCase();
    const combined = `${n.title} ${n.message}`.toLowerCase();

    if (t === 'FORUM' || combined.includes('forum') || combined.includes('chat')) {
      setInitialForumGroupId(n.referenceId);
      setRoute('forum');
      return;
    }

    if (t === 'DRAWING' || t === 'ENGINEERING_ALERT') {
      setRoute('drawings');
      return;
    }

    if (t === 'SKILL_MATRIX') {
      setRoute('skill-matrix');
      return;
    }

    if (n.referenceId) {
      let targetTab: DetailTab | undefined = undefined;
      if (combined.includes('step 5') || combined.includes('approval required')) {
        targetTab = 'approvals';
      } else if (combined.includes('checklist')) {
        targetTab = 'checklist';
      } else if (combined.includes('training')) {
        targetTab = 'training';
      } else if (combined.includes('disposition') || combined.includes('implementation & checklist')) {
        targetTab = 'disposition';
            } else if (combined.includes('closed')) {
        setRoute('ecrs');
        return;
      } else if (
        combined.includes('sec 4') ||
        combined.includes('feasibility') ||
        combined.includes('rejected')
      ) {
        targetTab = 'overview';
      }
      openEcr(n.referenceId, targetTab);
      return;
    }

    setRoute('dashboard');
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
          <EcrListScreen
            plantCode={selectedPlant}
            onOpenEcr={openEcr}
            onOpenForum={openEcrForum}
          />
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
        {route === 'forum' && (
          <ForumScreen initialGroupId={initialForumGroupId} onOpenEcr={openEcr} />
        )}
                {route === 'users' && <UsersScreen />}
      </AppShell>

            <Modal
        visible={notifOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setNotifOpen(false)}
      >
        <Pressable
          onPress={() => setNotifOpen(false)}
          className="flex-row justify-end flex-1 bg-black/50"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full h-full max-w-sm overflow-hidden bg-white border-l shadow-2xl border-slate-200"
          >
            <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-slate-200 bg-slate-900">
              <View className="flex-row items-center gap-2">
                <Bell size={16} color="#38BDF8" />
                <Text className="text-sm font-bold text-white">
                  Notifications ({unreadCount})
                </Text>
              </View>
              <View className="flex-row items-center gap-2">
                {unreadCount > 0 && (
                  <Pressable
                    onPress={() => {
                      qmsApi.markAllNotificationsRead().then(refreshNotifications).catch(() => {});
                    }}
                    className="flex-row items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800"
                  >
                    <CheckCheck size={13} color="#38BDF8" />
                    <Text className="text-sky-300 text-[11px] font-semibold">Read All</Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => setNotifOpen(false)}
                  className="p-1.5 rounded-lg bg-slate-800"
                >
                  <X size={14} color="#CBD5E1" />
                </Pressable>
              </View>
            </View>

            <ScrollView
              className="flex-1 p-3 bg-slate-50"
              contentContainerStyle={{ gap: 8, paddingBottom: 24 }}
            >
              {notifications.length === 0 ? (
                <Text className="py-12 text-xs text-center text-slate-400">
                  No notifications yet.
                </Text>
              ) : (
                notifications.map((n) => (
                  <Pressable
                    key={n.id}
                    onPress={() => handleOpenNotification(n)}
                    className={`p-3.5 rounded-xl border ${
                      n.readFlag
                        ? 'bg-white border-slate-200 hover:border-slate-300'
                        : 'bg-sky-50 border-sky-200 hover:border-blue-300'
                    }`}
                  >
                    <View className="flex-row items-start justify-between gap-2">
                      <Text className="flex-1 text-xs font-bold text-slate-900">
                        {n.title}
                      </Text>
                      {!n.readFlag && (
                        <View className="w-2 h-2 mt-1 bg-blue-600 rounded-full" />
                      )}
                    </View>
                    <Text className="text-slate-600 text-[11px] mt-1 leading-4">
                      {n.message}
                    </Text>
                    <View className="flex-row items-center justify-between pt-2 mt-2 border-t border-slate-100">
                      <Text className="text-[10px] font-medium text-slate-400">
                        {formatNotifDateTime(n.createdAt)}
                      </Text>
                      <Text className="text-[10px] font-bold text-blue-600">
                        Open →
                      </Text>
                    </View>
                  </Pressable>
                ))
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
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
