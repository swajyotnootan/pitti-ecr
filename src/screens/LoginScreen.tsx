import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Check, ChevronDown, Eye, EyeOff, Lock, ShieldCheck, User, X } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

const DEMO_ACCOUNTS = [
  { username: 'admin', label: 'Admin (All Access)', pass: 'Pitti@2026' },
  { username: 'vamshi', label: 'Vamshi (Quality)', pass: 'Pitti@2026' },
  { username: 'senthil', label: 'Senthilnathan (HOD QA)', pass: 'Pitti@2026' },
  { username: 'umesh', label: 'Umesh B (Engineering Manager)', pass: 'Pitti@2026' },
  { username: 'nagi.reddy', label: 'Nagi Reddy (Plant Head)', pass: 'Pitti@2026' },
  { username: 'sourav', label: 'Sourav (Engineering)', pass: 'Pitti@2026' },
  { username: 'marketing', label: 'Rajesh (Marketing)', pass: 'Pitti@2026' },
  { username: 'purchase', label: 'Anil (Purchase)', pass: 'Pitti@2026' },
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
  const [hoveredRole, setHoveredRole] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedDemo = DEMO_ACCOUNTS.find((a) => a.username === username);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) return;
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

          <Text className="text-slate-700 text-xs font-semibold mb-1.5">Quick Demo Role</Text>
          <Pressable
            onPress={() => setRoleDropdownOpen(true)}
            className="flex-row items-center justify-between bg-slate-50 border border-slate-300 hover:border-blue-500 rounded-xl px-3.5 py-2.5 mb-3"
          >
            <Text className="text-slate-900 text-xs font-semibold">
              {selectedDemo ? selectedDemo.label : 'Select a demo role...'}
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
              <Text className="text-slate-900 font-bold text-sm">Select Demo Role</Text>
              <Pressable onPress={() => setRoleDropdownOpen(false)} className="p-1 rounded-lg bg-slate-200">
                <X size={14} color="#334155" />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 320 }}>
              {DEMO_ACCOUNTS.map((acc) => {
                const active = acc.username === username;
                const hovered = hoveredRole === acc.username;
                return (
                  <Pressable
                    key={acc.username}
                    onHoverIn={() => setHoveredRole(acc.username)}
                    onHoverOut={() => setHoveredRole(null)}
                    onPress={() => {
                      setUsername(acc.username);
                      setPassword(acc.pass);
                      setRoleDropdownOpen(false);
                    }}
                    className={`px-4 py-3 border-b border-slate-100 flex-row items-center justify-between ${
                      active || hovered ? 'bg-sky-50' : 'bg-white'
                    }`}
                  >
                    <Text className={`text-xs font-semibold ${active || hovered ? 'text-blue-700' : 'text-slate-800'}`}>
                      {acc.label}
                    </Text>
                    {active && <Check size={15} color="#2563EB" />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
