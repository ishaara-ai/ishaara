import { useRef } from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';

import { Caption, Palette, Spacing, Surface, Type } from '@/constants/theme';
import type { TurnState } from '@/lib/turn';

type HeardCardProps = {
  state: TurnState;
  listening: boolean;
  /** Draws the box around it, for when it has its own column. */
  framed: boolean;
};

/** Live captions of what family said, or the user's last reply until they say more. */
export function HeardCard({ state: { heard, pending, history }, listening, framed }: HeardCardProps) {
  const scroll = useRef<ScrollViewInstance>(null);
  const last = history.at(-1);
  const waiting = pending > 0 ? 'Writing it down…' : listening && !heard ? 'Listening…' : '';
  const empty = framed && !heard && !last && waiting === '';

  return (
    <ScrollView
      ref={scroll}
      style={[styles.scroll, framed && styles.frame]}
      contentContainerStyle={[styles.content, framed && styles.framedContent]}
      onContentSizeChange={() => scroll.current?.scrollToEnd()}>
      <View accessibilityLiveRegion="polite" style={styles.lines}>
        {heard ? (
          <>
            <Text style={styles.label}>They said</Text>
            <Text style={styles.speech}>{heard}</Text>
          </>
        ) : (
          last && (
            <>
              <Text style={styles.label}>You said</Text>
              <Text style={[styles.speech, styles.past]}>{last.text}</Text>
            </>
          )
        )}
      </View>
      {waiting !== '' && <Text style={styles.label}>{waiting}</Text>}
      {empty && <Text style={styles.label}>What they say will show here.</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Always leaves room to read a line or two.
  scroll: { flex: 1, minHeight: 88 },
  frame: Surface,
  framedContent: { padding: Spacing.four },
  content: { flexGrow: 1, gap: Spacing.two, paddingVertical: Spacing.two },
  lines: { gap: Spacing.one },
  label: Caption,
  // Tall lines, so vowel marks above and below Indian letters aren't cut off.
  speech: { fontFamily: Type.speech, fontSize: 26, lineHeight: 40, color: Palette.ink },
  past: { color: Palette.inkSoft },
});
