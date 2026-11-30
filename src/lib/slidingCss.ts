export interface DeckCardLayoutCss {
  paneId: string;
  leftCss: string;
  widthCss: string;
  zIndex: number;
  title: string;
  isFocused: boolean;
  isOpen: boolean;
}

export interface SlidingSpinesLayoutCss {
  active: boolean;
  spineWidth: number;
  cardShrinkPx: number;
  showActiveSpine: boolean;
  hideNativeTabBar: boolean;
  cards: DeckCardLayoutCss[];
  leftDockWidth: number;
  leftGrowPx: number;
  peekLeftCss: string | null;
  middleLeftCss: string | null;
  rightDockWidth: number;
  rightGrowPx: number;
  didSlide: boolean;
  slideSeq: number;
  enteringPaneId?: string | null;
  closingPaneId?: string | null;
}

function cssString(value: string): string {
  return `"${(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[\r\n\t]+/g, ' ')}"`;
}

/**
 * Sliding Book-Spine Panes v4 — Live N-Pane Obsidian Stacked Deck Engine:
 *
 * - Keeps ALL `N` open RemNote panes mounted simultaneously in the DOM and
 *   positions each `.rn-multiple-window-pane.pane-id-<id>` directly inside
 *   `div.content__page` as an overlapping physical paper card (`z-index: 10 + i`).
 * - Switching tabs NEVER unmounts/remounts editors — cards glide smoothly via
 *   `transition: left 0.28s cubic-bezier(0.22, 1, 0.36, 1)`.
 * - Locks out RemNote's vertical tile flash on `Shift + Click` by defaulting
 *   any newly spawned `.rn-multiple-window-pane` straight into the right card slot.
 * - Each card carries a welded `::before` spine strip so spines never lag or
 *   detach during multi-tab sweeps, while the 4 interactive spine docks sit cleanly
 *   over the resting spine slots (`z-index: 60`) for hover, `×`, `+`, and clicks.
 */
export function buildSlidingPanesCss(layout: SlidingSpinesLayoutCss): string {
  const leftHost =
    '#multiple-windows-top > div.fade-in-first-load:has(> div > iframe[src*="widgetName=left_spines"])';
  const peekHost =
    '#multiple-windows-top > div.fade-in-first-load:has(> div > iframe[src*="widgetName=peek_spine"])';
  const middleHost =
    '#multiple-windows-top > div.fade-in-first-load:has(> div > iframe[src*="widgetName=middle_spine"])';
  const rightHost =
    '#multiple-windows-top > div.fade-in-first-load:has(> div > iframe[src*="widgetName=right_spines"])';
  const page = 'div.content__page:has(> #multiple-windows-top)';

  const baseHideCss = `/* Sliding Book-Spine Panes v4 — Helper Defaults */
${leftHost},
${peekHost},
${middleHost},
${rightHost} {
  display: none !important;
  width: 0 !important;
  height: 0 !important;
}
`;

  if (!layout.active) {
    return baseHideCss;
  }

  const s = Math.max(28, Math.round(layout.spineWidth || 38));
  const K = Math.max(0, Math.round(layout.cardShrinkPx || Math.round(1.65 * s)));
  const L = Math.max(0, Math.round(layout.leftDockWidth));
  const R = Math.max(0, Math.round(layout.rightDockWidth));
  const dur = '0.34s';
  const ease = 'cubic-bezier(0.25, 0.85, 0.3, 1)';

  const pageBg =
    'var(--kf-bg-main, var(--ng-bg-main, var(--rn-clr-background-primary, #f8f6f1)))';
  const spineInactiveBg =
    'var(--kf-bg-sidebar, var(--ng-bg-paper, var(--rn-clr-background-secondary, #f1ede6)))';
  const border =
    'var(--kf-border, var(--ng-border, var(--rn-clr-border-opaque, rgba(128, 128, 128, 0.25))))';
  const accent =
    'var(--kf-accent, var(--ng-accent-yellow, var(--rn-clr-background-accent, #6b7f62)))';
  const ink =
    'var(--kf-text-ink, var(--ng-text-ink, var(--rn-clr-content-primary, #2c2825)))';
  const muted =
    'var(--kf-text-muted, var(--ng-text-muted, var(--rn-clr-content-secondary, #7a7267)))';

  const tabBarRule = layout.hideNativeTabBar
    ? `
div.content__page > #multiple-windows-top {
  position: static !important;
  height: 0px !important;
  min-height: 0px !important;
  max-height: 0px !important;
  overflow: visible !important;
  padding: 0 !important;
  margin: 0 !important;
  border: 0 !important;
}

div.content__page > #multiple-windows-top > :not(.fade-in-first-load) {
  display: none !important;
}
`
    : `
div.content__page > #multiple-windows-top {
  position: static !important;
  overflow: visible !important;
}
`;

  const isSinglePane = layout.cards.length <= 1;

  // When only 1 tab is open, keep RemNote's pane in 100% native normal flow
  // with simple padding-left for the single left spine (no absolute positioning!).
  if (isSinglePane) {
    return `/* Sliding Book-Spine Panes v4.1 — Native 1-Tab Flow */
${page} {
  position: relative !important;
  padding-left: ${L}px !important;
  padding-right: 0 !important;
  box-sizing: border-box !important;
  overflow-x: hidden !important;
  background-color: ${pageBg} !important;
}
${tabBarRule}
${leftHost} {
  display: ${L > 0 ? 'block' : 'none'} !important;
  position: absolute !important;
  top: 0 !important;
  bottom: 0 !important;
  left: 0 !important;
  width: ${L}px !important;
  height: 100% !important;
  margin: 0 !important;
  padding: 0 !important;
  z-index: 60 !important;
  overflow: hidden !important;
  border: 0 !important;
  box-shadow: none !important;
  background: transparent !important;
  pointer-events: ${L > 0 ? 'auto' : 'none'} !important;
}

${peekHost},
${middleHost},
${rightHost} {
  display: none !important;
  width: 0 !important;
  height: 0 !important;
  pointer-events: none !important;
}

${leftHost} > div:first-child,
${leftHost} > div:first-child > iframe {
  width: 100% !important;
  height: 100% !important;
  display: block !important;
  border: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
}
`;
  }

  // Per-card rules keyed by RemNote's `pane-id-<id>` class using exact attribute token
  // matching `[class~="pane-id-..."]` so dots/colons/digits in RemNote's paneId NEVER
  // invalidate the CSS selector!
  const cardRules = layout.cards
    .map((card, idx) => {
      const safeId = (card.paneId || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      const sel = `${page} .rn-multiple-window-pane[class~="pane-id-${safeId}"]`;
      // Only cast the wide outer page shadow on OPEN cards — never on collapsed
      // edge spines (otherwise stacked card shadows darken only the top 0..36px
      // `×` zone above leftHost/rightHost!).
      const shadowLight =
        idx > 0 && card.isOpen
          ? '-14px 0 32px -8px rgba(0, 0, 0, 0.16), -3px 0 8px -2px rgba(0, 0, 0, 0.06)'
          : 'none';
      const shadowDark =
        idx > 0 && card.isOpen
          ? '-18px 0 40px -6px rgba(0, 0, 0, 0.54), -4px 0 10px -2px rgba(0, 0, 0, 0.3)'
          : 'none';

      const spineBg = card.isOpen ? pageBg : spineInactiveBg;
      const spineColor = card.isFocused ? ink : muted;
      const topBar = card.isFocused ? `3px solid ${accent}` : '2px solid transparent';

      const weldedSpineRule = layout.showActiveSpine
        ? `
${sel}::before {
  content: ${cssString(card.title)} !important;
  position: absolute !important;
  top: 0 !important;
  bottom: 0 !important;
  left: 0 !important;
  width: ${s}px !important;
  z-index: 5 !important;
  box-sizing: border-box !important;
  padding: 68px 0 14px 0 !important;
  writing-mode: vertical-lr !important;
  text-orientation: mixed !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  line-height: ${s}px !important;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif !important;
  font-size: 12px !important;
  font-weight: ${card.isFocused ? 600 : 500} !important;
  letter-spacing: 0.03em !important;
  color: ${spineColor} !important;
  background-color: ${spineBg} !important;
  box-shadow: none !important;
  border-top: ${topBar} !important;
  border-left: ${idx === 0 ? '0' : `1px solid ${border}`} !important;
  border-right: 1px solid ${border} !important;
  pointer-events: none !important;
}
.dark ${sel}::before {
  box-shadow: none !important;
}
`
        : '';

      return `
${sel} {
  position: absolute !important;
  top: 0 !important;
  bottom: 0 !important;
  left: ${card.leftCss} !important;
  width: ${card.widthCss} !important;
  height: 100% !important;
  z-index: ${card.zIndex} !important;
  padding-left: ${layout.showActiveSpine ? s : 0}px !important;
  box-sizing: border-box !important;
  contain: layout style !important;
  background-color: ${pageBg} !important;
  border: 0 !important;
  border-left: ${layout.showActiveSpine ? '0' : `1px solid ${border}`} !important;
  box-shadow: ${shadowLight} !important;
  transition: left ${dur} ${ease} !important;
  will-change: left !important;
}

.dark ${sel} {
  box-shadow: ${shadowDark} !important;
}
${weldedSpineRule}`;
    })
    .join('\n');

  // During an active slide (`didSlide`), hold newly arriving dock slots and interior
  // overlay iframes until the moving card (which carries BOTH its native `×` AND its
  // welded `::before` spine) lands at 100% — so `×` and spine ALWAYS move as 1 unit!
  const leftHoldRule =
    layout.didSlide && layout.leftGrowPx > 0
      ? `
@keyframes sp-left-hold-${layout.slideSeq} {
  0% { clip-path: inset(0 ${Math.round(layout.leftGrowPx)}px 0 0); }
  100% { clip-path: inset(0 0 0 0); }
}
${leftHost} {
  animation: sp-left-hold-${layout.slideSeq} ${dur} steps(1, end) both !important;
}
`
      : '';

  const rightHoldRule =
    layout.didSlide && layout.rightGrowPx > 0
      ? `
@keyframes sp-right-hold-${layout.slideSeq} {
  0% { clip-path: inset(0 0 0 ${Math.round(layout.rightGrowPx)}px); }
  100% { clip-path: inset(0 0 0 0); }
}
${rightHost} {
  animation: sp-right-hold-${layout.slideSeq} ${dur} steps(1, end) both !important;
}
`
      : '';

  const interiorSettleRule = layout.didSlide
    ? `
@keyframes sp-interior-settle-${layout.slideSeq} {
  0% { opacity: 0; }
  95% { opacity: 0; }
  100% { opacity: 1; }
}
${peekHost},
${middleHost} {
  animation: sp-interior-settle-${layout.slideSeq} ${dur} linear both !important;
}
${leftHoldRule}${rightHoldRule}`
    : '';

  const enteringRule = layout.enteringPaneId
    ? `
@keyframes sp-card-enter-${layout.slideSeq} {
  0% {
    opacity: 0;
    transform: translate3d(72px, 0, 0);
  }
  100% {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}
${page} .rn-multiple-window-pane[class~="pane-id-${layout.enteringPaneId.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"] {
  animation: sp-card-enter-${layout.slideSeq} 0.32s ${ease} both !important;
}
`
    : '';

  const closingRule = layout.closingPaneId
    ? `
${page} .rn-multiple-window-pane[class~="pane-id-${layout.closingPaneId.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"] {
  opacity: 0 !important;
  transform: translate3d(44px, 0, 0) !important;
  pointer-events: none !important;
  transition: opacity 0.16s ease, transform 0.16s ${ease} !important;
  z-index: 45 !important;
}
`
    : '';

  const showPeek = Boolean(layout.peekLeftCss) && layout.showActiveSpine;
  const showMiddle = Boolean(layout.middleLeftCss) && layout.showActiveSpine;
  const fallbackLeft = layout.cards.length <= 2 ? '50%' : `calc(50% + ${K}px)`;
  const fallbackWidth = layout.cards.length <= 2 ? '50%' : `calc(50% - ${K}px)`;

  const closeBtnLeft = Math.max(2, Math.round((s - 24) / 2));
  const nativeCloseBtnRules = layout.showActiveSpine
    ? `
/* Lift RemNote's native Close Pane button into the top 36px of EVERY spine so
   clicking '×' closes ONLY that 1 pane natively in <16ms (zero full-stack remount!). */
${page} .rn-multiple-window-pane .mosaic-window-toolbar {
  position: static !important;
  overflow: visible !important;
}
${page} .rn-multiple-window-pane .rn-pane__top-bar {
  position: static !important;
  transform: none !important;
  opacity: 1 !important;
  pointer-events: none !important;
  background: transparent !important;
}
${page} .rn-multiple-window-pane .rn-pane__top-bar > *:not(:has(.rn-pane__close-btn)) {
  opacity: 0 !important;
  transition: opacity 0.2s ease !important;
}
${page} .rn-multiple-window-pane .mosaic-window-toolbar:hover .rn-pane__top-bar > * {
  opacity: 1 !important;
  pointer-events: auto !important;
}
${page} .rn-multiple-window-pane .rn-pane__top-bar :has(.rn-pane__close-btn) {
  position: static !important;
  opacity: 1 !important;
  visibility: visible !important;
  pointer-events: none !important;
}
${page} .rn-multiple-window-pane [data-cy="toolbar-right-content"] > :not(.rn-pane__close-btn):not(:has(.rn-pane__close-btn)) {
  opacity: 0 !important;
  transition: opacity 0.2s ease !important;
}
${page} .rn-multiple-window-pane .mosaic-window-toolbar:hover [data-cy="toolbar-right-content"] > :not(.rn-pane__close-btn) {
  opacity: 1 !important;
  pointer-events: auto !important;
}
${page} .rn-multiple-window-pane .rn-pane__close-btn {
  position: absolute !important;
  top: 7px !important;
  left: ${closeBtnLeft}px !important;
  width: 24px !important;
  min-width: 24px !important;
  height: 24px !important;
  padding: 0 !important;
  margin: 0 !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  z-index: 45 !important;
  opacity: 0.62 !important;
  visibility: visible !important;
  pointer-events: auto !important;
  cursor: pointer !important;
  background: transparent !important;
  background-color: transparent !important;
  border: 0 !important;
  outline: 0 !important;
  box-shadow: none !important;
  border-radius: 4px !important;
  transform: scale(0.74) !important;
  transition: opacity 0.14s ease, background-color 0.14s ease !important;
}
${page} .rn-multiple-window-pane .rn-pane__close-btn:hover {
  opacity: 1 !important;
  background-color: rgba(128, 128, 128, 0.2) !important;
}
`
    : '';

  return `/* Sliding Book-Spine Panes v4.2 — Instant Native Close & Zero-Reflow Glide */
${page} {
  position: relative !important;
  width: 100% !important;
  height: 100% !important;
  padding: 0 !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
  background-color: ${pageBg} !important;
}

/* Keep RemNote's underlying PanelGroup wrappers alive (positive dimensions, no NaN)
   while un-trapping absolute positioning so every .rn-multiple-window-pane anchors to ${page} */
${page} > :not(#multiple-windows-top),
${page} div[data-panel-group],
${page} div[data-panel] {
  position: static !important;
  overflow: visible !important;
  min-width: 120px !important;
  min-height: 120px !important;
}

${page} div[data-panel-resize-handle-id],
${page} [data-resize-handle],
${page} div[data-panel-group] > div.w-1\\.5 {
  display: none !important;
  width: 0 !important;
  height: 0 !important;
  pointer-events: none !important;
}

/* Default fallback for any brand-new pane in the ~15ms before syncFromWindowTree assigns its slot:
   matches exact final card dimensions so Shift+Click NEVER flashes a tile or jumps width! */
${page} .rn-multiple-window-pane {
  position: absolute !important;
  top: 0 !important;
  bottom: 0 !important;
  left: ${fallbackLeft} !important;
  width: ${fallbackWidth} !important;
  height: 100% !important;
  z-index: 38 !important;
  padding-left: ${layout.showActiveSpine ? s : 0}px !important;
  box-sizing: border-box !important;
  background-color: ${pageBg} !important;
  border: 0 !important;
}
${tabBarRule}${nativeCloseBtnRules}${cardRules}${enteringRule}${closingRule}
${leftHost} {
  display: ${L > 0 ? 'block' : 'none'} !important;
  position: absolute !important;
  top: 36px !important;
  bottom: 0 !important;
  left: 0 !important;
  width: ${L}px !important;
  height: calc(100% - 36px) !important;
  margin: 0 !important;
  padding: 0 !important;
  z-index: 60 !important;
  overflow: hidden !important;
  border: 0 !important;
  box-shadow: none !important;
  background: transparent !important;
  pointer-events: ${L > 0 ? 'auto' : 'none'} !important;
}

${peekHost} {
  display: ${showPeek ? 'block' : 'none'} !important;
  position: absolute !important;
  top: 36px !important;
  bottom: 0 !important;
  left: ${layout.peekLeftCss ?? '0px'} !important;
  width: ${showPeek ? s : 0}px !important;
  height: calc(100% - 36px) !important;
  margin: 0 !important;
  padding: 0 !important;
  z-index: 60 !important;
  overflow: hidden !important;
  border: 0 !important;
  box-shadow: none !important;
  background: transparent !important;
  pointer-events: ${showPeek ? 'auto' : 'none'} !important;
}

${middleHost} {
  display: ${showMiddle ? 'block' : 'none'} !important;
  position: absolute !important;
  top: 36px !important;
  bottom: 0 !important;
  left: ${layout.middleLeftCss ?? '50%'} !important;
  width: ${showMiddle ? s : 0}px !important;
  height: calc(100% - 36px) !important;
  margin: 0 !important;
  padding: 0 !important;
  z-index: 60 !important;
  overflow: hidden !important;
  border: 0 !important;
  box-shadow: none !important;
  background: transparent !important;
  pointer-events: ${showMiddle ? 'auto' : 'none'} !important;
}

${rightHost} {
  display: ${R > 0 ? 'block' : 'none'} !important;
  position: absolute !important;
  top: 36px !important;
  bottom: 0 !important;
  right: 0 !important;
  width: ${R}px !important;
  height: calc(100% - 36px) !important;
  margin: 0 !important;
  padding: 0 !important;
  z-index: 60 !important;
  overflow: hidden !important;
  border: 0 !important;
  box-shadow: none !important;
  background: transparent !important;
  pointer-events: ${R > 0 ? 'auto' : 'none'} !important;
}

${leftHost} > div:first-child,
${peekHost} > div:first-child,
${middleHost} > div:first-child,
${rightHost} > div:first-child,
${leftHost} > div:first-child > iframe,
${peekHost} > div:first-child > iframe,
${middleHost} > div:first-child > iframe,
${rightHost} > div:first-child > iframe {
  width: 100% !important;
  height: 100% !important;
  display: block !important;
  border: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
}
${interiorSettleRule}`;
}
