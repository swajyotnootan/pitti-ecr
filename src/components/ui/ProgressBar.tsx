import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

export function ProgressBar({
  percent,
  colorClass = 'bg-slate-900',
}: {
  percent: number;
  colorClass?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const widthVal = useSharedValue(0);

  useEffect(() => {
    widthVal.value = withTiming(clamped, { duration: 600 });
  }, [clamped, widthVal]);

  const barStyle = useAnimatedStyle(() => ({ width: `${widthVal.value}%` }));

  return (
    <View className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
      <Animated.View style={barStyle} className={`h-full rounded-full ${colorClass}`} />
    </View>
  );
}
