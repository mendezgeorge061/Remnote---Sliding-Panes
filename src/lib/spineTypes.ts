export type SpineDockSide = 'left' | 'peek' | 'middle' | 'right';

export interface SpineItem {
  id: string;
  paneId: string;
  spec: string;
  title: string;
  emoji?: string;
}

export interface DockSpineEntry {
  item: SpineItem;
  isFocused: boolean;
  isOpen: boolean;
}

export interface SpinesSharedState {
  enabled: boolean;
  spineWidth: number;
  showActiveSpine: boolean;
  totalSpines: number;
  leftEntries: DockSpineEntry[];
  peekEntry: DockSpineEntry | null;
  middleEntry: DockSpineEntry | null;
  rightEntries: DockSpineEntry[];
  slideSeq: number;
  didSlide: boolean;
}

export const SESSION_STATE_KEY = 'sliding-spines-state-v4';
export const LOCAL_STACK_KEY = 'sliding-spines-stack-v4';

const LEADING_EMOJI_RE =
  /^\s*(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s*(.*)$/u;

/**
 * Separates a leading emoji from a document title so the emoji stands upright
 * above the vertically rotated book-spine text.
 */
export function splitLeadingEmoji(rawTitle: string): { emoji?: string; title: string } {
  const trimmed = (rawTitle || '').trim();
  if (!trimmed) {
    return { title: 'Untitled' };
  }
  const match = LEADING_EMOJI_RE.exec(trimmed);
  if (!match) {
    return { title: trimmed };
  }
  const emoji = match[1];
  const rest = (match[2] || '').trim();
  return {
    emoji,
    title: rest || trimmed,
  };
}
