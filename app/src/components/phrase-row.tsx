import { StyleSheet, View } from 'react-native';

import { Tile } from '@/components/tile';
import { Spacing } from '@/constants/theme';
import { PHRASES, type Phrase } from '@/lib/phrases';

type PhraseRowProps = { disabled: boolean; onPress: (phrase: Phrase) => void };

/** Lines that are spoken as soon as they're tapped. */
export function PhraseRow({ disabled, onPress }: PhraseRowProps) {
  return (
    <View style={styles.row}>
      {PHRASES.map((phrase) => (
        <Tile
          key={phrase.label}
          label={phrase.label}
          accessibilityLabel={`Say ${phrase.label} now`}
          disabled={disabled}
          onPress={() => onPress(phrase)}
          style={styles.tile}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  tile: { flex: 1 },
});
