import { useEffect, useRef, type RefObject } from 'react';

import { useWords } from '@/hooks/use-stored';
import { MAX_SPOKEN } from '@/lib/server/api';

// A longer sentence gets a third line.
const LONG = 48;

type SentenceBoxProps = {
  box: RefObject<HTMLTextAreaElement | null>;
  text: string;
  /** True while picked answers are being joined into one sentence. */
  joining: boolean;
  onEdit: (text: string) => void;
  onTyping: (typing: boolean) => void;
  onFold: () => void;
};

/** The one place where a sentence is made. Tapped answers land here, and it can be typed in. */
export function SentenceBox({ box, text, joining, onEdit, onTyping, onFold }: SentenceBoxProps) {
  const words = useWords();
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Shows the end of a long sentence, where a tapped answer was just added.
  useEffect(() => {
    const element = box.current;
    if (element && document.activeElement !== element) element.scrollTo(0, element.scrollHeight);
  }, [box, text]);

  function onFocus() {
    clearTimeout(leaving.current);
    // A keyboard on the screen takes the room of the answers. One on a desk doesn't.
    if (window.matchMedia('(pointer: coarse)').matches) onTyping(true);
    // Most want to add to the sentence, not to type in the middle of it.
    setTimeout(() => {
      const end = box.current?.value.length ?? 0;
      box.current?.setSelectionRange(end, end);
    });
  }

  function onBlur() {
    // The answers come back once the keyboard has gone, so that nothing jumps twice.
    leaving.current = setTimeout(() => onTyping(false), 250);
  }

  return (
    <textarea
      ref={box}
      aria-label={words.boxHint}
      placeholder={words.boxHint}
      autoComplete="off"
      enterKeyHint="done"
      maxLength={MAX_SPOKEN}
      value={text}
      onChange={(event) => onEdit(event.target.value)}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onFold();
        // Enter never speaks. Hindi keyboards also use it to pick a word.
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      className={`block w-full shrink-0 resize-none rounded-[26px] border-[2.5px] border-text bg-bg px-4.5 py-3.5 text-[26px] leading-[35px] font-semibold outline-none transition-[height,color] duration-150 placeholder:font-medium placeholder:text-text-2 short:py-2 short:text-2xl short:leading-8 ${text.length > LONG ? 'h-34 short:h-29' : 'h-25.5 short:h-21'} ${joining ? 'text-text-2' : ''}`}
    />
  );
}
