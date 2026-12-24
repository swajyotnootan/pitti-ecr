
import React, { useEffect, useState } from 'react';
import {
  Image,
  ImageStyle,
  StyleProp,
  Text,
  View,
} from 'react-native';
import { drawingImage } from '@/utils/drawingImage';

export function DrawingImage({
  url,
  style,
}: {
  url?: string;
  style: StyleProp<ImageStyle>;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    setSrc(null);
    setLoading(true);

    if (!url) {
      setLoading(false);
      return;
    }

    drawingImage(url)
      .then((result) => {
        if (!active) return;
        setSrc(result || null);
      })
      .catch(() => {
        if (active) setSrc(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [url]);

  if (loading) {
    return <Text className="text-[11px] text-slate-500">
      Loading drawing…
    </Text>;
  }

  if (!src) {
    return (
      <View className="items-center justify-center">
        <Text className="text-[11px] text-red-500">
          Drawing cannot be displayed.
        </Text>
      </View>
    );
  }

  return (
    <Image
      source={{ uri: src }}
      style={style}
      resizeMode="contain"
    />
  );
}
