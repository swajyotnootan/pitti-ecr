import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Check, ChevronDown, Eye, EyeOff, Lock, Search, ShieldCheck, User, X } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { qmsApi } from '@/services/qmsApi';
import { unlockNotificationAudio } from '@/utils/notificationSound';

type LoginAccountOption = {
  username: string;
  label: string;
  subtitle?: string;
};

const FALLBACK_ACCOUNTS: LoginAccountOption[] = [
  { username: 'admin', label: 'Admin (All Access)' },
  { username: 'vamshi', label: 'Vamshi (Quality)' },
  { username: 'senthil', label: 'Senthilnathan (HOD QA)' },
  { username: 'umesh', label: 'Umesh B (Engineering Manager)' },
  { username: 'nagi.reddy', label: 'Nagi Reddy (Plant Head)' },
  { username: 'sourav', label: 'Sourav (Engineering)' },
  { username: 'marketing', label: 'Rajesh (Marketing)' },
  { username: 'purchase', label: 'Anil (Purchase)' },
];

const SNOWFLAKES = Array.from({ length: 20 }, (_, i) => ({
  id: i,
  left: `${(i * 5.2 + 2) % 96}%`,
  size: (i % 3) + 3,
  duration: 6000 + (i % 5) * 1800,
  delay: (i % 6) * 700,
}));

function SnowfallOverlay() {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      {SNOWFLAKES.map((flake) => {
        const anim = useRef(new Animated.Value(-20)).current;
        useEffect(() => {
          const loop = Animated.loop(
            Animated.sequence([
              Animated.delay(flake.delay),
              Animated.timing(anim, {
                toValue: 900,
                duration: flake.duration,
                easing: Easing.linear,
                useNativeDriver: true,
              }),
            ])
          );
          loop.start();
          return () => loop.stop();
        }, [anim, flake.delay, flake.duration]);

        return (
          <Animated.View
            key={flake.id}
            style={{
              position: 'absolute',
              left: flake.left as any,
              width: flake.size,
              height: flake.size,
              borderRadius: flake.size,
              backgroundColor: 'white',
              transform: [{ translateY: anim }],
            }}
          />
        );
      })}
    </View>
  );
}

export function LoginScreen() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const [username, setUsername] = useState('vamshi');
  const [password, setPassword] = useState('Pitti@2026');
  const [showPassword, setShowPassword] = useState(false);
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [accounts, setAccounts] = useState<LoginAccountOption[]>(FALLBACK_ACCOUNTS);
  const [hoveredRole, setHoveredRole] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    qmsApi
      .listLoginDirectory()
      .then((list) => {
        if (list.length > 0) {
          setAccounts(
            list.map((u) => ({
              username: u.username,
              label: `${u.fullName} (${u.role})`,
              subtitle: `@${u.username} • ${u.department}${u.plantCode ? ` • ${u.plantCode}` : ''}`,
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  const selectedAccount = accounts.find(
    (a) => a.username.toLowerCase() === username.trim().toLowerCase()
  );

  const filteredAccounts = accounts.filter((acc) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      acc.label.toLowerCase().includes(q) ||
      acc.username.toLowerCase().includes(q) ||
      (acc.subtitle || '').toLowerCase().includes(q)
    );
  });

   const handleLogin = async () => {
    if (!username.trim() || !password.trim()) return;
    unlockNotificationAudio();
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      showToast('Signed in to Pitti QMS', 'success');
    } catch (e: any) {
      showToast(e.message || 'Sign in failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View className="flex-1 bg-slate-950">
      <SnowfallOverlay />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }}>
        <View className="w-full max-w-md self-center bg-white border border-slate-200 rounded-3xl p-7 shadow-2xl">
          <View className="items-center mb-6">
            <View className="w-14 h-14 rounded-2xl bg-blue-600 items-center justify-center mb-3 shadow-md">
              <ShieldCheck size={28} color="#FFFFFF" />
            </View>
            <Text className="text-slate-900 text-xl font-bold tracking-tight">PITTI ENGINEERING QMS</Text>
            <Text className="text-blue-600 text-xs font-semibold mt-1">Engineering Change Request • MSMFT:F:1602</Text>
          </View>

                    <Text className="text-slate-700 text-xs font-semibold mb-1.5">
            Select User ({accounts.length})
          </Text>
          <Pressable
            onPress={() => {
              setUserSearch('');
              setRoleDropdownOpen(true);
            }}
            className="flex-row items-center justify-between bg-slate-50 border border-slate-300 hover:border-blue-500 rounded-xl px-3.5 py-2.5 mb-3"
          >
            <Text className="text-slate-900 text-xs font-semibold" numberOfLines={1}>
              {selectedAccount ? selectedAccount.label : 'Select a user...'}
            </Text>
            <ChevronDown size={16} color="#2563EB" />
          </Pressable>

          <Text className="text-slate-700 text-xs font-semibold mb-1.5">Username</Text>
          <View className="flex-row items-center bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 mb-3 gap-2.5">
            <User size={16} color="#2563EB" />
            <TextInput
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              placeholder="Enter username"
              placeholderTextColor="#94A3B8"
              className="flex-1 text-slate-900 text-sm"
            />
          </View>

          <Text className="text-slate-700 text-xs font-semibold mb-1.5">Password</Text>
          <View className="flex-row items-center bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 mb-5 gap-2.5">
            <Lock size={16} color="#2563EB" />
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              placeholder="Enter password"
              placeholderTextColor="#94A3B8"
              className="flex-1 text-slate-900 text-sm"
            />
            <Pressable onPress={() => setShowPassword((s) => !s)} className="p-1">
              {showPassword ? <EyeOff size={16} color="#64748B" /> : <Eye size={16} color="#64748B" />}
            </Pressable>
          </View>

          <Pressable
            onPress={handleLogin}
            disabled={submitting}
            className="bg-blue-600 hover:bg-blue-700 py-3.5 rounded-xl items-center shadow-md"
          >
            <Text className="text-white font-bold text-sm">
              {submitting ? 'Signing in...' : 'Sign In to QMS'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={roleDropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setRoleDropdownOpen(false)}
      >
        <Pressable
          onPress={() => setRoleDropdownOpen(false)}
          className="flex-1 bg-black/60 items-center justify-center p-4"
        >
          <Pressable
            onPress={() => {}}
            className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
                       <View className="px-4 py-3 border-b border-slate-200 flex-row items-center justify-between bg-slate-50">
              <Text className="text-slate-900 font-bold text-sm">Select QMS User</Text>
              <Pressable onPress={() => setRoleDropdownOpen(false)} className="p-1 rounded-lg bg-slate-200">
                <X size={14} color="#334155" />
              </Pressable>
            </View>
            <View className="px-3 py-2.5 border-b border-slate-100 bg-slate-50">
              <View className="flex-row items-center gap-2 bg-white border border-slate-300 rounded-lg px-3 h-[36px]">
                <Search size={14} color="#64748B" />
                <TextInput
                  value={userSearch}
                  onChangeText={setUserSearch}
                  placeholder="Search by name, username, role, or plant..."
                  placeholderTextColor="#94A3B8"
                  className="flex-1 text-xs text-slate-900"
                />
              </View>
            </View>
            <ScrollView style={{ maxHeight: 340 }}>
              {filteredAccounts.length === 0 ? (
                <Text className="py-6 text-xs text-center text-slate-400">
                  No matching users found.
                </Text>
              ) : (
                filteredAccounts.map((acc) => {
                  const active = acc.username.toLowerCase() === username.trim().toLowerCase();
                  const hovered = hoveredRole === acc.username;
                  return (
                    <Pressable
                      key={acc.username}
                      onHoverIn={() => setHoveredRole(acc.username)}
                      onHoverOut={() => setHoveredRole(null)}
                      onPress={() => {
                        setUsername(acc.username);
                        setRoleDropdownOpen(false);
                      }}
                      className={`px-4 py-2.5 border-b border-slate-100 flex-row items-center justify-between ${
                        active || hovered ? 'bg-sky-50' : 'bg-white'
                      }`}
                    >
                      <View className="flex-1 pr-2">
                        <Text
                          className={`text-xs font-semibold ${
                            active || hovered ? 'text-blue-700' : 'text-slate-800'
                          }`}
                        >
                          {acc.label}
                        </Text>
                        {acc.subtitle ? (
                          <Text className="text-[11px] text-slate-500 mt-0.5">{acc.subtitle}</Text>
                        ) : null}
                      </View>
                      {active && <Check size={15} color="#2563EB" />}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
