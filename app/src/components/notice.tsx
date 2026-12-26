import { Linking, StyleSheet, Text, View } from 'react-native';

import { Tile } from '@/components/tile';
import { Palette, Spacing, Surface, Type } from '@/constants/theme';
import type { Problem } from '@/lib/turn';

type NoticeProps = { problem: Problem; onRetry: () => void };

/** Says what went wrong, with a button when there's something to do about it. */
export function Notice({ problem: { message, fix }, onRetry }: NoticeProps) {
  return (
    <View accessibilityLiveRegion="assertive" style={styles.notice}>
      <Text style={styles.message}>{message}</Text>
      {fix === 'retry' && <Tile label="Try again" onPress={onRetry} style={styles.button} />}
      {fix === 'settings' && (
        <Tile label="Open settings" onPress={() => Linking.openSettings()} style={styles.button} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Surface.borderRadius,
    backgroundColor: Palette.problem,
  },
  message: { flex: 1, fontFamily: Type.heading, fontSize: 16, lineHeight: 22, color: Palette.ink },
  button: { paddingHorizontal: Spacing.three },
});
