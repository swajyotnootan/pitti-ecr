import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {
  Calendar,
  Camera,
  CheckCheck,
  CornerUpLeft,
  Download,
  FileAudio,
  MessageSquare,
  Mic,
  Paperclip,
  Search,
  Send,
  Shield,
  Users,
  Video,
  X,
} from 'lucide-react-native';
import { qmsApi } from '@/services/qmsApi';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

interface ForumGroup {
  id: number;
  name: string;
  description: string;
  ecrId?: number;
  ecrNumber?: string;
  systemGenerated: boolean;
  memberCount: number;
  lastMessageAt?: string;
}

interface ForumMessage {
  id: number;
  groupId: number;
  senderName: string;
  senderRole: string;
  content: string;
  createdAt: string;
}

const REACTIONS = ['👍', '✅', '🔥', '👀'];

function formatDateTime(iso?: string): string {
  if (!iso) return 'Just now';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function ForumScreen() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [groups, setGroups] = useState<ForumGroup[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<ForumGroup | null>(null);
  const [messages, setMessages] = useState<ForumMessage[]>([]);
  const [reactions, setReactions] = useState<Record<number, Record<string, number>>>({});
  const [replyTo, setReplyTo] = useState<ForumMessage | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    qmsApi.listForumGroups()
      .then((res) => {
        setGroups(res);
        if (res.length > 0 && !selectedGroup) {
          setSelectedGroup(res[0]);
        }
      })
      .catch(() => showToast('Failed to load workflow forum groups', 'error'));
  }, []);

  useEffect(() => {
    if (!selectedGroup) return;
    qmsApi.listForumMessages(selectedGroup.id)
      .then(setMessages)
      .catch(() => {});
  }, [selectedGroup]);

  const sendText = async (textToSend: string) => {
    if (!selectedGroup || !textToSend.trim()) return;
    setSending(true);
    const payload = replyTo
      ? `↩ Replying to ${replyTo.senderName} ("${replyTo.content.slice(0, 40)}"): ${textToSend.trim()}`
      : textToSend.trim();
    try {
      const msg = await qmsApi.sendForumMessage(selectedGroup.id, payload);
      setMessages((prev) => [...prev, msg]);
      setDraft('');
      setReplyTo(null);
    } catch (e: any) {
      showToast(e?.message || 'Could not send message', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleAttach = async (label: string, type: string | string[]) => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type, copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      await sendText(`📎 [${label}: ${asset.name}]`);
      showToast(`${label} shared in chat`, 'success');
    } catch {
      showToast(`Could not attach ${label.toLowerCase()}`, 'error');
    }
  };

  const handleVoiceToText = () => {
    if (Platform.OS !== 'web') {
      showToast('Voice-to-text is available on Web browsers', 'info');
      return;
    }
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Browser does not support Speech Recognition', 'error');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setDraft((prev) => (prev ? `${prev} ${transcript}` : transcript));
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleExportChat = () => {
    if (!selectedGroup) return;
    const lines = [
      `PITTI QMS WORKFLOW CHAT EXPORT`,
      `Group: ${selectedGroup.name}`,
      `Exported: ${new Date().toLocaleString()}`,
      `----------------------------------------`,
      ...messages.map((m) => `[${formatDateTime(m.createdAt)}] ${m.senderName} (${m.senderRole}): ${m.content}`),
    ].join('\n');

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedGroup.name.replace(/[^a-z0-9]/gi, '_')}_chat.txt`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Chat exported as .txt', 'success');
    } else {
      showToast('Chat export ready', 'info');
    }
  };

  const toggleReaction = (msgId: number, emoji: string) => {
    setReactions((prev) => {
      const current = prev[msgId] || {};
      const nextCount = (current[emoji] || 0) + 1;
      return { ...prev, [msgId]: { ...current, [emoji]: nextCount } };
    });
  };

  const filteredGroups = groups.filter((g) =>
    !searchQuery.trim() || g.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredMessages = messages.filter((m) =>
    !searchQuery.trim() ||
    m.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
    m.senderName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <View className="flex-1 bg-slate-50 flex-row">
      <View className="w-72 md:w-80 bg-white border-r border-slate-200 p-4">
        <View className="flex-row items-center gap-2 mb-3">
          <MessageSquare size={18} color="#2563EB" />
          <Text className="text-slate-900 font-bold text-base">Workflow Groups</Text>
        </View>
        <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 mb-3 gap-2">
          <Search size={14} color="#64748B" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search chats or groups..."
            className="flex-1 text-xs text-slate-900"
          />
        </View>
        <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
          <View className="gap-2">
            {filteredGroups.map((g) => {
              const active = selectedGroup?.id === g.id;
              return (
                <Pressable
                  key={g.id}
                  onPress={() => setSelectedGroup(g)}
                  className={`p-3.5 rounded-xl border ${
                    active ? 'bg-sky-50 border-blue-500' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <View className="flex-row items-center justify-between mb-1">
                    <Text className={`text-xs font-bold flex-1 ${active ? 'text-blue-700' : 'text-slate-900'}`} numberOfLines={1}>
                      {g.name}
                    </Text>
                    {g.systemGenerated && (
                      <View className="bg-blue-100 px-1.5 py-0.5 rounded">
                        <Text className="text-[9px] font-bold text-blue-700">AUTO</Text>
                      </View>
                    )}
                  </View>
                  <Text className="text-[11px] text-slate-500" numberOfLines={2}>
                    {g.description}
                  </Text>
                  <View className="flex-row items-center gap-1 mt-2">
                    <Users size={11} color="#64748B" />
                    <Text className="text-[10px] text-slate-500">{g.memberCount} members</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>

      <View className="flex-1 flex-col">
        {selectedGroup ? (
          <>
            <View className="bg-white border-b border-slate-200 px-5 py-3.5 flex-row items-center justify-between gap-2">
              <View className="flex-1">
                <Text className="text-slate-900 font-bold text-base">{selectedGroup.name}</Text>
                <Text className="text-slate-500 text-xs">{selectedGroup.description}</Text>
              </View>
              <View className="flex-row items-center gap-2">
                <Pressable
                  onPress={() => sendText(`📅 CFT Review Scheduled: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`)}
                  className="flex-row items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200"
                >
                  <Calendar size={13} color="#1E293B" />
                  <Text className="text-slate-700 text-xs font-semibold">Calendar</Text>
                </Pressable>
                <Pressable
                  onPress={handleExportChat}
                  className="flex-row items-center gap-1.5 bg-sky-50 px-3 py-1.5 rounded-lg border border-sky-200"
                >
                  <Download size={13} color="#2563EB" />
                  <Text className="text-blue-700 text-xs font-semibold">Export</Text>
                </Pressable>
                <View className="hidden md:flex flex-row items-center gap-1.5 bg-sky-50 px-3 py-1.5 rounded-full border border-sky-200">
                  <Shield size={12} color="#2563EB" />
                  <Text className="text-blue-700 text-xs font-semibold">System Workflow</Text>
                </View>
              </View>
            </View>

            <ScrollView className="flex-1 p-5" contentContainerStyle={{ gap: 12 }}>
              {filteredMessages.length === 0 ? (
                <View className="py-12 items-center">
                  <Text className="text-slate-400 text-sm">No messages yet. Start the workflow discussion!</Text>
                </View>
              ) : (
                filteredMessages.map((m) => {
                  const isMe = m.senderName === user?.fullName;
                  const msgReacts = reactions[m.id] || {};
                  return (
                    <View
                      key={m.id}
                      className={`max-w-[78%] p-3.5 rounded-2xl border ${
                        isMe ? 'self-end bg-blue-600 border-blue-600' : 'self-start bg-white border-slate-200'
                      }`}
                    >
                      <View className="flex-row items-center justify-between gap-3 mb-1">
                        <Text className={`text-[10px] font-bold ${isMe ? 'text-sky-100' : 'text-blue-600'}`}>
                          {m.senderName} • {m.senderRole}
                        </Text>
                        <View className="flex-row items-center gap-1">
                          <Text className={`text-[9px] ${isMe ? 'text-sky-200' : 'text-slate-400'}`}>
                            {formatDateTime(m.createdAt)}
                          </Text>
                          {isMe && <CheckCheck size={12} color="#BAE6FD" />}
                        </View>
                      </View>
                      <Text className={`text-sm ${isMe ? 'text-white' : 'text-slate-800'}`}>
                        {m.content}
                      </Text>
                      <View className="flex-row items-center justify-between gap-2 mt-2">
                        <View className="flex-row items-center gap-1.5">
                          {REACTIONS.map((emoji) => {
                            const count = msgReacts[emoji] || 0;
                            return (
                              <Pressable
                                key={emoji}
                                onPress={() => toggleReaction(m.id, emoji)}
                                className={`px-1.5 py-0.5 rounded-full flex-row items-center gap-0.5 ${
                                  count > 0 ? 'bg-sky-100' : isMe ? 'bg-blue-500/40' : 'bg-slate-100'
                                }`}
                              >
                                <Text className="text-[11px]">{emoji}</Text>
                                {count > 0 && <Text className="text-[10px] font-bold text-slate-800">{count}</Text>}
                              </Pressable>
                            );
                          })}
                        </View>
                        <Pressable
                          onPress={() => setReplyTo(m)}
                          className={`flex-row items-center gap-1 px-2 py-0.5 rounded-full ${
                            isMe ? 'bg-blue-500/40' : 'bg-slate-100'
                          }`}
                        >
                          <CornerUpLeft size={11} color={isMe ? '#E0F2FE' : '#475569'} />
                          <Text className={`text-[10px] font-semibold ${isMe ? 'text-sky-100' : 'text-slate-600'}`}>Reply</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>

            {replyTo && (
              <View className="bg-sky-50 border-t border-sky-200 px-4 py-2 flex-row items-center justify-between">
                <View className="flex-1">
                  <Text className="text-blue-700 text-[10px] font-bold">Replying to {replyTo.senderName}</Text>
                  <Text className="text-slate-600 text-xs" numberOfLines={1}>{replyTo.content}</Text>
                </View>
                <Pressable onPress={() => setReplyTo(null)} className="p-1">
                  <X size={14} color="#475569" />
                </Pressable>
              </View>
            )}

            <View className="bg-white border-t border-slate-200 p-3 flex-row items-center gap-2">
              <Pressable
                onPress={() => handleAttach('Attachment', '*/*')}
                className="p-2.5 rounded-xl bg-slate-100 border border-slate-200"
              >
                <Paperclip size={16} color="#334155" />
              </Pressable>
              <Pressable
                onPress={() => handleAttach('Photo', 'image/*')}
                className="p-2.5 rounded-xl bg-slate-100 border border-slate-200"
              >
                <Camera size={16} color="#334155" />
              </Pressable>
              <Pressable
                onPress={() => handleAttach('Video', 'video/*')}
                className="p-2.5 rounded-xl bg-slate-100 border border-slate-200"
              >
                <Video size={16} color="#334155" />
              </Pressable>
              <Pressable
                onPress={() => handleAttach('Audio', 'audio/*')}
                className="p-2.5 rounded-xl bg-slate-100 border border-slate-200"
              >
                <FileAudio size={16} color="#334155" />
              </Pressable>
              <Pressable
                onPress={handleVoiceToText}
                className={`p-2.5 rounded-xl border ${listening ? 'bg-blue-600 border-blue-600' : 'bg-slate-100 border-slate-200'}`}
              >
                <Mic size={16} color={listening ? '#FFFFFF' : '#334155'} />
              </Pressable>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={() => sendText(draft)}
                placeholder={listening ? 'Listening...' : 'Write a message to this workflow group...'}
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900"
              />
              <Pressable
                onPress={() => sendText(draft)}
                disabled={sending || !draft.trim()}
                className="bg-blue-600 px-4 py-2.5 rounded-xl flex-row items-center gap-1.5"
              >
                <Send size={15} color="#FFFFFF" />
                <Text className="text-white text-xs font-bold">Send</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <View className="flex-1 items-center justify-center">
            <Text className="text-slate-400 text-sm">Select a workflow group to view chats</Text>
          </View>
        )}
      </View>
    </View>
  );
}
