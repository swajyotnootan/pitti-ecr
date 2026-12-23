import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Award,
  Bell,
  Building2,
  Check,
  ChevronDown,
  ClipboardList,
  FilePlus2,
  FolderGit2,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Users,
  X,
} from 'lucide-react-native';
import { useResponsive } from '@/hooks/useResponsive';
import { useAuth } from '@/context/AuthContext';
import { Plant, UserRole } from '@/types/qms';
import { MyProfileModal } from '@/components/profile/MyProfileModal';
import { onPlantsChanged, qmsApi } from '@/services/qmsApi';

const QMS_LOGO = require('../../../assets/QsutraQMSAppLogo.png');

// ─── Logo sizing config (change here to resize logo everywhere) ──────────
const LOGO_CONFIG = {
  expandedWidth: 210,      // logo width when sidebar is open (fits inside 256px sidebar with padding)
  expandedMaxHeight: 28,   // cap height so it doesn't get too tall
  aspectRatio: 0.34,       // height = width * aspectRatio (tune if your PNG is taller/wider)
  collapsedWidth: 44,      // square fallback when sidebar is collapsed
};
// ─────────────────────────────────────────────────────────────────────────

export type NavRoute =
  | 'dashboard'
  | 'ecrs'
  | 'new-ecr'
  | 'ecr-detail'
  | 'drawings'
  | 'skill-matrix'
  | 'forum'
  | 'users';

interface AppShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  selectedPlant: string;
  onSelectPlant: (plant: string) => void;
  unreadNotifications?: number;
  onOpenNotifications?: () => void;
  children: React.ReactNode;
}

const ALL_ROLES: UserRole[] = [
  'MARKETING', 'QUALITY', 'HOD_QA', 'ENGINEERING', 'ENGINEERING_MGR',
  'PLANT_HEAD', 'PRODUCTION', 'PURCHASE', 'HSE', 'GM', 'SALES', 'ADMIN',
];

const NAV_ITEMS: {
  key: NavRoute;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  roles: UserRole[];
}[] = [
  { key: 'dashboard', label: 'Command Center', shortLabel: 'Home', icon: LayoutDashboard, roles: ALL_ROLES },
  { key: 'ecrs', label: 'ECR Register', shortLabel: 'ECRs', icon: ClipboardList, roles: ALL_ROLES },
  { key: 'new-ecr', label: 'Raise ECR', shortLabel: 'Raise', icon: FilePlus2, roles: ['MARKETING', 'SALES', 'QUALITY', 'HOD_QA', 'ENGINEERING', 'ENGINEERING_MGR', 'PRODUCTION', 'PLANT_HEAD', 'GM', 'ADMIN'] },
  { key: 'drawings', label: 'Drawing Vault', shortLabel: 'Vault', icon: FolderGit2, roles: ['ENGINEERING', 'ENGINEERING_MGR', 'QUALITY', 'HOD_QA', 'PRODUCTION', 'PLANT_HEAD', 'GM', 'ADMIN'] },
  { key: 'skill-matrix', label: 'Skill & Audit', shortLabel: 'Skills', icon: Award, roles: ['QUALITY', 'HOD_QA', 'PRODUCTION', 'HSE', 'PLANT_HEAD', 'GM', 'ADMIN'] },
  { key: 'forum', label: 'Workflow Forum', shortLabel: 'Forum', icon: MessageSquare, roles: ALL_ROLES },
  { key: 'users', label: 'Users & Flow', shortLabel: 'Users', icon: Users, roles: ['ADMIN', 'PLANT_HEAD', 'GM', 'HOD_QA'] },
];

/**
 * Horizontal logo that preserves aspect ratio.
 * Uses LOGO_CONFIG for sizing; collapsed mode renders a small square.
 */
function QmsLogo({
  width,
  maxHeight,
  collapsed = false,
}: {
  width?: number;
  maxHeight?: number;
  collapsed?: boolean;
}) {
  const w = width ?? (collapsed ? LOGO_CONFIG.collapsedWidth : LOGO_CONFIG.expandedWidth);
  const h = collapsed
    ? LOGO_CONFIG.collapsedWidth
    : Math.min(w * LOGO_CONFIG.aspectRatio, maxHeight ?? LOGO_CONFIG.expandedMaxHeight);

  return (
    <View style={{ width: w, height: h }} className="items-center justify-center overflow-hidden">
      <Image
        source={QMS_LOGO}
        style={{ width: '100%', height: '100%' }}
        resizeMode="contain"
      />
    </View>
  );
}

export function AppShell({
  activeRoute,
  onNavigate,
  selectedPlant,
  onSelectPlant,
  unreadNotifications = 0,
  onOpenNotifications,
  children,
}: AppShellProps) {
  const { isDesktop } = useResponsive();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const sidebarWidth = useRef(new Animated.Value(256)).current;

  const auth = useAuth();
  const { user, logout, canInitiateEcr } = auth;
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [avatarHovered, setAvatarHovered] = useState(false);
  const [plants, setPlants] = useState<Plant[]>([]);
  const [plantsLoaded, setPlantsLoaded] = useState(false);
  const [plantDropdownOpen, setPlantDropdownOpen] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    qmsApi
      .getMyProfile()
      .then((p) => (auth as any).updateCurrentUser?.(p))
      .catch(() => {});
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    const loadPlants = () => {
      qmsApi
        .listPlants()
        .then((list) => {
          setPlants((list || []).filter((p) => p.active !== false));
          setPlantsLoaded(true);
        })
        .catch(() => {});
    };
    loadPlants();
    return onPlantsChanged(loadPlants);
  }, [user?.id]);

  useEffect(() => {
    if (plantsLoaded && selectedPlant && !plants.some((p) => p.code === selectedPlant)) {
      onSelectPlant('');
    }
  }, [plantsLoaded, plants, selectedPlant, onSelectPlant]);

  const initials = (user?.fullName || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  useEffect(() => {
    Animated.timing(sidebarWidth, {
      toValue: collapsed ? 78 : 256,
      duration: 240,
      useNativeDriver: false,
    }).start();
  }, [collapsed, sidebarWidth]);

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (item.key === 'new-ecr' && !canInitiateEcr) return false;
    if (!user?.role) return true;
    return item.roles.includes(user.role);
  });

  const renderSidebarContent = (onCloseDrawer?: () => void, isCollapsed = false) => (
    <View className="justify-between flex-1 px-3 py-5 bg-slate-950">
      <View>
        {/* Logo + Title + Subtitle stacked, centered */}
        <View className="relative items-center justify-center px-2 pt-2 pb-3 mb-6">
          <QmsLogo collapsed={isCollapsed} />

          {!isCollapsed && (
            <View className="items-center mt-2">
              {/* <Text className="text-base font-semibold tracking-tight text-white">
                PITTI QMS 
              </Text> */}
              <Text className="text-sky-300 text-[11px] font-medium mt-0.5">
                MSMFT:F:1602 • REV 01
              </Text>
            </View>
          )}

          {onCloseDrawer ? (
            <Pressable
              onPress={onCloseDrawer}
              className="absolute top-1 right-1 p-1.5 rounded-lg bg-slate-800"
            >
              <X size={18} color="#CBD5E1" />
            </Pressable>
          ) : null}
        </View>

        <View className="gap-1.5">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              activeRoute === item.key ||
              (activeRoute === 'ecr-detail' && item.key === 'ecrs');
            return (
              <Pressable
                key={item.key}
                onPress={() => {
                  onNavigate(item.key);
                  onCloseDrawer?.();
                }}
                className={`flex-row items-center ${isCollapsed ? 'justify-center px-2' : 'gap-3 px-3.5'} py-3 rounded-xl ${
                  active ? 'bg-blue-600' : 'bg-transparent hover:bg-slate-900'
                }`}
              >
                <Icon size={18} color={active ? '#FFFFFF' : '#94A3B8'} />
                {!isCollapsed && (
                  <Text className={`text-sm font-semibold ${active ? 'text-white' : 'text-slate-300'}`}>
                    {item.label}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="border-t border-slate-800 pt-4 px-1.5">
        <View className={`flex-row items-center ${isCollapsed ? 'justify-center' : 'gap-3'} mb-3`}>
          {/* Profile Photo on Left + Edit Badge + Hover Tooltip */}
          <View className="relative" style={{ zIndex: avatarHovered ? 50 : 1 }}>
            <Pressable
              accessibilityLabel="Edit My Profile & Signature"
              onPress={() => {
                setProfileModalOpen(true);
                onCloseDrawer?.();
              }}
              onHoverIn={() => setAvatarHovered(true)}
              onHoverOut={() => setAvatarHovered(false)}
              className="items-center justify-center overflow-visible border w-11 h-11 rounded-xl bg-slate-800 border-slate-700"
            >
              <View className="items-center justify-center overflow-hidden w-11 h-11 rounded-xl">
                {user?.profileImage ? (
                  <Image
                    source={{ uri: user.profileImage }}
                    style={{ width: 44, height: 44 }}
                    resizeMode="cover"
                  />
                ) : (
                  <Text className="text-xs font-bold text-sky-300">{initials}</Text>
                )}
              </View>
              <View className="absolute items-center justify-center w-5 h-5 bg-blue-600 border-2 rounded-full -bottom-1 -right-1 border-slate-950">
                <Pencil size={10} color="#FFFFFF" />
              </View>
            </Pressable>

            {avatarHovered && (
              <View
                pointerEvents="none"
                className="absolute left-0 bottom-full mb-2 px-2.5 py-1 rounded-md bg-slate-800 border border-slate-700 shadow-lg"
                style={{ zIndex: 100 }}
              >
                <Text className="text-[10px] font-semibold text-white whitespace-nowrap" numberOfLines={1}>
                  Edit Profile & Signature
                </Text>
              </View>
            )}
          </View>

          {!isCollapsed && (
            <View className="flex-1 min-w-0">
              <Text className="text-sm font-semibold text-white" numberOfLines={1}>
                {user?.fullName}
              </Text>
              <Text className="text-sky-400 text-xs mt-0.5" numberOfLines={1}>
                {user?.role} • {user?.plantCode}
              </Text>
            </View>
          )}
        </View>

        <Pressable
          onPress={logout}
          className={`flex-row items-center ${isCollapsed ? 'justify-center' : 'gap-2'} py-2 px-3 rounded-lg bg-slate-900 border border-slate-800`}
        >
          <LogOut size={15} color="#60A5FA" />
          {!isCollapsed && <Text className="text-xs font-semibold text-sky-300">Sign Out</Text>}
        </Pressable>
      </View>
    </View>
  );

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <View className="flex-row flex-1">
        {isDesktop && (
          <Animated.View style={{ width: sidebarWidth }} className="overflow-hidden border-r border-slate-800">
            {renderSidebarContent(undefined, collapsed)}
          </Animated.View>
        )}

        <View className="flex-1">
          <View className="flex-row items-center justify-between gap-2 px-4 py-3 bg-white border-b border-slate-200 md:px-6">
            <View className="flex-row items-center gap-2.5">
              {isDesktop ? (
                <Pressable
                  onPress={() => setCollapsed((c) => !c)}
                  className="items-center justify-center border w-9 h-9 rounded-xl bg-slate-100 border-slate-200"
                >
                  {collapsed ? <PanelLeftOpen size={18} color="#1E293B" /> : <PanelLeftClose size={18} color="#1E293B" />}
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => setDrawerOpen(true)}
                  className="items-center justify-center w-9 h-9 rounded-xl bg-slate-950"
                >
                  <Menu size={18} color="#FFFFFF" />
                </Pressable>
              )}
              <View>
                <Text className="text-base font-bold text-slate-900">Pitti Engineering Limited</Text>
                <Text className="text-xs text-slate-500">
                  {user?.fullName} ({user?.role}) • ECR Control
                </Text>
              </View>
            </View>

            <View className="flex-row items-center gap-2">
              <Pressable
                onPress={() => setPlantDropdownOpen((o) => !o)}
                className={`flex-row items-center gap-2 px-3 py-1.5 rounded-xl border ${
                  selectedPlant
                    ? 'bg-blue-600 border-blue-600'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Building2 size={14} color={selectedPlant ? '#FFFFFF' : '#475569'} />
                <Text
                  className={`text-xs font-semibold ${
                    selectedPlant ? 'text-white' : 'text-slate-700'
                  }`}
                  numberOfLines={1}
                >
                  {selectedPlant || 'All Plants'}
                </Text>
                <ChevronDown size={14} color={selectedPlant ? '#FFFFFF' : '#64748B'} />
              </Pressable>

              <Pressable
                onPress={onOpenNotifications}
                className="relative items-center justify-center ml-1 border w-9 h-9 rounded-xl bg-sky-50 border-sky-200"
              >
                <Bell size={17} color="#2563EB" />
                {unreadNotifications > 0 && (
                  <View className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 items-center justify-center">
                    <Text className="text-white text-[10px] font-bold">
                      {unreadNotifications > 99 ? '99+' : unreadNotifications}
                    </Text>
                  </View>
                )}
              </Pressable>

              {!isDesktop && (
                <Pressable onPress={logout} className="p-2 ml-1 rounded-lg bg-slate-100">
                  <LogOut size={16} color="#2563EB" />
                </Pressable>
              )}
            </View>
          </View>

          <View className="flex-1">{children}</View>

          {!isDesktop && (
            <View className="flex-row justify-around px-1 py-2 bg-white border-t border-slate-200">
              {visibleNav.slice(0, 5).map((item) => {
                const Icon = item.icon;
                const active =
                  activeRoute === item.key ||
                  (activeRoute === 'ecr-detail' && item.key === 'ecrs');
                return (
                  <Pressable key={item.key} onPress={() => onNavigate(item.key)} className="items-center px-2 py-1">
                    <Icon size={19} color={active ? '#2563EB' : '#64748B'} />
                    <Text className={`text-[10px] font-semibold mt-1 ${active ? 'text-blue-600' : 'text-slate-500'}`}>
                      {item.shortLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </View>

      <Modal visible={drawerOpen} transparent animationType="fade" onRequestClose={() => setDrawerOpen(false)}>
        <View className="flex-row flex-1 bg-black/50">
          <View className="h-full w-72">{renderSidebarContent(() => setDrawerOpen(false), false)}</View>
          <Pressable className="flex-1" onPress={() => setDrawerOpen(false)} />
        </View>
      </Modal>

      <Modal
        visible={plantDropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPlantDropdownOpen(false)}
      >
        <Pressable
          className="items-end justify-start flex-1 pt-14 pr-14 md:pr-16 bg-black/15"
          onPress={() => setPlantDropdownOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
          >
            <View className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Filter by Plant ({plants.length})
              </Text>
            </View>
            <ScrollView className="max-h-72 p-1.5">
              <Pressable
                onPress={() => {
                  onSelectPlant('');
                  setPlantDropdownOpen(false);
                }}
                className={`flex-row items-center justify-between px-3 py-2.5 rounded-xl ${
                  selectedPlant === '' ? 'bg-blue-50' : 'hover:bg-slate-50'
                }`}
              >
                <View>
                  <Text
                    className={`text-xs font-bold ${
                      selectedPlant === '' ? 'text-blue-700' : 'text-slate-800'
                    }`}
                  >
                    All Plants
                  </Text>
                  <Text className="text-[10px] text-slate-500">Show records across all plants</Text>
                </View>
                {selectedPlant === '' && <Check size={15} color="#2563EB" />}
              </Pressable>

              {plants.map((p) => {
                const active = selectedPlant === p.code;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      onSelectPlant(p.code);
                      setPlantDropdownOpen(false);
                    }}
                    className={`flex-row items-center justify-between px-3 py-2.5 rounded-xl mt-0.5 ${
                      active ? 'bg-blue-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <View className="flex-1 pr-2">
                      <Text
                        className={`text-xs font-bold ${
                          active ? 'text-blue-700' : 'text-slate-800'
                        }`}
                        numberOfLines={1}
                      >
                        {p.code}
                      </Text>
                      {(p.name || p.location) && (
                        <Text className="text-[10px] text-slate-500" numberOfLines={1}>
                          {[p.name, p.location].filter(Boolean).join(' • ')}
                        </Text>
                      )}
                    </View>
                    {active && <Check size={15} color="#2563EB" />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <MyProfileModal
        visible={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
    </SafeAreaView>
  );
}