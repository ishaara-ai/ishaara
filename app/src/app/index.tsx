import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AnswerGrid } from '@/components/answer-grid';
import { HeardCard } from '@/components/heard-card';
import { ListenBar } from '@/components/listen-bar';
import { MicButton } from '@/components/mic-button';
import { Notice } from '@/components/notice';
import { PhraseRow } from '@/components/phrase-row';
import { SentenceCard } from '@/components/sentence-card';
import { Tile } from '@/components/tile';
import { Waveform } from '@/components/waveform';
import { Palette, Spacing, Type } from '@/constants/theme';
import { useConversation, type Conversation } from '@/hooks/use-conversation';
import { useWide } from '@/hooks/use-wide';

export default function TalkScreen() {
  const conversation = useConversation();
  const [editing, setEditing] = useState(false);
  const { heard, history, draft } = conversation.state;
  const started = heard !== '' || history.length > 0 || draft !== null || editing;

  return (
    <>
      <StatusBar style="dark" />
      {conversation.listening && <KeepAwake />}
      {started ? (
        <Talk conversation={conversation} editing={editing} onEditing={setEditing} />
      ) : (
        <Welcome conversation={conversation} onType={() => setEditing(true)} />
      )}
    </>
  );
}

/** Android turns the mic off when the screen sleeps, so keep it on while listening. */
function KeepAwake() {
  // Browsers may refuse this, for example on low battery. That isn't worth an error.
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });
  return null;
}

/** Before anyone has said anything. */
function Welcome({ conversation, onType }: { conversation: Conversation; onType: () => void }) {
  const { state, listening, bars } = conversation;
  const { speaking, problem, pending } = state;
  const wide = useWide();

  return (
    <View style={[styles.screen, styles.welcome]}>
      <SafeAreaView
        style={[styles.content, styles.narrow, wide && styles.welcomeWide, SCROLL_IF_SHORT]}>
        <Text style={styles.name}>Ishaara</Text>
        <Text style={styles.title} accessibilityLiveRegion="polite">
          {speaking?.text ?? (pending > 0 ? 'Writing it down' : listening ? 'Listening' : 'Ready to listen')}
        </Text>

        <View style={styles.mic}>
          <Waveform bars={bars} side="left" />
          <MicButton
            listening={listening}
            disabled={speaking !== null}
            bars={bars}
            onToggle={conversation.toggleListening}
          />
          <Waveform bars={bars} side="right" />
        </View>
        <Text style={styles.caption}>
          {listening ? 'Tap to stop' : 'Tap to start a conversation'}
        </Text>

        <View style={styles.bottom}>
          {problem && <Notice problem={problem} onRetry={conversation.retry} />}
          <PhraseRow disabled={speaking !== null} onPress={conversation.speakPhrase} />
          <Tile label="Type something to say" disabled={speaking !== null} onPress={onType} />
        </View>
      </SafeAreaView>
    </View>
  );
}

type TalkProps = {
  conversation: Conversation;
  editing: boolean;
  onEditing: (editing: boolean) => void;
};

function Talk({ conversation, editing, onEditing }: TalkProps) {
  const { state, joining, listening, bars } = conversation;
  const speaking = state.speaking !== null;
  const wide = useWide();

  const heard = <HeardCard state={state} listening={listening} framed={wide} />;
  const listen = (
    <ListenBar
      listening={listening}
      speaking={speaking}
      bars={bars}
      onToggle={conversation.toggleListening}
    />
  );
  const reply = (
    <>
      {state.problem && <Notice problem={state.problem} onRetry={conversation.retry} />}
      {/* On a phone, the keyboard needs the room while they type. */}
      {(wide || !editing) && (
        <AnswerGrid state={state} onToggle={conversation.toggle} onMore={conversation.more} />
      )}
      <SentenceCard
        state={state}
        joining={joining}
        editing={editing}
        onEditing={onEditing}
        onEdit={conversation.edit}
        onSpeak={conversation.speak}
        onStop={conversation.stopSpeaking}
      />
      {(wide || !editing) && <PhraseRow disabled={speaking} onPress={conversation.speakPhrase} />}
    </>
  );

  return (
    <View style={[styles.screen, styles.talk]}>
      <SafeAreaView style={styles.fill}>
        {wide ? (
          <View style={styles.columns}>
            <View style={[styles.column, styles.stack]}>
              {heard}
              {listen}
            </View>
            <View style={[styles.column, styles.stack, styles.reply]}>{reply}</View>
          </View>
        ) : (
          <KeyboardAvoidingView
            behavior="padding"
            style={[styles.content, styles.narrow, styles.stack, SCROLL_IF_SHORT]}>
            {heard}
            {reply}
            {listen}
          </KeyboardAvoidingView>
        )}
      </SafeAreaView>
    </View>
  );
}

// A browser window can be too short for everything. React Native's types don't know `auto`.
const SCROLL_IF_SHORT = Platform.select({ web: { overflow: 'auto' } as unknown as ViewStyle });

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flex: 1 },
  welcome: { backgroundColor: Palette.indigo, backgroundImage: Palette.gradient },
  talk: { backgroundColor: Palette.paper },
  content: { flex: 1, paddingHorizontal: Spacing.three, paddingVertical: Spacing.three },
  // Phones never reach this width.
  narrow: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  welcomeWide: { maxHeight: 720, marginVertical: 'auto' },
  columns: {
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.five,
    width: '100%',
    maxWidth: 1200,
    maxHeight: 800,
    margin: 'auto',
    padding: Spacing.five,
  },
  column: { flex: 1 },
  reply: { justifyContent: 'center', ...SCROLL_IF_SHORT },
  stack: { gap: Spacing.three },
  name: {
    paddingHorizontal: Spacing.two,
    fontFamily: Type.label,
    fontSize: 20,
    lineHeight: 28,
    color: Palette.indigo,
  },
  title: {
    marginTop: Spacing.four,
    paddingHorizontal: Spacing.two,
    fontFamily: Type.heading,
    fontSize: 36,
    lineHeight: 44,
    color: Palette.ink,
  },
  mic: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.six },
  caption: {
    marginTop: Spacing.three,
    textAlign: 'center',
    fontFamily: Type.label,
    fontSize: 17,
    lineHeight: 24,
    color: Palette.ink,
  },
  bottom: { flex: 1, justifyContent: 'flex-end', gap: Spacing.two, marginTop: Spacing.four },
});
