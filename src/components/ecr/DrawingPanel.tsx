
import React, { useEffect, useState } from 'react';
import { Image, Linking, Platform, Pressable, Text, View } from 'react-native';
import { FileText, Image as ImageIcon, ShieldAlert } from 'lucide-react-native';
import { ControlledDrawing } from '@/types/qms';
import { DxfPreview } from './DxfPreview';
import { openDrawing } from '@/utils/openDrawing';
import { qmsApi } from '@/services/qmsApi';
import { getStoredToken } from '@/services/apiClient';

interface DrawingPanelProps {
  drawings: ControlledDrawing[];
}

const isImage = (name: string) => /\.(png|jpe?g)$/i.test(name || '');

export function DrawingPanel({ drawings }: DrawingPanelProps) {
  const [token, setToken] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<number, string>>({});

  useEffect(() => {
   getStoredToken().then(setToken);
   }, []);

  // Desktop web: the file endpoint needs the bearer token, so fetch the bytes and
  // preview them from a blob URL. Native renders the same URL through Image headers.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let cancelled = false;
    const created: string[] = [];

    drawings
      .filter((d) => isImage(d.fileName))
      .forEach(async (d) => {
        try {
          const res = await fetch(qmsApi.drawingFileUrl(d.id), {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          if (!res.ok) return;
          const blob = await res.blob();
          const objectUrl = (URL as any).createObjectURL(blob);
          created.push(objectUrl);
          if (!cancelled) setPreviews((prev) => ({ ...prev, [d.id]: objectUrl }));
        } catch {
          // A drawing that cannot be previewed still keeps its file link and metadata.
        }
      });

    return () => {
      cancelled = true;
      created.forEach((url) => (URL as any).revokeObjectURL?.(url));
    };
  }, [drawings, token]);

  return (
    <View className="bg-white rounded-2xl border border-slate-200 p-4 gap-3">
      <View className="flex-row items-start gap-2">
        <ShieldAlert size={18} color="#0F172A" />
        <View className="flex-1">
          <Text className="text-slate-900 font-bold text-sm">Drawing (Rule G2)</Text>
          <Text className="text-[11px] text-slate-500 mt-0.5">
            The original is stored unmodified. Only a revision Engineering publishes from the
            Drawing Vault is an approved manufacturing drawing.
          </Text>
        </View>
      </View>

      {drawings.length === 0 ? (
        <View className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-4">
          <Text className="text-xs text-slate-500">
            No drawing attached to this ECR. Attach one while raising the ECR, or publish the
           controlled revision from the Drawing Vault.
          </Text>
        </View>
      ) : (
        drawings.map((d) => {
          const proposed = d.status === 'PROPOSED';
          const image = isImage(d.fileName);
          return (
            <View key={d.id} className="border border-slate-200 rounded-xl overflow-hidden">
              <View className="flex-row flex-wrap items-center gap-2 p-3 bg-slate-50">
                {image ? <ImageIcon size={16} color="#334155" /> : <FileText size={16} color="#334155" />}
                <Text className="text-xs font-bold text-slate-900 flex-1 min-w-[150px]">
                  {d.fileName}
                </Text>
                <View
                  className={`px-2 py-0.5 rounded-full border ${
                    proposed
                      ? 'bg-amber-50 border-amber-300'
                      : 'bg-emerald-50 border-emerald-300'
                  }`}
                >
                  <Text
                    className={`text-[10px] font-bold ${
                      proposed ? 'text-amber-900' : 'text-emerald-800'
                   }`}
                  >
                   {proposed ? 'PROPOSED — not approved' : d.status}
                  </Text>
                </View>
              </View>
              <View className="flex-row flex-wrap items-center justify-between gap-2 px-3 py-2 border-t border-slate-200">
                <Text className="text-[11px] text-slate-500 flex-1 min-w-[180px]">
                  Drg {d.drawingNumber} • {d.revisionNo} • by {d.uploadedBy}
                </Text>
                <Pressable
                  onPress={() => openDrawing(d.id, d.fileName).catch((e) => alert(e.message))}                  className="px-3 py-1.5 rounded-lg bg-slate-900"
                >
                  <Text className="text-white text-[11px] font-bold">View file</Text>
                </Pressable>
              </View>

              {d.changeSummary ? (
                <Text className="text-[11px] text-slate-600 px-3 pb-2">{d.changeSummary}</Text>
              ) : null}

              {/\.dxf$/i.test(d.fileName) && <DxfPreview id={d.id} />}

              {image && (
                <View className="border-t border-slate-200 bg-white p-2">
                  {Platform.OS === 'web' && previews[d.id] ? (
                    <Image
                      source={{ uri: previews[d.id] }}
                      style={{ width: '100%', height: 260 }}
                      resizeMode="contain"
                    />
                  ) : Platform.OS !== 'web' ? (
                    <Image
                      source={
                        {
                          uri: qmsApi.drawingFileUrl(d.id),
                          headers: token ? { Authorization: `Bearer ${token}` } : {},
                        } as any
                      }
                      style={{ width: '100%', height: 260 }}
                      resizeMode="contain"
                    />
                  ) : (
                    <Text className="text-[11px] text-slate-400 p-2">Preview unavailable.</Text>
                  )}
                </View>
              )}
            </View>
          );
        })
      )}
    </View>
  );
}
