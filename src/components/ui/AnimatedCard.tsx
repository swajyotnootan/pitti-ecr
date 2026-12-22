import React from 'react';
import { Pressable, ViewProps } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

interface AnimatedCardProps extends ViewProps {
  delay?: number;
  onPress?: () => void;
  className?: string;
  children: React.ReactNode;
}

export function AnimatedCard({
  delay = 0,
  onPress,
  className = '',
  children,
  ...rest
}: AnimatedCardProps) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const content = (
    <Animated.View
      entering={FadeInDown.delay(delay).duration(320).springify()}
      style={animatedStyle}
      className={`bg-white rounded-2xl border border-slate-200 shadow-sm ${className}`}
      {...rest}
    >
      {children}
    </Animated.View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => { scale.value = withSpring(0.985, { damping: 16 }); }}
      onPressOut={() => { scale.value = withSpring(1, { damping: 16 }); }}
    >
      {content}
    </Pressable>
  );
}
