import { StyleSheet, Text, View } from 'react-native';

import { Tile } from '@/components/tile';
import { Caption, Spacing } from '@/constants/theme';
import type { Suggestion } from '@/lib/api';
import { includesAnswer, type TurnState } from '@/lib/turn';

type AnswerGridProps = {
  state: TurnState;
  onToggle: (suggestion: Suggestion) => void;
  onMore: () => void;
};

/** The suggested answers as short labels. Any number can be picked. */
export function AnswerGrid({ state, onToggle, onMore }: AnswerGridProps) {
  const { suggestions, picks, wanted, speaking } = state;
  const isPicked = (item: Suggestion) => includesAnswer(picks, item);
  // Picks from before "More" stay on screen, so they can still be taken back.
  const earlier = picks.filter((pick) => !includesAnswer(suggestions, pick));
  const answers = [...earlier, ...suggestions];
  const title = wanted ? 'Finding answers…' : answers.length > 0 ? 'Tap your answer' : '';

  return (
    <View style={styles.section}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.grid}>
        {answers.map((item) => (
          <Tile
            key={item.text}
            label={item.label}
            accessibilityLabel={`${item.label}. ${item.text}`}
            kind={isPicked(item) ? 'picked' : 'plain'}
            checked={isPicked(item)}
            disabled={speaking !== null}
            onPress={() => onToggle(item)}
            style={styles.cell}
          />
        ))}
        {answers.length > 0 && (
          <Tile
            label="More"
            accessibilityLabel="More answers"
            disabled={wanted || speaking !== null}
            onPress={onMore}
            style={[styles.cell, styles.more]}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  title: Caption,
  // Room for two rows, so the buttons below don't jump when the answers arrive.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, minHeight: 112 },
  // Three to a row, with the gaps taken off.
  cell: { flexBasis: '31%', flexGrow: 1, maxWidth: '32.2%' },
  more: { backgroundColor: 'transparent' },
});
