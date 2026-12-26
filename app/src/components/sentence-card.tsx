import { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';

import { Tile } from '@/components/tile';
import { Caption, Palette, Spacing, Surface, Type } from '@/constants/theme';
import type { TurnState } from '@/lib/turn';

// What the server accepts for one spoken line.
const MAX_LENGTH = 400;

type SentenceCardProps = {
  state: TurnState;
  joining: boolean;
  editing: boolean;
  onEditing: (editing: boolean) => void;
  onEdit: (text: string) => void;
  onSpeak: () => void;
  onStop: () => void;
};

/** The sentence the phone will say. Nothing is heard until Speak is tapped. */
export function SentenceCard(props: SentenceCardProps) {
  const { state, joining, editing, onEditing, onSpeak, onStop } = props;
  const { draft, speaking } = state;
  if (editing) return <Editor {...props} />;

  const text = (speaking ?? draft)?.text;
  return (
    <View style={styles.section}>
      <Text style={styles.title}>{speaking ? 'Speaking' : 'Your sentence'}</Text>
      <View style={[styles.box, speaking !== null && styles.speaking]} accessibilityLiveRegion="polite">
        {text ? (
          <Text style={[styles.text, speaking !== null && styles.speakingText]}>{text}</Text>
        ) : (
          <Text style={styles.empty}>
            {joining ? 'Joining your answers…' : 'Pick one or more answers, or type your own.'}
          </Text>
        )}
      </View>
      <View style={styles.row}>
        <Tile
          label={draft ? 'Change it' : 'Type'}
          disabled={speaking !== null || joining}
          onPress={() => onEditing(true)}
          style={styles.side}
        />
        {speaking ? (
          <Tile label="Stop" kind="main" onPress={onStop} style={styles.main} />
        ) : (
          <Tile label="Speak" kind="main" disabled={!draft} onPress={onSpeak} style={styles.main} />
        )}
      </View>
    </View>
  );
}

function Editor({ state, onEditing, onEdit }: SentenceCardProps) {
  const [text, setText] = useState(state.draft?.text ?? '');

  function done() {
    if (text.trim() !== (state.draft?.text ?? '')) onEdit(text);
    onEditing(false);
  }

  return (
    <View style={styles.section}>
      <Text style={styles.title}>Your sentence</Text>
      <TextInput
        autoFocus
        multiline
        submitBehavior="blurAndSubmit"
        // Browsers only know the older name for this. Without it, Enter adds a line.
        {...(Platform.OS === 'web' && { blurOnSubmit: true })}
        returnKeyType="done"
        accessibilityLabel="Your sentence"
        placeholder="Type in Hindi or Hinglish"
        placeholderTextColor={Palette.inkSoft}
        maxLength={MAX_LENGTH}
        value={text}
        onChangeText={setText}
        onSubmitEditing={done}
        style={[styles.box, styles.text, styles.input]}
      />
      <View style={styles.row}>
        <Tile label="Cancel" onPress={() => onEditing(false)} style={styles.side} />
        <Tile label="Done" kind="main" onPress={done} style={styles.main} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  title: Caption,
  box: {
    ...Surface,
    minHeight: 84,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
  },
  speaking: { borderColor: Palette.indigo },
  text: { fontFamily: Type.speech, fontSize: 21, lineHeight: 32, color: Palette.ink },
  speakingText: { fontSize: 28, lineHeight: 42 },
  empty: { fontFamily: Type.heading, fontSize: 16, lineHeight: 24, color: Palette.inkSoft },
  input: { maxHeight: 150, borderColor: Palette.indigo, textAlignVertical: 'top' },
  row: { flexDirection: 'row', gap: Spacing.two },
  side: { flex: 1 },
  main: { flex: 2 },
});
