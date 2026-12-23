import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { dxfToSvg } from '@/utils/dxfToSvg';
import { fetchDrawing } from '@/utils/openDrawing';

export function DxfPreview({ id }: { id: number }) {
  const [out, setOut] = useState<{ svg: string; skipped: number } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    fetchDrawing(id).then((r) => r.text()).then((t) => setOut(dxfToSvg(t))).catch((e) => setError(e.message));
  }, [id]);
  return (
    <View className="p-2">
      {out?.svg ? <SvgXml xml={out.svg} width="100%" height={320} /> : null}
      <Text className="text-[11px] text-amber-800">
        {error || (out ? `Partial DXF preview: text and dimensions are not shown (${out.skipped} items skipped). Use the original for manufacturing.` : 'Loading…')}
      </Text>
    </View>
  );
}
