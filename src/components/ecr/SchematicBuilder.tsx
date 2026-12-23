import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Feature, missing, parseDescription, renderSvg } from '@/utils/drawingRules';

type Payload = { dimensionsJson: string; svg: string } | null;

export function SchematicBuilder({ onReady }: { onReady: (p: Payload) => void }) {
  const [text, setText] = useState('');
  const [items, setItems] = useState<Feature[]>([]);
  const update = (next: Feature[]) => {
    setItems(next);
    const ok = next.length > 0 && next.every((f) => !missing(f).length);
    onReady(ok ? { dimensionsJson: JSON.stringify(next), svg: renderSvg(next) } : null);
  };
  return (
    <View className="gap-2">
      <Text className="text-xs font-bold text-slate-900">Or generate an illustrative diagram</Text>
      <TextInput value={text} onChangeText={setText} multiline placeholder="Outer dia 220. 4 holes dia 10 on PCD 190" className="border border-slate-300 rounded-xl px-3 py-2 text-xs" />
      <Pressable onPress={() => update(parseDescription(text))} className="self-start bg-slate-900 px-3 py-2 rounded-lg">
        <Text className="text-white text-xs font-bold">Read values</Text>
      </Pressable>
      {items.map((f, i) => (
        <View key={i} className="flex-row flex-wrap gap-2 items-end">
          <Text className="w-full text-xs text-slate-700">{f.label}</Text>
          {Object.entries(f).filter(([k]) => k !== 'type' && k !== 'label').map(([k, v]) => (
            <View key={k}>
              <Text className="text-[10px] text-slate-500">{k}{v === null ? ' (missing)' : ''}</Text>
              <TextInput defaultValue={v === null ? '' : String(v)} keyboardType="numeric"
                onChangeText={(t) => update(items.map((x, j) => (j === i ? ({ ...x, [k]: t.trim() && isFinite(Number(t)) ? Number(t) : null } as Feature) : x)))}
                className="w-24 border border-slate-300 rounded-lg px-2 py-1 text-xs" />
            </View>
          ))}
        </View>
      ))}
      {items.length ? <SvgXml xml={renderSvg(items)} width="100%" height={260} /> : null}
    </View>
  );
}
