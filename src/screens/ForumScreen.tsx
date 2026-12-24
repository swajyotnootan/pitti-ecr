import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import type { EmojiClickData } from 'emoji-picker-react';
import {
  Ban,
  Calendar,
  Camera,
  CheckCheck,
  CornerUpLeft,
  Download,
  FileAudio,
  FileText,
  MessageSquare,
  Mic,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Send,
  Smile,
  SmilePlus,
  Square,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react-native';
import { qmsApi } from '@/services/qmsApi';

const WebEmojiPicker: any =
  Platform.OS === 'web' ? require('emoji-picker-react').default : null;
import { getStoredToken } from '@/services/apiClient';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

interface ForumMember {
  id: number;
  fullName: string;
  role: string;
  department: string;
  profileImage?: string;
  ecrRoles: string[];
}

interface ForumGroup {
  id: number;
  name: string;
  description: string;
  ecrId?: number;
  ecrNumber?: string;
  status?: string;
  plantCode?: string;
  systemGenerated: boolean;
  memberCount: number;
  lastMessageAt?: string;
  members?: ForumMember[];
}

interface ReactionSummary {
  emoji: string;
  count: number;
  reactedByMe: boolean;
}

interface ForumMessage {
  id: number;
  groupId: number;
  senderId: number;
  senderName: string;
  senderRole: string;
  senderProfileImage?: string;
  content: string;
  mediaType: 'TEXT' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';
  mediaFileName?: string;
  mediaContentType?: string;
  mediaSize?: number;
  hasMedia: boolean;
  replyToSender?: string;
  replyToPreview?: string;
  reactions?: ReactionSummary[];
  edited?: boolean;
  editedAt?: string;
  deleted?: boolean;
  createdAt: string;
}

const WHATSAPP_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '✅'];
const MODIFY_WINDOW_MS = 15 * 60 * 1000;

function canModifyMessage(createdAt?: string): boolean {
  if (!createdAt) return false;
  const t = new Date(createdAt).getTime();
  if (Number.isNaN(t)) return false;
  return Date.now() - t <= MODIFY_WINDOW_MS;
}

function formatDateTime(iso?: string): string {
  if (!iso) return 'Just now';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function ProfileAvatar({
  uri,
  name,
  size = 34,
}: {
  uri?: string | null;
  name: string;
  size?: number;
}) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2 }}
      className="items-center justify-center overflow-hidden border shadow-xs bg-slate-800 border-slate-200 shrink-0"
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: size, height: size }}
          resizeMode="cover"
        />
      ) : (
        <Text className="text-[11px] font-extrabold text-white">
          {getInitials(name)}
        </Text>
      )}
    </View>
  );
}

function AuthenticatedMediaCard({
  msg,
  isMe,
  onZoomImage,
}: {
  msg: ForumMessage;
  isMe: boolean;
  onZoomImage: (blobUrl: string, fileName?: string) => void;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loadingMedia, setLoadingMedia] = useState(false);

  useEffect(() => {
    if (!msg.hasMedia) return;
    let active = true;
    let createdUrl: string | null = null;
    setLoadingMedia(true);

    (async () => {
      try {
        const token = await getStoredToken();
        const resp = await fetch(qmsApi.forumMediaUrl(msg.id), {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!resp.ok) return;
        const blob = await resp.blob();
        createdUrl = URL.createObjectURL(blob);
        if (active) setBlobUrl(createdUrl);
      } catch {
        // ignore load failure
      } finally {
        if (active) setLoadingMedia(false);
      }
    })();

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [msg.id, msg.hasMedia]);

  const handleDownload = async () => {
    try {
      let url = blobUrl;
      let revokeAfter = false;
      if (!url) {
        const token = await getStoredToken();
        const resp = await fetch(qmsApi.forumMediaUrl(msg.id), {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!resp.ok) return;
        const blob = await resp.blob();
        url = URL.createObjectURL(blob);
        revokeAfter = true;
      }
      if (Platform.OS === 'web' && typeof document !== 'undefined' && url) {
        const a = document.createElement('a');
        a.href = url;
        a.download = msg.mediaFileName || `ecr-media-${msg.id}`;
        a.click();
        if (revokeAfter) URL.revokeObjectURL(url);
      }
    } catch {
      // ignore download error
    }
  };

  if (!msg.hasMedia) return null;

  if (loadingMedia) {
    return (
      <View className="flex-row items-center gap-2 px-4 py-3 my-1 rounded-xl bg-black/10">
        <ActivityIndicator size="small" color={isMe ? '#FFFFFF' : '#2563EB'} />
        <Text className={`text-xs ${isMe ? 'text-sky-100' : 'text-slate-500'}`}>
          Loading {msg.mediaType.toLowerCase()}...
        </Text>
      </View>
    );
  }

  if (msg.mediaType === 'IMAGE' && blobUrl) {
    return (
      <View className="my-1.5 gap-1.5">
        <Pressable
          onPress={() => onZoomImage(blobUrl, msg.mediaFileName)}
          className="overflow-hidden border rounded-xl border-black/10 bg-slate-950"
        >
          <Image
            source={{ uri: blobUrl }}
            style={{ width: 250, height: 185 }}
            resizeMode="cover"
          />
        </Pressable>
              <View className="flex-row items-center justify-between">
          <Text
            className={`text-[10px] flex-1 pr-2 ${isMe ? 'text-slate-200' : 'text-slate-500'}`}
            numberOfLines={1}
          >
            {msg.mediaFileName} {msg.mediaSize ? `• ${formatBytes(msg.mediaSize)}` : ''}
          </Text>
          <Pressable onPress={handleDownload} className="flex-row items-center gap-1">
            <Download size={12} color="#2563EB" />
            <Text className={`text-[10px] font-bold text-blue-600`}>
              Save
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (msg.mediaType === 'VIDEO' && blobUrl && Platform.OS === 'web') {
    return (
      <View className="my-1.5 gap-1.5">
        <View className="overflow-hidden bg-black rounded-xl">
          {React.createElement('video', {
            src: blobUrl,
            controls: true,
            playsInline: true,
            style: { width: 280, maxHeight: 210, borderRadius: 12, display: 'block' },
          })}
        </View>
               <View className="flex-row items-center justify-between">
          <Text className="text-[10px] flex-1 pr-2 text-slate-500" numberOfLines={1}>
            {msg.mediaFileName} {msg.mediaSize ? `• ${formatBytes(msg.mediaSize)}` : ''}
          </Text>
          <Pressable onPress={handleDownload} className="flex-row items-center gap-1">
            <Download size={12} color="#2563EB" />
            <Text className="text-[10px] font-bold text-blue-600">Download</Text>
          </Pressable>
        </View>
      </View>
    );
  }

    if (msg.mediaType === 'AUDIO' && blobUrl && Platform.OS === 'web') {
    return (
      <View
        className={`my-1.5 p-2.5 rounded-xl border ${
          isMe ? 'bg-white/90 border-sky-200' : 'bg-slate-50 border-slate-200'
        }`}
      >
        <View className="flex-row items-center gap-2 mb-1.5">
          <Mic size={13} color="#2563EB" />
          <Text className="text-[11px] font-semibold flex-1 text-slate-800" numberOfLines={1}>
            {msg.mediaFileName || 'Voice Note'}
          </Text>
          <Pressable onPress={handleDownload}>
            <Download size={13} color="#475569" />
          </Pressable>
        </View>
        {React.createElement('audio', {
          src: blobUrl,
          controls: true,
          style: { width: 250, height: 34 },
        })}
      </View>
    );
  }

  // Document / Generic Attachment card
  const ext = msg.mediaFileName?.split('.').pop()?.toUpperCase() || 'FILE';
  return (
    <Pressable
      onPress={handleDownload}
      className={`my-1.5 p-3 rounded-xl border flex-row items-center gap-3 ${
        isMe ? 'bg-white/90 border-sky-200' : 'bg-slate-50 border-slate-200'
      }`}
    >
      <View className="items-center justify-center border border-blue-200 rounded-lg w-9 h-9 bg-blue-50">
        <FileText size={16} color="#2563EB" />
      </View>
      <View className="flex-1 min-w-0">
        <Text className="text-xs font-bold text-slate-900" numberOfLines={1}>
          {msg.mediaFileName || 'Attachment'}
        </Text>
        <Text className="text-[10px] mt-0.5 text-slate-500">
          {ext} {msg.mediaSize ? `• ${formatBytes(msg.mediaSize)}` : ''}
        </Text>
      </View>
      <Download size={15} color="#2563EB" />
    </Pressable>
  );
}

export function ForumScreen({
  initialGroupId,
  onOpenEcr,
}: {
  initialGroupId?: number;
  onOpenEcr?: (ecrId: number) => void;
} = {}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [groups, setGroups] = useState<ForumGroup[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<ForumGroup | null>(null);
  const [messages, setMessages] = useState<ForumMessage[]>([]);
   const [reactionPickerMsgId, setReactionPickerMsgId] = useState<number | null>(null);
  const [emojiLibraryTarget, setEmojiLibraryTarget] = useState<
    { mode: 'REACT'; messageId: number } | { mode: 'COMPOSER' } | null
  >(null);
  const [replyTo, setReplyTo] = useState<ForumMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ForumMessage | null>(null);
  const [deleteTargetMsg, setDeleteTargetMsg] = useState<ForumMessage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [zoomMedia, setZoomMedia] = useState<{ url: string; fileName?: string } | null>(null);


    // Auto-scroll chat to newest message
  const messagesScrollRef = useRef<ScrollView>(null);
  const prevMsgCountRef = useRef(0);
  const prevGroupIdRef = useRef<number | null>(null);
  const autoScrollUntilRef = useRef(0);

  useEffect(() => {
    const groupChanged = prevGroupIdRef.current !== (selectedGroup?.id ?? null);
    const addedMessage = messages.length > prevMsgCountRef.current;
    prevGroupIdRef.current = selectedGroup?.id ?? null;
    prevMsgCountRef.current = messages.length;

    if (groupChanged || addedMessage) {
      autoScrollUntilRef.current = Date.now() + 700;
      setTimeout(() => {
        messagesScrollRef.current?.scrollToEnd({ animated: !groupChanged });
      }, 60);
    }
  }, [messages.length, selectedGroup?.id]);

   // Jump-to-replied-message tracking
  const messageYPositionsRef = useRef<Record<number, number>>({});
  const [highlightedMsgId, setHighlightedMsgId] = useState<number | null>(null);

  const jumpToQuotedMessage = (replyMsg: ForumMessage) => {
    if (!replyMsg.replyToSender) return;
    const cleanPreview = (replyMsg.replyToPreview || '').replace(/\.\.\.$/, '').trim().toLowerCase();

    // Find the closest earlier message matching sender + text/media preview
    const candidates = filteredMessages.filter((cand) => cand.id < replyMsg.id);
    const target =
      [...candidates].reverse().find((cand) => {
        if (cand.senderName !== replyMsg.replyToSender) return false;
        if (!cleanPreview) return true;
        const candContent = (
          cand.content || `[${cand.mediaType}] ${cand.mediaFileName || ''}`
        )
          .trim()
          .toLowerCase();
        return (
          candContent.startsWith(cleanPreview) ||
          cleanPreview.startsWith(candContent.slice(0, 40)) ||
          (!!cand.mediaFileName && cleanPreview.includes(cand.mediaFileName.toLowerCase()))
        );
      }) ||
      [...candidates].reverse().find((cand) => cand.senderName === replyMsg.replyToSender);

    if (!target) {
      showToast('Original message not found in current view', 'info');
      return;
    }

    const targetY = messageYPositionsRef.current[target.id];
    if (typeof targetY === 'number') {
      messagesScrollRef.current?.scrollTo({
        y: Math.max(0, targetY - 24),
        animated: true,
      });
    }
    setHighlightedMsgId(target.id);
    setTimeout(() => {
      setHighlightedMsgId((cur) => (cur === target.id ? null : cur));
    }, 1800);
  };

  // Live Voice Recorder state
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<any>(null);

  // Live Camera (Photo & Video) Capture Modal state
  const [captureMode, setCaptureMode] = useState<'PHOTO' | 'VIDEO' | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [recordingVideo, setRecordingVideo] = useState(false);
  const [videoSeconds, setVideoSeconds] = useState(0);
  const [capturedPreview, setCapturedPreview] = useState<{
    url: string;
    blob: Blob;
    fileName: string;
    mimeType: string;
    mediaType: 'IMAGE' | 'VIDEO';
  } | null>(null);
  const liveVideoRef = useRef<any>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const liveVideoRecorderRef = useRef<MediaRecorder | null>(null);
  const liveVideoChunksRef = useRef<Blob[]>([]);
  const liveRecTimerRef = useRef<any>(null);

  useEffect(() => {
    qmsApi
      .listForumGroups()
      .then((res) => {
        setGroups(res);
        if (res.length > 0) {
          const target = initialGroupId
            ? res.find((g) => g.id === initialGroupId)
            : undefined;
          if (target) {
            setSelectedGroup(target);
          } else if (!selectedGroup) {
            setSelectedGroup(res[0]);
          }
        }
      })
      .catch(() => showToast('Failed to load workflow forum groups', 'error'));
  }, []);

  useEffect(() => {
    if (!initialGroupId || groups.length === 0) return;
    const match = groups.find((g) => g.id === initialGroupId);
    if (match) setSelectedGroup(match);
  }, [initialGroupId, groups]);

  useEffect(() => {
    if (!selectedGroup) return;
    const fetchMsgs = () => {
      qmsApi
        .listForumMessages(selectedGroup.id)
        .then(setMessages)
        .catch(() => {});
    };
    fetchMsgs();
    const timer = setInterval(fetchMsgs, 8000);
    return () => clearInterval(timer);
  }, [selectedGroup?.id]);

    const sendText = async (textToSend: string) => {
    if (!selectedGroup || !textToSend.trim()) return;
    setSending(true);
    try {
      if (editingMsg) {
        const updated = await qmsApi.editForumMessage(editingMsg.id, textToSend.trim());
        setMessages((prev) => prev.map((m) => (m.id === editingMsg.id ? updated : m)));
        setEditingMsg(null);
        setDraft('');
        setEmojiLibraryTarget(null);
        showToast('Message updated', 'success');
        return;
      }

      const replyPreview = replyTo
        ? replyTo.content || `[${replyTo.mediaType}] ${replyTo.mediaFileName || ''}`
        : undefined;
      const msg = await qmsApi.sendForumMessage(
        selectedGroup.id,
        textToSend.trim(),
        replyTo?.senderName,
        replyPreview
      );
      setMessages((prev) => [...prev, msg]);
      setDraft('');
      setReplyTo(null);
      setEmojiLibraryTarget(null);
    } catch (e: any) {
      showToast(e?.message || 'Could not send message', 'error');
    } finally {
      setSending(false);
    }
  };

  const confirmDeleteMessage = async () => {
    if (!deleteTargetMsg) return;
    setDeleting(true);
    try {
      const updated = await qmsApi.deleteForumMessage(deleteTargetMsg.id);
      setMessages((prev) => prev.map((m) => (m.id === deleteTargetMsg.id ? updated : m)));
      if (editingMsg?.id === deleteTargetMsg.id) {
        setEditingMsg(null);
        setDraft('');
      }
      setDeleteTargetMsg(null);
      showToast('Message deleted for everyone', 'success');
    } catch (e: any) {
      showToast(e?.message || 'Could not delete message', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const uploadPickedMedia = async (
    fileOrBlob: File | Blob | any,
    fileName: string,
    mimeType: string,
    mediaType: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT',
    caption?: string
  ) => {
    if (!selectedGroup) return;
    setUploadingMedia(true);
    try {
      const form = new FormData();
      if (Platform.OS === 'web') {
        const fileObj =
          fileOrBlob instanceof File
            ? fileOrBlob
            : new File([fileOrBlob], fileName, { type: mimeType });
        form.append('file', fileObj);
      } else {
        form.append('file', {
          uri: fileOrBlob.uri,
          name: fileName,
          type: mimeType,
        } as any);
      }
      form.append('mediaType', mediaType);
      if (caption?.trim()) form.append('caption', caption.trim());
      if (replyTo) {
        form.append('replyToSender', replyTo.senderName);
        form.append(
          'replyToPreview',
          replyTo.content || `[${replyTo.mediaType}] ${replyTo.mediaFileName || ''}`
        );
      }

      const msg = await qmsApi.sendForumMedia(selectedGroup.id, form);
      setMessages((prev) => [...prev, msg]);
      setDraft('');
      setReplyTo(null);
      showToast(`${mediaType.charAt(0) + mediaType.slice(1).toLowerCase()} shared`, 'success');
    } catch (e: any) {
      showToast(e?.message || 'Media upload failed', 'error');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleAttach = async (
    mediaType: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT',
    mimeFilter: string | string[]
  ) => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: mimeFilter,
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const fileSource = Platform.OS === 'web' && (asset as any).file ? (asset as any).file : asset;
      await uploadPickedMedia(
        fileSource,
        asset.name || 'attachment',
        asset.mimeType || 'application/octet-stream',
        mediaType,
        draft
      );
    } catch {
      showToast('Could not attach media', 'error');
    }
  };

    const pickSupportedMime = (candidates: string[]): string => {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
      return '';
    }
    return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  };

  const stopLiveCameraStream = () => {
    clearInterval(liveRecTimerRef.current);
    if (liveVideoRecorderRef.current && liveVideoRecorderRef.current.state !== 'inactive') {
      try {
        liveVideoRecorderRef.current.stop();
      } catch {}
    }
    liveVideoRecorderRef.current = null;
    if (liveStreamRef.current) {
      liveStreamRef.current.getTracks().forEach((t) => t.stop());
      liveStreamRef.current = null;
    }
    setRecordingVideo(false);
    setVideoSeconds(0);
  };

  const closeCaptureModal = () => {
    stopLiveCameraStream();
    if (capturedPreview?.url) {
      URL.revokeObjectURL(capturedPreview.url);
    }
    setCapturedPreview(null);
    setCameraError(null);
    setCaptureMode(null);
  };

  const startLiveCameraPreview = async (mode: 'PHOTO' | 'VIDEO') => {
    if (Platform.OS !== 'web') {
      await handleAttach(mode === 'PHOTO' ? 'IMAGE' : 'VIDEO', mode === 'PHOTO' ? 'image/*' : 'video/*');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      showToast('Camera requires localhost or HTTPS in browser. Opening file picker instead.', 'info');
      await handleAttach(mode === 'PHOTO' ? 'IMAGE' : 'VIDEO', mode === 'PHOTO' ? 'image/*' : 'video/*');
      return;
    }

    stopLiveCameraStream();
    if (capturedPreview?.url) URL.revokeObjectURL(capturedPreview.url);
    setCapturedPreview(null);
    setCameraError(null);
    setCaptureMode(mode);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: mode === 'VIDEO',
      });
      liveStreamRef.current = stream;
      setTimeout(() => {
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          liveVideoRef.current.play?.().catch(() => {});
        }
      }, 60);
    } catch (err: any) {
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Camera/Mic permission was denied in browser settings.'
          : err?.name === 'NotFoundError'
          ? 'No camera device detected on this system.'
          : err?.message || 'Unable to start live camera.';
      setCameraError(msg);
    }
  };

  const captureLivePhoto = () => {
    const videoEl = liveVideoRef.current as HTMLVideoElement | null;
    if (!videoEl || videoEl.videoWidth === 0) {
      showToast('Camera preview is still initializing', 'info');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          showToast('Failed to capture photo frame', 'error');
          return;
        }
        const ts = new Date().toISOString().slice(11, 19).replace(/:/g, '-');
        const url = URL.createObjectURL(blob);
        stopLiveCameraStream();
        setCapturedPreview({
          url,
          blob,
          fileName: `LivePhoto_${ts}.png`,
          mimeType: 'image/png',
          mediaType: 'IMAGE',
        });
      },
      'image/png',
      0.92
    );
  };

  const toggleLiveVideoRecording = () => {
    if (!liveStreamRef.current) return;

    if (recordingVideo && liveVideoRecorderRef.current) {
      liveVideoRecorderRef.current.stop();
      clearInterval(liveRecTimerRef.current);
      setRecordingVideo(false);
      return;
    }

    try {
      const chosenMime = pickSupportedMime([
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ]);
      const recorder = chosenMime
        ? new MediaRecorder(liveStreamRef.current, { mimeType: chosenMime })
        : new MediaRecorder(liveStreamRef.current);

      liveVideoChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) liveVideoChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const finalMime = recorder.mimeType || chosenMime || 'video/webm';
        const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(liveVideoChunksRef.current, { type: finalMime });
        if (blob.size === 0) {
          showToast('Recorded video was empty. Try recording for at least 1 second.', 'error');
          return;
        }
        const ts = new Date().toISOString().slice(11, 19).replace(/:/g, '-');
        const url = URL.createObjectURL(blob);
        if (liveStreamRef.current) {
          liveStreamRef.current.getTracks().forEach((t) => t.stop());
          liveStreamRef.current = null;
        }
        setCapturedPreview({
          url,
          blob,
          fileName: `LiveVideo_${ts}.${ext}`,
          mimeType: finalMime,
          mediaType: 'VIDEO',
        });
      };

      liveVideoRecorderRef.current = recorder;
      recorder.start(250);
      setVideoSeconds(0);
      setRecordingVideo(true);
      liveRecTimerRef.current = setInterval(() => setVideoSeconds((s) => s + 1), 1000);
    } catch (e: any) {
      showToast(`Video recording error: ${e?.message || 'Unsupported browser codec'}`, 'error');
    }
  };

  const handleSendCapturedMedia = async () => {
    if (!capturedPreview) return;
    const item = capturedPreview;
    await uploadPickedMedia(item.blob, item.fileName, item.mimeType, item.mediaType, draft);
    closeCaptureModal();
  };

  const toggleVoiceRecording = async () => {
    if (Platform.OS !== 'web') {
      showToast('Live voice recording is supported in Web browsers', 'info');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      showToast('Microphone requires localhost or HTTPS in browser', 'error');
      return;
    }

    if (recordingVoice && recorderRef.current) {
      recorderRef.current.stop();
      setRecordingVoice(false);
      clearInterval(recTimerRef.current);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chosenMime = pickSupportedMime([
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ]);
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const finalMime = recorder.mimeType || chosenMime || 'audio/webm';
        const ext = finalMime.includes('mp4') ? 'm4a' : finalMime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(audioChunksRef.current, { type: finalMime });
        if (blob.size > 0) {
          const ts = new Date().toISOString().slice(11, 19).replace(/:/g, '-');
          await uploadPickedMedia(blob, `VoiceNote_${ts}.${ext}`, finalMime, 'AUDIO');
        } else {
          showToast('Voice recording was empty — hold/record at least 1 second', 'error');
        }
        setRecordingSeconds(0);
      };
      recorderRef.current = recorder;
      recorder.start(250);
      setRecordingSeconds(0);
      setRecordingVoice(true);
      recTimerRef.current = setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    } catch (err: any) {
      const reason =
        err?.name === 'NotAllowedError'
          ? 'Microphone permission denied in browser'
          : err?.name === 'NotFoundError'
          ? 'No microphone device found'
          : err?.message || 'Microphone unavailable';
      showToast(reason, 'error');
    }
  };

  const handleExportChat = () => {
    if (!selectedGroup) return;
    const lines = [
      `PITTI QMS WORKFLOW CHAT EXPORT`,
      `Group: ${selectedGroup.name}`,
      `Exported: ${new Date().toLocaleString()}`,
      `----------------------------------------`,
      ...messages.map(
        (m) =>
          `[${formatDateTime(m.createdAt)}] ${m.senderName} (${m.senderRole}): ${
            m.hasMedia ? `[${m.mediaType}: ${m.mediaFileName}] ` : ''
          }${m.content}`
      ),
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
    }
  };

    const handleReactMessage = async (msgId: number, emoji: string) => {
    setReactionPickerMsgId(null);
    try {
      const updated = await qmsApi.reactForumMessage(msgId, emoji);
      setMessages((prev) => prev.map((m) => (m.id === msgId ? updated : m)));
    } catch (e: any) {
      showToast(e?.message || 'Could not update reaction', 'error');
    }
  };

  const filteredGroups = groups.filter(
    (g) => !searchQuery.trim() || g.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredMessages = messages.filter(
    (m) =>
      !searchQuery.trim() ||
      m.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.senderName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (m.mediaFileName || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <View className="flex-row flex-1 bg-slate-50">
      {/* Left Sidebar: Per-ECR Groups */}
      <View className="p-4 bg-white border-r w-72 md:w-80 border-slate-200">
        <View className="flex-row items-center gap-2 mb-3">
          <MessageSquare size={18} color="#2563EB" />
          <Text className="text-base font-bold text-slate-900">ECR Forum Groups</Text>
        </View>
        <View className="flex-row items-center gap-2 px-3 py-2 mb-3 border bg-slate-50 border-slate-200 rounded-xl">
          <Search size={14} color="#64748B" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search ECR groups or messages..."
            className="flex-1 text-xs text-slate-900"
          />
        </View>
        <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
          <View className="gap-2">
            {filteredGroups.length === 0 ? (
              <Text className="py-6 text-xs text-center text-slate-400">
                No ECR groups assigned to your account yet.
              </Text>
            ) : (
              filteredGroups.map((g) => {
                const active = selectedGroup?.id === g.id;
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => {
                      setSelectedGroup(g);
                      setShowMembers(false);
                    }}
                    className={`p-3.5 rounded-xl border ${
                      active ? 'bg-sky-50 border-blue-500' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <View className="flex-row items-center justify-between gap-1.5 mb-1">
                      <Text
                        className={`text-xs font-bold flex-1 ${
                          active ? 'text-blue-700' : 'text-slate-900'
                        }`}
                        numberOfLines={1}
                      >
                        {g.name}
                      </Text>
                      {g.status && (
                        <View className="bg-blue-100 px-1.5 py-0.5 rounded">
                          <Text className="text-[9px] font-bold text-blue-700">
                            {g.status.replace(/_/g, ' ')}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text className="text-[11px] text-slate-500" numberOfLines={2}>
                      {g.description}
                    </Text>
                    <View className="flex-row items-center gap-1 mt-2">
                      <Users size={11} color="#64748B" />
                      <Text className="text-[10px] text-slate-500">
                        {g.memberCount} ECR participant{g.memberCount === 1 ? '' : 's'}
                      </Text>
                    </View>
                  </Pressable>
                );
              })
            )}
          </View>
        </ScrollView>
      </View>

            {/* Main Chat Pane */}
      <View className="flex-col flex-1 min-h-0 overflow-hidden">
        {selectedGroup ? (
          <>
            <View className="bg-white border-b border-slate-200 px-5 py-3.5">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <View className="flex-1 min-w-[200px]">
                  <Text className="text-base font-bold text-slate-900">{selectedGroup.name}</Text>
                  <Text className="text-xs text-slate-500">{selectedGroup.description}</Text>
                </View>
                <View className="flex-row flex-wrap items-center gap-2">
                  <Pressable
                    onPress={() => setShowMembers((v) => !v)}
                    className={`flex-row items-center gap-1.5 px-3 py-1.5 rounded-lg border ${
                      showMembers
                        ? 'bg-blue-600 border-blue-600'
                        : 'bg-slate-100 border-slate-200'
                    }`}
                  >
                    <Users size={13} color={showMembers ? '#FFFFFF' : '#1E293B'} />
                    <Text
                      className={`text-xs font-semibold ${
                        showMembers ? 'text-white' : 'text-slate-700'
                      }`}
                    >
                      Participants ({selectedGroup.members?.length ?? selectedGroup.memberCount})
                    </Text>
                  </Pressable>
                  {selectedGroup.ecrId && selectedGroup.status !== 'CLOSED' && onOpenEcr && (
                    <Pressable
                      onPress={() => onOpenEcr(selectedGroup.ecrId!)}
                      className="flex-row items-center gap-1.5 bg-slate-900 px-3 py-1.5 rounded-lg"
                    >
                      <Text className="text-xs font-semibold text-white">Open ECR</Text>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={() =>
                      sendText(
                        `📅 CFT Review Scheduled: ${new Date().toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}`
                      )
                    }
                    className="flex-row items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200"
                  >
                    <Calendar size={13} color="#1E293B" />
                    <Text className="text-xs font-semibold text-slate-700">Calendar</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleExportChat}
                    className="flex-row items-center gap-1.5 bg-sky-50 px-3 py-1.5 rounded-lg border border-sky-200"
                  >
                    <Download size={13} color="#2563EB" />
                    <Text className="text-xs font-semibold text-blue-700">Export</Text>
                  </Pressable>
                               </View>
                            </View>
            </View>

                        {/* Middle Section: Messages + Right-Side Participants Drawer */}
            <View className="flex-row flex-1 min-h-0 overflow-hidden">
              {/* Messages Feed with Teams-style Corner Avatars + WhatsApp Media */}
              <ScrollView
                ref={messagesScrollRef}
                className="flex-1 px-5 pt-5"
                contentContainerStyle={{ gap: 14, paddingBottom: 24 }}
                onContentSizeChange={() => {
                  if (Date.now() < autoScrollUntilRef.current) {
                    messagesScrollRef.current?.scrollToEnd({ animated: true });
                  }
                }}
              >
              {filteredMessages.length === 0 ? (
                <View className="items-center py-12">
                  <Text className="text-sm text-slate-400">
                    No messages yet. Share text, photos, videos, voice notes, or documents!
                  </Text>
                </View>
              ) : (
                             filteredMessages.map((m) => {
                  const isMe = m.senderId === user?.id || m.senderName === user?.fullName;
                  const isDeleted = !!m.deleted;
                  const canEditDelete = isMe && !isDeleted && canModifyMessage(m.createdAt);
                  const msgReacts = isDeleted ? [] : m.reactions || [];
                  const pickerOpen = !isDeleted && reactionPickerMsgId === m.id;
                  const avatarUri = isMe
                    ? user?.profileImage || m.senderProfileImage
                    : m.senderProfileImage;

                                    const isJumpHighlighted = highlightedMsgId === m.id;

                  return (
                    <View
                      key={m.id}
                      onLayout={(e) => {
                        messageYPositionsRef.current[m.id] = e.nativeEvent.layout.y;
                      }}
                      className={`flex-row items-end gap-2.5 max-w-[82%] rounded-2xl transition-all ${
                        isMe ? 'self-end' : 'self-start'
                      } ${msgReacts.length > 0 ? 'mb-2' : ''} ${
                        isJumpHighlighted ? 'p-1 bg-amber-100/90 border-2 border-amber-400' : ''
                      }`}
                    >
                      {/* Teams-style bottom-left corner avatar for incoming messages */}
                      {!isMe && <ProfileAvatar uri={avatarUri} name={m.senderName} size={34} />}

                      <View className="relative">
                        {/* Floating WhatsApp Quick Reaction Bar + "+" Full Library Trigger */}
                        {pickerOpen && (
                          <View
                            className={`flex-row items-center gap-1 px-2.5 py-1.5 mb-1.5 bg-white border border-slate-200 rounded-full shadow-lg ${
                              isMe ? 'self-end' : 'self-start'
                            }`}
                          >
                            {WHATSAPP_REACTIONS.map((emoji) => {
                              const active = msgReacts.some(
                                (r) => r.emoji === emoji && r.reactedByMe
                              );
                              return (
                                <Pressable
                                  key={emoji}
                                  onPress={() => handleReactMessage(m.id, emoji)}
                                  className={`w-7 h-7 rounded-full items-center justify-center ${
                                    active ? 'bg-sky-100' : 'hover:bg-slate-100'
                                  }`}
                                >
                                  <Text className="text-base">{emoji}</Text>
                                </Pressable>
                              );
                            })}
                            <Pressable
                              onPress={() => {
                                setReactionPickerMsgId(null);
                                setEmojiLibraryTarget({ mode: 'REACT', messageId: m.id });
                              }}
                              className="items-center justify-center border rounded-full w-7 h-7 bg-slate-100 border-slate-200 hover:bg-slate-200"
                            >
                              <Plus size={14} color="#475569" />
                            </Pressable>
                          </View>
                        )}

                                                <View
                          className={`p-3.5 rounded-2xl border shadow-xs ${
                            isDeleted
                              ? 'bg-slate-100 border-slate-200'
                              : isMe
                              ? 'bg-[#D8E8FF] border-[#93C5FD] rounded-br-sm'
                              : 'bg-white border-slate-200 rounded-bl-sm'
                          }`}
                        >
                        <View className="flex-row items-center justify-between gap-4 mb-1">
                          <Text
                            className={`text-[10px] font-bold ${
                              isDeleted
                                ? 'text-slate-500'
                                : isMe
                                ? 'text-blue-900'
                                : 'text-slate-700'
                            }`}
                          >
                            {m.senderName} • {m.senderRole}
                          </Text>
                          <View className="flex-row items-center gap-1">
                            {m.edited && !isDeleted && (
                              <Text className="text-[9px] italic text-slate-500">(edited)</Text>
                            )}
                            <Text
                              className={`text-[9px] ${
                                isMe && !isDeleted ? 'text-slate-500' : 'text-slate-400'
                              }`}
                            >
                              {formatDateTime(m.createdAt)}
                            </Text>
                            {isMe && !isDeleted && <CheckCheck size={12} color="#1D4ED8" />}
                          </View>
                        </View>

                                               {/* WhatsApp Clickable Quoted Reply Block */}
                        {m.replyToSender && (
                          <Pressable
                            onPress={() => jumpToQuotedMessage(m)}
                            className={`px-2.5 py-1.5 mb-1.5 rounded-lg border-l-4 ${
                              isMe
                                ? 'bg-white/85 border-l-blue-500 hover:bg-white'
                                : 'bg-slate-100 border-l-blue-600 hover:bg-slate-200/80'
                            }`}
                          >
                            <Text className="text-[10px] font-bold text-blue-700">
                              {m.replyToSender}
                            </Text>
                            <Text className="text-[11px] text-slate-600" numberOfLines={2}>
                              {m.replyToPreview}
                            </Text>
                          </Pressable>
                        )}

                        {/* WhatsApp Inline Media (Image / Video / Audio / Document) */}
                        <AuthenticatedMediaCard
                          msg={m}
                          isMe={isMe}
                          onZoomImage={(url, fileName) => setZoomMedia({ url, fileName })}
                        />

                        {isDeleted ? (
                          <View className="flex-row items-center gap-1.5 py-0.5">
                            <Ban size={13} color="#64748B" />
                            <Text className="text-xs italic text-slate-500">
                              This message was deleted
                            </Text>
                          </View>
                        ) : (
                          <>
                            {!!m.content && (
                              <Text className="text-sm text-slate-800">{m.content}</Text>
                            )}

                            <View className="flex-row items-center justify-end gap-1.5 mt-2">
                              {canEditDelete && !m.hasMedia && (
                                <Pressable
                                  onPress={() => {
                                    setReplyTo(null);
                                    setEditingMsg(m);
                                    setDraft(m.content || '');
                                  }}
                                  className="flex-row items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200 hover:bg-slate-100"
                                >
                                  <Pencil size={11} color="#475569" />
                                </Pressable>
                              )}
                              {canEditDelete && (
                                <Pressable
                                  onPress={() => setDeleteTargetMsg(m)}
                                  className="flex-row items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 hover:bg-rose-100"
                                >
                                  <Trash2 size={11} color="#DC2626" />
                                </Pressable>
                              )}
                              <Pressable
                                onPress={() =>
                                  setReactionPickerMsgId((prev) => (prev === m.id ? null : m.id))
                                }
                                className={`flex-row items-center gap-1 px-2 py-0.5 rounded-full border ${
                                  pickerOpen
                                    ? 'bg-blue-600 border-blue-600'
                                    : isMe
                                    ? 'bg-white border-sky-200 hover:bg-slate-50'
                                    : 'bg-slate-100 border-slate-200 hover:bg-slate-200'
                                }`}
                              >
                                <SmilePlus
                                  size={12}
                                  color={pickerOpen ? '#FFFFFF' : '#475569'}
                                />
                              </Pressable>
                              <Pressable
                                onPress={() => {
                                  setEditingMsg(null);
                                  setReplyTo(m);
                                }}
                                className={`flex-row items-center gap-1 px-2 py-0.5 rounded-full border ${
                                  isMe
                                    ? 'bg-white border-sky-200 hover:bg-slate-50'
                                    : 'bg-slate-100 border-slate-200 hover:bg-slate-200'
                                }`}
                              >
                                <CornerUpLeft size={11} color="#475569" />
                                <Text className="text-[10px] font-semibold text-slate-600">
                                  Reply
                                </Text>
                              </Pressable>
                            </View>
                          </>
                        )}
                        </View>
                        {/* Overlapping WhatsApp Reaction Pill (visible ONLY when count > 0) */}
                        {msgReacts.length > 0 && (
                          <View
                            className={`flex-row items-center gap-1 px-2 py-0.5 -mt-2.5 bg-white border border-slate-200 rounded-full shadow-sm ${
                              isMe ? 'self-end mr-2' : 'self-start ml-2'
                            }`}
                          >
                            {msgReacts.map((r) => (
                              <Pressable
                                key={r.emoji}
                                onPress={() => handleReactMessage(m.id, r.emoji)}
                                className={`flex-row items-center gap-0.5 px-1 rounded-full ${
                                  r.reactedByMe ? 'bg-sky-100' : ''
                                }`}
                              >
                                <Text className="text-xs">{r.emoji}</Text>
                                {r.count > 1 && (
                                  <Text className="text-[10px] font-bold text-slate-700">
                                    {r.count}
                                  </Text>
                                )}
                              </Pressable>
                            ))}
                          </View>
                        )}
                      </View>

                      {/* Teams-style bottom-right corner avatar for outgoing ("Me") messages */}
                      {isMe && <ProfileAvatar uri={avatarUri} name={m.senderName} size={34} />}
                    </View>
                  );
                })
                           )}
              </ScrollView>

              {/* Right-Side Participants Drawer (Between Group Bar & Message Bar) */}
              {showMembers && (
                <View className="flex-col bg-white border-l w-72 md:w-80 border-slate-200">
                  <View className="flex-row items-center justify-between px-4 py-2.5 bg-slate-50 border-b border-slate-200">
                    <Text className="text-xs font-bold text-slate-900">
                      Participants ({selectedGroup.members?.length ?? selectedGroup.memberCount})
                    </Text>
                    <Pressable
                      onPress={() => setShowMembers(false)}
                      className="p-1 rounded-lg bg-slate-200/80 hover:bg-slate-300"
                    >
                      <X size={13} color="#334155" />
                    </Pressable>
                  </View>

                  <View className="p-2.5 border-b border-slate-100 bg-white">
                    <View className="flex-row items-center gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg">
                      <Search size={12} color="#64748B" />
                      <TextInput
                        value={memberSearch}
                        onChangeText={setMemberSearch}
                        placeholder="Search name, role, or dept..."
                        placeholderTextColor="#94A3B8"
                        className="flex-1 text-xs text-slate-900"
                      />
                    </View>
                  </View>

                  <ScrollView
                    className="flex-1 divide-y divide-slate-100"
                    showsVerticalScrollIndicator={false}
                  >
                    {(selectedGroup.members || [])
                      .filter((m) => {
                        const q = memberSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          m.fullName.toLowerCase().includes(q) ||
                          m.role.toLowerCase().includes(q) ||
                          m.department.toLowerCase().includes(q)
                        );
                      })
                      .map((m) => {
                        const isSelf = m.id === user?.id;
                        return (
                          <View
                            key={m.id}
                            className="flex-row items-center gap-3 px-4 py-2.5 bg-white hover:bg-slate-50"
                          >
                            <ProfileAvatar uri={m.profileImage} name={m.fullName} size={36} />
                            <View className="flex-1 min-w-0">
                              <View className="flex-row items-center gap-1.5">
                                <Text className="text-xs font-bold text-slate-900" numberOfLines={1}>
                                  {m.fullName}
                                </Text>
                                {isSelf && (
                                  <View className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200">
                                    <Text className="text-[9px] font-bold text-emerald-700">
                                      You
                                    </Text>
                                  </View>
                                )}
                              </View>
                              <Text
                                className="text-[11px] text-slate-500 mt-0.5"
                                numberOfLines={1}
                              >
                                {m.role} • {m.department}
                              </Text>
                            </View>
                          </View>
                        );
                      })}
                  </ScrollView>
                </View>
              )}
            </View>


            {/* Editing Message Banner */}
            {editingMsg && (
              <View className="flex-row items-center justify-between px-4 py-2 border-t bg-amber-50 border-amber-200">
                <View className="flex-1">
                  <Text className="text-amber-800 text-[10px] font-bold">
                    Editing Message (15-min window)
                  </Text>
                  <Text className="text-xs text-slate-600" numberOfLines={1}>
                    {editingMsg.content}
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    setEditingMsg(null);
                    setDraft('');
                  }}
                  className="p-1"
                >
                  <X size={14} color="#475569" />
                </Pressable>
              </View>
            )}
            
            {/* Quoted Reply Banner */}
            {replyTo && (
              <View className="flex-row items-center justify-between px-4 py-2 border-t bg-sky-50 border-sky-200">
                <View className="flex-1">
                  <Text className="text-blue-700 text-[10px] font-bold">
                    Replying to {replyTo.senderName}
                  </Text>
                  <Text className="text-xs text-slate-600" numberOfLines={1}>
                    {replyTo.content || `[${replyTo.mediaType}] ${replyTo.mediaFileName || ''}`}
                  </Text>
                </View>
                <Pressable onPress={() => setReplyTo(null)} className="p-1">
                  <X size={14} color="#475569" />
                </Pressable>
              </View>
            )}

            {/* Recording Voice Note Status Bar */}
            {recordingVoice && (
              <View className="flex-row items-center justify-between px-4 py-2 border-t border-red-200 bg-red-50">
                <View className="flex-row items-center gap-2">
                  <View className="w-2.5 h-2.5 rounded-full bg-red-600" />
                  <Text className="text-xs font-bold text-red-700">
                    Recording Voice Note... 0:{String(recordingSeconds).padStart(2, '0')}
                  </Text>
                </View>
                <Pressable
                  onPress={toggleVoiceRecording}
                  className="flex-row items-center gap-1.5 px-3 py-1 rounded-lg bg-red-600"
                >
                  <Square size={11} color="#FFFFFF" />
                  <Text className="text-[11px] font-bold text-white">Stop &amp; Send</Text>
                </Pressable>
              </View>
            )}

            {/* WhatsApp Media + Message Composer */}
            <View className="flex-row flex-wrap items-center gap-2 p-3 bg-white border-t border-slate-200">
              <Pressable
                disabled={uploadingMedia}
                onPress={() => handleAttach('DOCUMENT', '*/*')}
                className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 hover:bg-slate-200"
              >
                <Paperclip size={16} color="#334155" />
              </Pressable>
                            <Pressable
                disabled={uploadingMedia}
                onPress={() => startLiveCameraPreview('PHOTO')}
                className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 hover:bg-slate-200"
              >
                <Camera size={16} color="#334155" />
              </Pressable>
              <Pressable
                disabled={uploadingMedia}
                onPress={() => startLiveCameraPreview('VIDEO')}
                className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 hover:bg-slate-200"
              >
                <Video size={16} color="#334155" />
              </Pressable>
              <Pressable
                disabled={uploadingMedia}
                onPress={() => handleAttach('AUDIO', 'audio/*')}
                className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 hover:bg-slate-200"
              >
                <FileAudio size={16} color="#334155" />
              </Pressable>
              <Pressable
                disabled={uploadingMedia}
                onPress={toggleVoiceRecording}
                className={`p-2.5 rounded-xl border ${
                  recordingVoice
                    ? 'bg-red-600 border-red-600'
                    : 'bg-slate-100 border-slate-200 hover:bg-slate-200'
                }`}
              >
                <Mic size={16} color={recordingVoice ? '#FFFFFF' : '#334155'} />
              </Pressable>

                            <Pressable
                onPress={() =>
                  setEmojiLibraryTarget((prev) =>
                    prev?.mode === 'COMPOSER' ? null : { mode: 'COMPOSER' }
                  )
                }
                className={`p-2.5 rounded-xl border ${
                  emojiLibraryTarget?.mode === 'COMPOSER'
                    ? 'bg-blue-600 border-blue-600'
                    : 'bg-slate-100 border-slate-200 hover:bg-slate-200'
                }`}
              >
                <Smile
                  size={16}
                  color={emojiLibraryTarget?.mode === 'COMPOSER' ? '#FFFFFF' : '#334155'}
                />
              </Pressable>
              
              <TextInput
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={() => sendText(draft)}
                placeholder={
                  uploadingMedia
                    ? 'Uploading media...'
                    : 'Type a message or caption for media...'
                }
                className="flex-1 min-w-[180px] bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900"
              />
              <Pressable
                onPress={() => sendText(draft)}
                disabled={sending || uploadingMedia || !draft.trim()}
                className={`px-4 py-2.5 rounded-xl flex-row items-center gap-1.5 ${
                  sending || uploadingMedia || !draft.trim() ? 'bg-slate-300' : 'bg-blue-600'
                }`}
              >
                <Send size={15} color="#FFFFFF" />
                <Text className="text-xs font-bold text-white">
                  {uploadingMedia ? 'Uploading...' : sending ? 'Saving...' : editingMsg ? 'Update' : 'Send'}
                </Text>
              </Pressable>
            </View>
          </>
        ) : (
          <View className="items-center justify-center flex-1 p-8">
            <Text className="text-sm font-semibold text-slate-500">
              Select an ECR Forum Group to open the discussion.
            </Text>
                    </View>
        )}
      </View>

     

           {/* Full Emoji Library Modal (from Reaction "+" or Composer "Smile") */}
      <Modal
        visible={!!emojiLibraryTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setEmojiLibraryTarget(null)}
      >
        <Pressable
          onPress={() => setEmojiLibraryTarget(null)}
          className="items-center justify-center flex-1 p-4 bg-black/50"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="overflow-hidden bg-white border shadow-2xl rounded-2xl border-slate-200"
          >
            <View className="flex-row items-center justify-between px-4 py-2.5 bg-slate-900">
              <Text className="text-xs font-bold text-white">
                {emojiLibraryTarget?.mode === 'REACT'
                  ? 'Pick a Reaction Emoji'
                  : 'Insert Emojis (Tap Multiple, then Done)'}
              </Text>
              <Pressable
                onPress={() => setEmojiLibraryTarget(null)}
                className="px-2.5 py-1 rounded-lg bg-slate-800"
              >
                <Text className="text-[11px] font-bold text-sky-300">Done</Text>
              </Pressable>
            </View>
            {WebEmojiPicker ? (
              <WebEmojiPicker
                width={350}
                height={400}
                lazyLoadEmojis
                onEmojiClick={(emojiData: EmojiClickData) => {
                  if (!emojiLibraryTarget) return;
                  if (emojiLibraryTarget.mode === 'REACT') {
                    handleReactMessage(emojiLibraryTarget.messageId, emojiData.emoji);
                    setEmojiLibraryTarget(null);
                  } else {
                    setDraft((prev) => `${prev}${emojiData.emoji}`);
                  }
                }}
              />
            ) : (
              <View className="p-6">
                <Text className="text-xs text-slate-500">
                  Emoji library picker is supported on Web.
                </Text>
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Delete Message Confirmation Modal */}
      <Modal
        visible={!!deleteTargetMsg}
        transparent
        animationType="fade"
        onRequestClose={() => !deleting && setDeleteTargetMsg(null)}
      >
        <View className="items-center justify-center flex-1 p-4 bg-black/60">
          <View className="w-full max-w-sm overflow-hidden bg-white border shadow-2xl rounded-2xl border-slate-200">
            <View className="px-5 py-3.5 bg-slate-900 flex-row items-center justify-between">
              <Text className="text-sm font-bold text-white">Delete Message?</Text>
              <Pressable disabled={deleting} onPress={() => setDeleteTargetMsg(null)}>
                <X size={16} color="#CBD5E1" />
              </Pressable>
            </View>
            <View className="gap-3 p-5">
              <Text className="text-xs text-slate-600">
                This will delete the message for everyone in this ECR group (available within 15 minutes of sending).
              </Text>
              <View className="flex-row gap-2.5 pt-1">
                <Pressable
                  disabled={deleting}
                  onPress={() => setDeleteTargetMsg(null)}
                  className="flex-1 py-2.5 rounded-lg bg-slate-100 border border-slate-200 items-center"
                >
                  <Text className="text-xs font-bold text-slate-700">Cancel</Text>
                </Pressable>
                <Pressable
                  disabled={deleting}
                  onPress={confirmDeleteMessage}
                  className="flex-1 py-2.5 rounded-lg bg-red-600 items-center"
                >
                  <Text className="text-xs font-bold text-white">
                    {deleting ? 'Deleting...' : 'Delete for Everyone'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Modal>
      

      {/* Fullscreen Image Lightbox Preview Modal */}
      <Modal
        visible={!!zoomMedia}
        transparent
        animationType="fade"
        onRequestClose={() => setZoomMedia(null)}
      >
        <Pressable
          onPress={() => setZoomMedia(null)}
          className="items-center justify-center flex-1 p-6 bg-black/85"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full max-w-4xl overflow-hidden border bg-slate-950 rounded-2xl border-slate-800"
          >
            <View className="flex-row items-center justify-between px-4 py-3 border-b border-slate-800">
              <Text className="text-xs font-bold text-white" numberOfLines={1}>
                {zoomMedia?.fileName || 'Image Preview'}
              </Text>
              <Pressable
                onPress={() => setZoomMedia(null)}
                className="p-1.5 rounded-lg bg-slate-800"
              >
                <X size={16} color="#FFFFFF" />
              </Pressable>
            </View>
            {zoomMedia && (
              <Image
                source={{ uri: zoomMedia.url }}
                style={{ width: '100%', height: 520 }}
                resizeMode="contain"
              />
            )}
          </Pressable>
        </Pressable>
      </Modal>

            {/* Live Camera Photo & Video Capture Modal */}
      <Modal
        visible={captureMode !== null}
        transparent
        animationType="fade"
        onRequestClose={closeCaptureModal}
      >
        <View className="items-center justify-center flex-1 p-4 bg-black/75">
          <View className="w-full max-w-xl overflow-hidden bg-white border shadow-2xl rounded-2xl border-slate-200">
            <View className="flex-row items-center justify-between px-4 py-3 bg-slate-900">
              <View className="flex-row items-center gap-2">
                {captureMode === 'PHOTO' ? (
                  <Camera size={16} color="#FFFFFF" />
                ) : (
                  <Video size={16} color="#FFFFFF" />
                )}
                <Text className="text-sm font-bold text-white">
                  {captureMode === 'PHOTO' ? 'Live Camera Photo' : 'Live Video Recorder'}
                </Text>
              </View>
              <Pressable onPress={closeCaptureModal} className="p-1 rounded-lg bg-slate-800">
                <X size={16} color="#CBD5E1" />
              </Pressable>
            </View>

            <View className="gap-3 p-4 bg-slate-950">
              {cameraError ? (
                <View className="items-center justify-center gap-2 px-4 py-10">
                  <Text className="text-xs font-bold text-center text-rose-400">{cameraError}</Text>
                  <Text className="text-[11px] text-slate-400 text-center">
                    Allow browser Camera/Mic permission or upload a file from your device below.
                  </Text>
                </View>
              ) : capturedPreview ? (
                capturedPreview.mediaType === 'IMAGE' ? (
                  <Image
                    source={{ uri: capturedPreview.url }}
                    style={{ width: '100%', height: 320, borderRadius: 12 }}
                    resizeMode="contain"
                  />
                ) : (
                  Platform.OS === 'web' &&
                  React.createElement('video', {
                    src: capturedPreview.url,
                    controls: true,
                    autoPlay: true,
                    playsInline: true,
                    style: { width: '100%', height: 320, borderRadius: 12, backgroundColor: '#000' },
                  })
                )
              ) : (
                Platform.OS === 'web' && (
                  <View style={{ position: 'relative' }}>
                    {React.createElement('video', {
                      ref: liveVideoRef,
                      autoPlay: true,
                      muted: true,
                      playsInline: true,
                      style: {
                        width: '100%',
                        height: 320,
                        objectFit: 'cover',
                        borderRadius: 12,
                        backgroundColor: '#000',
                      },
                    })}
                    {recordingVideo && (
                      <View
                        style={{ position: 'absolute', top: 12, left: 12 }}
                        className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600"
                      >
                        <View className="w-2 h-2 bg-white rounded-full" />
                        <Text className="text-[11px] font-bold text-white">
                          REC 0:{String(videoSeconds).padStart(2, '0')}
                        </Text>
                      </View>
                    )}
                  </View>
                )
              )}
            </View>

            <View className="flex-row flex-wrap items-center justify-between gap-2 px-4 py-3 bg-white border-t border-slate-200">
              <Pressable
                onPress={async () => {
                  const target = captureMode === 'PHOTO' ? 'IMAGE' : 'VIDEO';
                  const filter = captureMode === 'PHOTO' ? 'image/*' : 'video/*';
                  closeCaptureModal();
                  await handleAttach(target, filter);
                }}
                className="flex-row items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200"
              >
                <Paperclip size={14} color="#334155" />
                <Text className="text-xs font-bold text-slate-700">Choose File Instead</Text>
              </Pressable>

              <View className="flex-row items-center gap-2">
                {capturedPreview ? (
                  <>
                    <Pressable
                      onPress={() => captureMode && startLiveCameraPreview(captureMode)}
                      className="px-3.5 py-2 rounded-xl bg-slate-100 border border-slate-200"
                    >
                      <Text className="text-xs font-bold text-slate-700">Retake</Text>
                    </Pressable>
                    <Pressable
                      disabled={uploadingMedia}
                      onPress={handleSendCapturedMedia}
                      className="flex-row items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600"
                    >
                      <Send size={13} color="#FFFFFF" />
                      <Text className="text-xs font-bold text-white">
                        {uploadingMedia ? 'Sending...' : 'Send to Group'}
                      </Text>
                    </Pressable>
                  </>
                ) : !cameraError && captureMode === 'PHOTO' ? (
                  <Pressable
                    onPress={captureLivePhoto}
                    className="flex-row items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600"
                  >
                    <Camera size={14} color="#FFFFFF" />
                    <Text className="text-xs font-bold text-white">Capture Photo</Text>
                  </Pressable>
                ) : !cameraError && captureMode === 'VIDEO' ? (
                  <Pressable
                    onPress={toggleLiveVideoRecording}
                    className={`flex-row items-center gap-1.5 px-4 py-2 rounded-xl ${
                      recordingVideo ? 'bg-red-600' : 'bg-blue-600'
                    }`}
                  >
                    {recordingVideo ? (
                      <Square size={13} color="#FFFFFF" />
                    ) : (
                      <Video size={14} color="#FFFFFF" />
                    )}
                    <Text className="text-xs font-bold text-white">
                      {recordingVideo ? 'Stop Recording' : 'Start Recording'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}