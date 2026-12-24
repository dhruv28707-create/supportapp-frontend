import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

// One native animation per visible loader. Stay still until the device
// preference is known and release the loop when the content arrives.
function useCycle(duration: number) {
  const phase = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(phase, {
      toValue: 1, duration, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    let active = true;
    let changed = false;
    const apply = (reduce: boolean) => {
      loop.stop();
      loop.reset();
      if (!reduce) loop.start();
    };
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', reduce => {
      changed = true;
      apply(reduce);
    });
    AccessibilityInfo.isReduceMotionEnabled().then(reduce => {
      if (active && !changed) apply(reduce);
    }).catch(() => {});
    return () => {
      active = false;
      subscription.remove();
      loop.stop();
    };
  }, [duration, phase]);
  return phase;
}

type OrbProps = { name: string; accent: string; ink: string };

export function ThinkingOrb({ name, accent, ink }: OrbProps) {
  const phase = useCycle(3000);
  const breathe = (min: number, max: number) => phase.interpolate({
    inputRange: [0, 0.5, 1], outputRange: [min, max, min],
  });
  return (
    <View style={s.status} accessible accessibilityRole="progressbar"
      accessibilityLiveRegion="polite" accessibilityLabel={name + ' is thinking'}>
      <View style={s.orbSpace}>
        <Animated.View style={[s.halo, { backgroundColor: accent, opacity: breathe(0.18, 0.08),
          transform: [{ scale: breathe(0.82, 1.12) }] }]} />
        <Animated.View style={[s.orb, { backgroundColor: accent,
          transform: [{ scale: breathe(0.93, 1.06) }] }]}>
          <View style={s.shine} />
        </Animated.View>
        <Animated.View style={[s.orbit, {
          transform: [{ rotate: phase.interpolate({ inputRange: [0, 1], outputRange: ['35deg', '395deg'] }) }],
        }]}>
          <View style={[s.satellite, { backgroundColor: accent }]} />
          <View style={[s.satellite, s.small, { backgroundColor: accent }]} />
        </Animated.View>
      </View>
      <Text style={[s.caption, { color: ink }]}>{name} is thinking…</Text>
    </View>
  );
}

const labels = {
  companions: 'Loading companions',
  chat: 'Loading messages',
  history: 'Loading conversations',
  pricing: 'Loading prices',
};

export function Skeleton({ screen }: { screen: keyof typeof labels }) {
  const phase = useCycle(1800);
  const opacity = phase.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.95, 0.48, 0.95] });
  const grid = screen === 'companions';
  const pricing = screen === 'pricing';
  return (
    <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel={labels[screen]}
      pointerEvents="none" style={[s.placeholder, grid && s.grid, pricing && s.pricing, { opacity }]}>
      {screen === 'chat' ? (
        [false, true, false, true, false].map((mine, i) => (
          <View key={i} style={[s.turn, mine && s.mine]}>
            {!mine && <View style={[s.fill, s.chatAvatar]} />}
            <View style={[s.bubble, mine ? s.outgoing : s.incoming, { width: mine ? '46%' : '66%' }]}>
              <View style={s.fill} />
              {!mine && <View style={[s.fill, { width: i === 2 ? '80%' : '56%' }]} />}
            </View>
          </View>
        ))
      ) : grid ? (
        Array.from({ length: 8 }, (_, i) => (
          <View key={i} style={s.card}>
            <View style={[s.fill, s.avatar]} />
            <View style={[s.fill, { width: i % 3 === 0 ? '56%' : '42%' }]} />
          </View>
        ))
      ) : (
        <>
          {pricing && <View style={s.options}><View style={s.plan} /><View style={s.plan} /></View>}
          {Array.from({ length: pricing ? 8 : 6 }, (_, i) => (
            <View key={i} style={s.row}>
              <View style={[s.fill, pricing ? s.chatAvatar : s.avatar]} />
              <View style={s.copy}>
                <View style={[s.fill, { width: i % 2 ? '46%' : '62%' }]} />
                {!pricing && <View style={[s.fill, { width: '92%', height: 8 }]} />}
              </View>
              <View style={[s.fill, { width: pricing ? 54 : 32, height: 9 }]} />
            </View>
          ))}
        </>
      )}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 6, gap: 9 },
  caption: { fontSize: 13, fontWeight: '500', flexShrink: 1 },
  orbSpace: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 34, height: 34, borderRadius: 17 },
  orb: {
    width: 22, height: 22, borderRadius: 11, overflow: 'hidden',
    experimental_backgroundImage: 'radial-gradient(circle at 32% 26%, #ffffffde 0%, #ffffff55 28%, #ffffff00 57%, #00000038 88%)',
  },
  shine: { width: 5, height: 3, marginLeft: 5, marginTop: 4, borderRadius: 3,
    backgroundColor: '#ffffffd0', transform: [{ rotate: '-32deg' }] },
  orbit: { position: 'absolute', height: 35, width: 35, alignItems: 'center', justifyContent: 'space-between' },
  satellite: { width: 5, height: 5, borderRadius: 3 },
  small: { width: 3, height: 3, opacity: 0.65 },
  placeholder: { padding: 16, gap: 12, overflow: 'hidden' },
  fill: { height: 11, backgroundColor: colors.borderStrong, borderRadius: 8 },
  grid: { padding: 0, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14, columnGap: 0 },
  card: { width: '47%', height: 114, alignItems: 'center', justifyContent: 'center', gap: 12,
    backgroundColor: colors.primarySofter, borderRadius: 20 },
  avatar: { width: 46, height: 46, borderRadius: 23 },
  chatAvatar: { width: 32, height: 32, borderRadius: 16 },
  row: { flexDirection: 'row', padding: 14, alignItems: 'center', gap: 12, borderRadius: 16, backgroundColor: colors.primarySofter },
  copy: { flex: 1, gap: 10 },
  turn: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  mine: { justifyContent: 'flex-end' },
  bubble: { gap: 9, borderRadius: 18, backgroundColor: colors.primarySofter, padding: 14 },
  incoming: { borderBottomLeftRadius: 4 },
  outgoing: { borderBottomRightRadius: 4 },
  pricing: { padding: 0 },
  options: { flexDirection: 'row', gap: 12 },
  plan: { flex: 1, height: 96, borderRadius: 18, backgroundColor: colors.primarySofter },
});
