import {
  AppEvents,
  declareIndexPlugin,
  WidgetLocation,
  type PaneRem,
  type PaneRemWindowTree,
  type ReactRNPlugin,
  type RemIdWindowTree,
} from '@remnote/plugin-sdk';
import { buildSlidingPanesCss, type DeckCardLayoutCss } from '../lib/slidingCss';
import {
  LOCAL_STACK_KEY,
  SESSION_STATE_KEY,
  splitLeadingEmoji,
  type DockSpineEntry,
  type SpineItem,
  type SpinesSharedState,
} from '../lib/spineTypes';

const CSS_ID = 'sliding-book-spine-panes';
const TITLE_POLL_MS = 1200;
const SUPPRESS_TREE_MS = 500;
const CARD_PCT = 50; // Each card is calc(50% - K), where K = 1.65 * spineWidth
const CARD_SHRINK_MULT = 1.65; // 2 * (50% - 1.65s) = 100% - 3.3s -> N=3..5 peek w/ 0 shift, N>=6 shifts!
const W_REF = 1520;

const SETTING_ENABLED = 'enabled';
const SETTING_SPINE_WIDTH = 'spine-width';
const SETTING_SHOW_ACTIVE_SPINE = 'show-active-spine';
const SETTING_HIDE_TOP_TABS = 'hide-top-tabs';
const SETTING_SIDEBAR_NEW_SPINE = 'sidebar-click-new-spine';

interface LeafPane {
  paneId: string;
  remId?: string;
}

interface ScrollCoord {
  pct: number; // % of workspace width
  px: number; // + px offset
}

interface SavedStack {
  specs: Array<{ spec: string; title: string; emoji?: string }>;
  focusedIndex: number;
}

interface CachedSettings {
  enabled: boolean;
  spineWidth: number;
  showActiveSpine: boolean;
  hideNativeTabBar: boolean;
  sidebarNewSpine: boolean;
}

let activePlugin: ReactRNPlugin | null = null;
let spines: SpineItem[] = [];
let focusedIndex = 0;
let currentScroll: ScrollCoord = { pct: 0, px: 0 };
let lastScrollSig = '0:0';
let lastLeftDockWidth = 0;
let lastRightDockWidth = 0;
let slideSeq = 0;
let enteringPaneId: string | null = null;
let closingPaneId: string | null = null;
let hasRestoredStartup = false;
let savedStartupStack: SavedStack | null = null;
let commandPaused = false;
let lastCss: string | null = null;
let lastPublishedJson: string | null = null;
let suppressTreeEventsUntil = 0;
let pollTimer: number | undefined;
let syncInFlight = false;
let syncPending = false;
let idCounter = 1;

const warmedSpecs = new Set<string>();

let cachedSettings: CachedSettings = {
  enabled: true,
  spineWidth: 38,
  showActiveSpine: true,
  hideNativeTabBar: true,
  sidebarNewSpine: false,
};

function nextSpineId(): string {
  return `sp_${Date.now().toString(36)}_${idCounter++}`;
}

function clampSpineWidth(width: number): number {
  if (!Number.isFinite(width)) return 38;
  return Math.max(28, Math.min(60, Math.round(width)));
}

function evalScrollPx(c: ScrollCoord): number {
  return (c.pct / 100) * W_REF + c.px;
}

function clampCoord(c: ScrollCoord, minC: ScrollCoord, maxC: ScrollCoord): ScrollCoord {
  const v = evalScrollPx(c);
  if (v <= evalScrollPx(minC)) return minC;
  if (v >= evalScrollPx(maxC)) return maxC;
  return c;
}

function cardShrinkPx(s: number): number {
  return Math.round(CARD_SHRINK_MULT * s);
}

/**
 * Computes the virtual deck scroll coordinate `(pct, px)` using Obsidian's exact
 * resolution-independent card width `W_card = 50% - 1.65 * s`:
 * - N = 2: 50% / 50% equal, zero shifting.
 * - N = 3, 4, 5: 0..2 collapsed spines + 1 peeking card + 2 equal open cards, ZERO shifting.
 * - N >= 6: 4+ collapsed spines -> smooth paper-over-paper shift between the two active cards.
 */
function updateDeckScrollForFocus(N: number, f: number, s: number): boolean {
  if (N <= 2) {
    const prev = lastScrollSig;
    currentScroll = { pct: 0, px: 0 };
    lastScrollSig = '0:0';
    return prev !== '0:0';
  }

  const K = cardShrinkPx(s);
  const minGlobal: ScrollCoord = { pct: 0, px: 0 };
  const maxGlobal: ScrollCoord = { pct: CARD_PCT * (N - 2), px: -N * K };

  const rawRight: ScrollCoord = {
    pct: CARD_PCT * (f - 1),
    px: (N - 1 - f) * s - (f + 1) * K,
  };
  const rawLeft: ScrollCoord = {
    pct: CARD_PCT * f,
    px: -f * (K + s),
  };

  const lo = clampCoord(rawRight, minGlobal, maxGlobal);
  const hi = clampCoord(rawLeft, minGlobal, maxGlobal);

  const curVal = evalScrollPx(currentScroll);
  const loVal = evalScrollPx(lo);
  const hiVal = evalScrollPx(hi);

  let next = currentScroll;
  if (loVal <= hiVal + 1) {
    // 2 full cards fit simultaneously (N = 3, 4, 5)! Only scroll if `f` is outside `[lo, hi]`.
    if (curVal < loVal - 1) {
      next = lo;
    } else if (curVal > hiVal + 1) {
      next = hi;
    } else {
      next = clampCoord(currentScroll, minGlobal, maxGlobal);
    }
  } else {
    // Tight viewport (N >= 6): rightmost card aligns right; earlier card aligns left
    // so its title & left edge stay 100% anchored next to its spine!
    next = f === N - 1 ? lo : hi;
  }

  currentScroll = next;
  const nextSig = `${next.pct.toFixed(2)}:${Math.round(next.px)}`;
  const changed = Math.abs(evalScrollPx(next) - curVal) > 1.5 || nextSig !== lastScrollSig;
  if (changed) {
    lastScrollSig = nextSig;
  }
  return changed;
}

function formatCardLeftCss(i: number, N: number, s: number, scroll: ScrollCoord): string {
  if (N <= 1) return '0px';
  if (N === 2) return i === 0 ? '0px' : '50%';
  const K = cardShrinkPx(s);
  const netPct = (i * CARD_PCT - scroll.pct).toFixed(4);
  const netPx = -(i * K + scroll.px);
  const sign = netPx >= 0 ? '+' : '-';
  const absPx = Math.abs(Math.round(netPx * 100) / 100);
  const midExpr = absPx === 0 ? `${netPct}%` : `calc(${netPct}% ${sign} ${absPx}px)`;
  return `clamp(${i * s}px, ${midExpr}, calc(100% - ${(N - i) * s}px))`;
}

async function getSetting<T>(plugin: ReactRNPlugin, id: string, fallback: T): Promise<T> {
  try {
    const val = await plugin.settings.getSetting<T>(id);
    if (val === undefined || val === null || (val as unknown) === '') {
      return fallback;
    }
    return val;
  } catch {
    return fallback;
  }
}

async function refreshCachedSettings(plugin: ReactRNPlugin): Promise<void> {
  const [enabled, rawWidth, showActiveSpine, hideNativeTabBar, sidebarNewSpine] =
    await Promise.all([
      getSetting<boolean>(plugin, SETTING_ENABLED, true),
      getSetting<number | string>(plugin, SETTING_SPINE_WIDTH, 38),
      getSetting<boolean>(plugin, SETTING_SHOW_ACTIVE_SPINE, true),
      getSetting<boolean>(plugin, SETTING_HIDE_TOP_TABS, true),
      getSetting<boolean>(plugin, SETTING_SIDEBAR_NEW_SPINE, false),
    ]);

  cachedSettings = {
    enabled,
    spineWidth: clampSpineWidth(Number(rawWidth)),
    showActiveSpine,
    hideNativeTabBar,
    sidebarNewSpine,
  };
}

function collectLeafPanes(node: PaneRemWindowTree | undefined | null, out: LeafPane[]): void {
  if (!node || typeof node !== 'object') return;
  if ('first' in node && 'second' in node) {
    collectLeafPanes(node.first as PaneRemWindowTree, out);
    collectLeafPanes(node.second as PaneRemWindowTree, out);
    return;
  }
  const leaf = node as PaneRem;
  if (leaf.paneId) {
    out.push({ paneId: leaf.paneId, remId: leaf.remId });
  }
}

async function getOrderedLeafPanes(plugin: ReactRNPlugin): Promise<LeafPane[]> {
  const leaves: LeafPane[] = [];
  try {
    const tree = await plugin.window.getCurrentWindowTree();
    collectLeafPanes(tree, leaves);
  } catch {
    // Ignore window tree lookup error
  }
  return leaves;
}

function leafToSpec(leaf: LeafPane): string {
  const remId = leaf.remId?.trim();
  return remId && remId.length > 0 ? remId : 'notes~';
}

function buildRowTreeFromSpecs(specs: string[]): RemIdWindowTree {
  if (specs.length <= 1) {
    return specs[0] || 'notes~';
  }
  const splitPct = Math.max(20, Math.min(80, Math.round(100 / specs.length)));
  return {
    direction: 'row',
    first: specs[0],
    second: buildRowTreeFromSpecs(specs.slice(1)),
    splitPercentage: splitPct,
  };
}

async function applySpecsToWindowTree(
  plugin: ReactRNPlugin,
  specs: string[],
  targetFocusIndex: number,
): Promise<void> {
  if (specs.length === 0) return;
  suppressTreeEventsUntil = Date.now() + SUPPRESS_TREE_MS;
  try {
    await plugin.window.setRemWindowTree(buildRowTreeFromSpecs(specs));
  } catch {
    try {
      await plugin.window.setCurrentWindowTreeFromString(specs[0]);
    } catch {
      // Ignore fallback error
    }
  }
  const leaves = await getOrderedLeafPanes(plugin);
  // Re-bind real new paneIds after explicit tree rebuild (only used on startup/close/add)
  spines = leaves.map((leaf, idx) => ({
    id: spines[idx]?.id || nextSpineId(),
    paneId: leaf.paneId,
    spec: leafToSpec(leaf),
    title: spines[idx]?.title || 'Loading…',
    emoji: spines[idx]?.emoji,
  }));
  focusedIndex = Math.max(0, Math.min(targetFocusIndex, Math.max(0, spines.length - 1)));
  if (spines[focusedIndex]?.paneId) {
    try {
      await plugin.window.setFocusedPaneId(spines[focusedIndex].paneId);
    } catch {
      // Ignore focus error
    }
  }
}

function warmSpineCache(plugin: ReactRNPlugin, spec: string): void {
  if (!spec || spec.endsWith('~') || warmedSpecs.has(spec)) return;
  warmedSpecs.add(spec);
  void (async () => {
    try {
      const rem = await plugin.rem.findOne(spec);
      if (rem) {
        await rem.getChildrenRem();
      }
    } catch {
      // Non-critical prefetch
    }
  })();
}

async function resolveSpecDisplay(
  plugin: ReactRNPlugin,
  spec: string,
): Promise<{ title: string; emoji?: string }> {
  if (!spec || spec.startsWith('notes')) {
    return { title: 'Documents & Folders' };
  }
  if (spec.startsWith('graph')) {
    return { title: 'Graph' };
  }
  if (spec.startsWith('empty')) {
    return { title: 'New Tab' };
  }
  try {
    const rem = await plugin.rem.findOne(spec);
    if (!rem) {
      return { title: 'Document' };
    }
    const front = rem.text ? await plugin.richText.toString(rem.text) : '';
    if (front && front.trim()) {
      return splitLeadingEmoji(front);
    }
    const back = rem.backText ? await plugin.richText.toString(rem.backText) : '';
    if (back && back.trim()) {
      return splitLeadingEmoji(back);
    }
    return { title: 'Untitled' };
  } catch {
    return { title: 'Document' };
  }
}

/**
 * Resolves titles for ALL open spines (including re-checking `'Untitled'` or renamed
 * notes so typing `"Sample"` updates the spine title live!). Returns `true` if any changed.
 */
async function refreshSpineTitles(plugin: ReactRNPlugin): Promise<boolean> {
  if (spines.length === 0) return false;
  for (const s of spines) {
    warmSpineCache(plugin, s.spec);
  }
  const resolved = await Promise.all(spines.map((s) => resolveSpecDisplay(plugin, s.spec)));
  let changed = false;
  const next = spines.map((s, idx) => {
    const r = resolved[idx];
    if (s.title !== r.title || s.emoji !== r.emoji) {
      changed = true;
      return { ...s, title: r.title, emoji: r.emoji };
    }
    return s;
  });
  if (changed) {
    spines = next;
  }
  return changed;
}

async function publishAndApplyLayout(
  plugin: ReactRNPlugin,
  hasOpenDocumentPane: boolean,
  forceNoSlide = false,
): Promise<void> {
  const { enabled, spineWidth, showActiveSpine, hideNativeTabBar } = cachedSettings;
  const N = spines.length;
  focusedIndex = N > 0 ? Math.max(0, Math.min(focusedIndex, N - 1)) : 0;

  const scrollMoved = updateDeckScrollForFocus(N, focusedIndex, spineWidth);
  const didSlide = scrollMoved && !forceNoSlide;
  if (didSlide) {
    slideSeq += 1;
  }

  const isEnabled = enabled && !commandPaused;
  const activeLayout = isEnabled && hasOpenDocumentPane && N >= 1;

  // Partition spines into Left Dock, Peek Slot, Middle Slot, and Right Dock
  const leftEntries: DockSpineEntry[] = [];
  let peekEntry: DockSpineEntry | null = null;
  let peekLeftCss: string | null = null;
  let middleEntry: DockSpineEntry | null = null;
  let middleLeftCss: string | null = null;
  const rightEntries: DockSpineEntry[] = [];
  const cards: DeckCardLayoutCss[] = [];

  if (activeLayout) {
    const K = cardShrinkPx(spineWidth);
    // First compute numeric resting X at W_REF to classify open vs collapsed
    const restingXs: number[] = spines.map((_, i) => {
      if (N === 1) return 0;
      if (N === 2) return i === 0 ? 0 : W_REF * 0.5;
      const raw = ((i * CARD_PCT - currentScroll.pct) / 100) * W_REF - (i * K + currentScroll.px);
      return Math.max(i * spineWidth, Math.min(raw, W_REF - (N - i) * spineWidth));
    });

    for (let i = 0; i < N; i++) {
      const nextX = i < N - 1 ? restingXs[i + 1] : W_REF;
      const visibleWidth = nextX - restingXs[i];
      // A card is visibly "open" (white header) if > 65px of it is uncovered
      const isOpen = visibleWidth > spineWidth + 28;
      const isFocused = i === focusedIndex;
      const leftCss = formatCardLeftCss(i, N, spineWidth, currentScroll);
      const widthCss = N === 1 ? '100%' : N === 2 ? '50%' : `calc(50% - ${K}px)`;

      cards.push({
        paneId: spines[i].paneId,
        leftCss,
        widthCss,
        zIndex: 10 + i,
        title: spines[i].title,
        isFocused,
        isOpen,
      });

      if (showActiveSpine) {
        const entry: DockSpineEntry = { item: spines[i], isFocused, isOpen };
        if (N === 1) {
          leftEntries.push(entry);
        } else if (N === 2) {
          if (i === 0) {
            leftEntries.push(entry);
          } else {
            middleEntry = entry;
            middleLeftCss = '50%';
          }
        } else {
          const minX = i * spineWidth;
          const maxX = W_REF - (N - i) * spineWidth;
          if (restingXs[i] <= minX + 1.5) {
            leftEntries.push(entry);
          } else if (restingXs[i] >= maxX - 1.5) {
            rightEntries.push(entry);
          } else if (!peekEntry) {
            peekEntry = entry;
            peekLeftCss = leftCss;
          } else {
            middleEntry = entry;
            middleLeftCss = leftCss;
          }
        }
      }
    }
  }

  const sharedState: SpinesSharedState = {
    enabled: activeLayout,
    spineWidth,
    showActiveSpine,
    totalSpines: N,
    leftEntries,
    peekEntry,
    middleEntry,
    rightEntries,
    slideSeq,
    didSlide,
  };

  const leftDockWidth = leftEntries.length * spineWidth;
  const rightDockWidth = rightEntries.length * spineWidth;
  const leftGrowPx = didSlide ? Math.max(0, leftDockWidth - lastLeftDockWidth) : 0;
  const rightGrowPx = didSlide ? Math.max(0, rightDockWidth - lastRightDockWidth) : 0;
  lastLeftDockWidth = leftDockWidth;
  lastRightDockWidth = rightDockWidth;

  const css = buildSlidingPanesCss({
    active: activeLayout,
    spineWidth,
    cardShrinkPx: cardShrinkPx(spineWidth),
    showActiveSpine,
    hideNativeTabBar,
    cards,
    leftDockWidth,
    leftGrowPx,
    peekLeftCss,
    middleLeftCss,
    rightDockWidth,
    rightGrowPx,
    didSlide,
    slideSeq,
    enteringPaneId,
    closingPaneId,
  });
  // Clear one-shot entering animation after emitting CSS
  enteringPaneId = null;

  const criticalOps: Promise<unknown>[] = [];
  if (css !== lastCss) {
    lastCss = css;
    criticalOps.push(plugin.app.registerCSS(CSS_ID, css));
  }

  const stateJson = JSON.stringify(sharedState);
  if (stateJson !== lastPublishedJson) {
    lastPublishedJson = stateJson;
    criticalOps.push(
      plugin.messaging
        .broadcast({ type: 'SPINES_STATE_UPDATE', state: sharedState })
        .catch(() => {}),
    );
    void plugin.storage.setSession(SESSION_STATE_KEY, sharedState).catch(() => {});
    const toSave: SavedStack = {
      specs: spines.map((s) => ({ spec: s.spec, title: s.title, emoji: s.emoji })),
      focusedIndex,
    };
    void plugin.storage.setLocal(LOCAL_STACK_KEY, toSave).catch(() => {});
  }

  if (criticalOps.length > 0) {
    await Promise.all(criticalOps);
  }
}

/**
 * Reconciles RemNote's live open panes WITHOUT calling `setRemWindowTree` on
 * `Shift + Click` or focus changes — so opening a new tab or switching tabs
 * is 0ms, zero-remount, and never flashes RemNote's vertical tile grid!
 */
async function syncFromWindowTree(plugin: ReactRNPlugin): Promise<void> {
  if (syncInFlight) {
    syncPending = true;
    return;
  }
  syncInFlight = true;

  try {
    const { enabled, sidebarNewSpine } = cachedSettings;
    // Fetch window tree + focused pane ID in parallel to halve IPC latency on open/close!
    const [leaves, focusedPaneId] = await Promise.all([
      getOrderedLeafPanes(plugin),
      plugin.window
        .getFocusedPaneId()
        .catch(() => plugin.window.getLastFocusedPane().catch(() => undefined)),
    ]);
    const hasOpenDocumentPane = leaves.length > 0;
    const isEnabled = enabled && !commandPaused;

    if (!isEnabled) {
      await publishAndApplyLayout(plugin, false, true);
      return;
    }

    if (Date.now() < suppressTreeEventsUntil) {
      await publishAndApplyLayout(plugin, hasOpenDocumentPane);
      void refreshSpineTitles(plugin).then((changed) => {
        if (changed && activePlugin) void publishAndApplyLayout(activePlugin, true, true);
      });
      return;
    }

    // One-time startup restore if user had multiple tabs saved from last session
    if (!hasRestoredStartup) {
      hasRestoredStartup = true;
      if (
        savedStartupStack &&
        savedStartupStack.specs.length >= 2 &&
        leaves.length === 1
      ) {
        spines = savedStartupStack.specs.map((item) => ({
          id: nextSpineId(),
          paneId: '',
          spec: item.spec,
          title: item.title || 'Loading…',
          emoji: item.emoji,
        }));
        await applySpecsToWindowTree(
          plugin,
          savedStartupStack.specs.map((x) => x.spec),
          savedStartupStack.focusedIndex ?? 0,
        );
        await publishAndApplyLayout(plugin, true, true);
        void refreshSpineTitles(plugin).then((changed) => {
          if (changed && activePlugin) void publishAndApplyLayout(activePlugin, true, true);
        });
        return;
      }
    }

    if (leaves.length === 0) {
      spines = [];
      focusedIndex = 0;
      await publishAndApplyLayout(plugin, false, true);
      return;
    }

    const liveByPaneId = new Map<string, LeafPane>();
    for (const l of leaves) {
      liveByPaneId.set(l.paneId, l);
    }

    // 1. Keep existing panes in their exact stacked order (updating spec if navigated in-place)
    const surviving: SpineItem[] = [];
    let navigatedInPlaceIdx = -1;
    let prevSpecBeforeInPlaceNav: string | null = null;

    for (const existing of spines) {
      const live = liveByPaneId.get(existing.paneId);
      if (live) {
        const nextSpec = leafToSpec(live);
        if (nextSpec !== existing.spec) {
          navigatedInPlaceIdx = surviving.length;
          prevSpecBeforeInPlaceNav = existing.spec;
          surviving.push({
            ...existing,
            spec: nextSpec,
            title: 'Loading…',
            emoji: undefined,
          });
        } else {
          surviving.push(existing);
        }
        liveByPaneId.delete(existing.paneId);
      }
    }

    // Optional setting: if user clicked a note in the sidebar without holding Shift,
    // keep the old note AND push the newly clicked note as a new spine right beside it!
    if (
      sidebarNewSpine &&
      navigatedInPlaceIdx >= 0 &&
      prevSpecBeforeInPlaceNav &&
      liveByPaneId.size === 0
    ) {
      const newSpec = surviving[navigatedInPlaceIdx].spec;
      if (!surviving.some((s, idx) => idx !== navigatedInPlaceIdx && s.spec === newSpec)) {
        const restoredSpecs = surviving.map((s, idx) =>
          idx === navigatedInPlaceIdx ? prevSpecBeforeInPlaceNav! : s.spec,
        );
        restoredSpecs.splice(navigatedInPlaceIdx + 1, 0, newSpec);
        spines = restoredSpecs.map((spec, idx) => ({
          id: surviving[idx]?.id || nextSpineId(),
          paneId: '',
          spec,
          title: idx === navigatedInPlaceIdx + 1 ? 'Loading…' : surviving[idx]?.title || 'Loading…',
        }));
        await applySpecsToWindowTree(plugin, restoredSpecs, navigatedInPlaceIdx + 1);
        await publishAndApplyLayout(plugin, true);
        void refreshSpineTitles(plugin).then((changed) => {
          if (changed && activePlugin) void publishAndApplyLayout(activePlugin, true, true);
        });
        return;
      }
    }

    // 2. Insert any newly spawned panes (from Shift+Click!) immediately to the right of focusedIndex!
    const newlyOpened = Array.from(liveByPaneId.values());
    let nextSpines = surviving;
    let nextFocus = Math.max(0, Math.min(focusedIndex, Math.max(0, nextSpines.length - 1)));

    if (newlyOpened.length > 0) {
      const insertAt = nextSpines.length === 0 ? 0 : Math.min(nextSpines.length, nextFocus + 1);
      const newItems: SpineItem[] = newlyOpened.map((leaf) => ({
        id: nextSpineId(),
        paneId: leaf.paneId,
        spec: leafToSpec(leaf),
        title: 'Loading…',
      }));
      nextSpines = [
        ...nextSpines.slice(0, insertAt),
        ...newItems,
        ...nextSpines.slice(insertAt),
      ];
      nextFocus = insertAt + newItems.length - 1;
      enteringPaneId = newItems[newItems.length - 1].paneId;
      slideSeq += 1;
    } else if (focusedPaneId) {
      const foundIdx = nextSpines.findIndex((s) => s.paneId === focusedPaneId);
      if (foundIdx >= 0) {
        nextFocus = foundIdx;
      }
    }

    spines = nextSpines;
    focusedIndex = nextFocus;

    // Publish CSS immediately (0ms wait — smooth entrance & smooth closing settle!),
    // then resolve any new titles in the background.
    await publishAndApplyLayout(plugin, true, false);
    void refreshSpineTitles(plugin).then((changed) => {
      if (changed && activePlugin) {
        void publishAndApplyLayout(activePlugin, true, true);
      }
    });
  } catch (err) {
    console.warn('[Sliding Book-Spine Panes] Sync error', err);
  } finally {
    syncInFlight = false;
    if (syncPending && activePlugin) {
      syncPending = false;
      void syncFromWindowTree(activePlugin);
    }
  }
}

/**
 * Zero-remount, 0ms latency tab switch! Every pane is already mounted in the DOM;
 * activating a spine simply focuses its `paneId` and updates `currentScroll` so all
 * cards glide smoothly across the screen via pure CSS transitions.
 */
async function activateSpineByIndex(plugin: ReactRNPlugin, idx: number): Promise<void> {
  if (spines.length === 0) return;
  const clamped = Math.max(0, Math.min(idx, spines.length - 1));
  focusedIndex = clamped;
  const targetPaneId = spines[clamped]?.paneId;

  await Promise.all([
    publishAndApplyLayout(plugin, true),
    targetPaneId ? plugin.window.setFocusedPaneId(targetPaneId).catch(() => {}) : Promise.resolve(),
  ]);
}

async function closeSpineById(plugin: ReactRNPlugin, id: string): Promise<void> {
  const removeIdx = spines.findIndex((s) => s.id === id);
  if (removeIdx < 0 || spines.length <= 1) return;

  const closingItem = spines[removeIdx];
  const remaining = spines.filter((s) => s.id !== id);
  let nextFocus = focusedIndex;
  if (removeIdx < focusedIndex) {
    nextFocus = Math.max(0, focusedIndex - 1);
  } else if (removeIdx === focusedIndex) {
    nextFocus = Math.min(removeIdx, remaining.length - 1);
  }

  // Step 1 (0ms): Immediately fade & glide out the closing card while remaining
  // cards start gliding smoothly into their new slots!
  closingPaneId = closingItem.paneId;
  spines = remaining;
  focusedIndex = nextFocus;
  await publishAndApplyLayout(plugin, true, false);

  // Step 2 (after 160ms exit fade): Silently commit RemNote's window tree with
  // all existing titles preserved (zero "Loading..." flicker).
  await new Promise((resolve) => window.setTimeout(resolve, 160));
  closingPaneId = null;
  await applySpecsToWindowTree(
    plugin,
    remaining.map((s) => s.spec),
    nextFocus,
  );
  await publishAndApplyLayout(plugin, true, true);
}

async function addNewSpineTab(plugin: ReactRNPlugin): Promise<void> {
  const insertAt = spines.length > 0 ? Math.min(spines.length, focusedIndex + 1) : 0;
  const newItem: SpineItem = {
    id: nextSpineId(),
    paneId: '',
    spec: 'notes~',
    title: 'Documents & Folders',
  };
  const next = [...spines.slice(0, insertAt), newItem, ...spines.slice(insertAt)];
  spines = next;
  await applySpecsToWindowTree(
    plugin,
    next.map((s) => s.spec),
    insertAt,
  );
  enteringPaneId = spines[insertAt]?.paneId ?? null;
  slideSeq += 1;
  await publishAndApplyLayout(plugin, true, false);
}

const handleTreeOrNavEvent = () => {
  if (activePlugin) {
    void syncFromWindowTree(activePlugin);
  }
};

const handleFocusedPaneChange = () => {
  if (!activePlugin || spines.length < 2) return;
  const plugin = activePlugin;
  void (async () => {
    try {
      const focusedId = await plugin.window.getFocusedPaneId();
      if (!focusedId) return;
      const idx = spines.findIndex((s) => s.paneId === focusedId);
      if (idx >= 0 && idx !== focusedIndex) {
        focusedIndex = idx;
        await publishAndApplyLayout(plugin, true);
      }
    } catch {
      // Ignore transient focus errors
    }
  })();
};

const handleSettingChangedEvent = () => {
  if (activePlugin) {
    const plugin = activePlugin;
    void refreshCachedSettings(plugin).then(() => syncFromWindowTree(plugin));
  }
};

const handleMessageBroadcast = (event: unknown) => {
  if (!activePlugin) return;
  const plugin = activePlugin;
  const msg = ((event as { message?: unknown })?.message ?? event) as
    | { type?: string; id?: string }
    | undefined;

  if (!msg?.type) return;

  if (msg.type === 'SPINES_REQUEST_STATE') {
    if (lastPublishedJson) {
      try {
        const parsed = JSON.parse(lastPublishedJson) as SpinesSharedState;
        void plugin.messaging
          .broadcast({ type: 'SPINES_STATE_UPDATE', state: parsed })
          .catch(() => {});
      } catch {
        // Ignore parse error
      }
    }
    return;
  }

  if (msg.type === 'SPINES_ACTIVATE' && msg.id) {
    const idx = spines.findIndex((s) => s.id === msg.id);
    if (idx >= 0) {
      void activateSpineByIndex(plugin, idx);
    }
    return;
  }

  if (msg.type === 'SPINES_CLOSE' && msg.id) {
    void closeSpineById(plugin, msg.id);
    return;
  }

  if (msg.type === 'SPINES_ADD_NEW') {
    void addNewSpineTab(plugin);
  }
};

async function onActivate(plugin: ReactRNPlugin) {
  activePlugin = plugin;

  try {
    const saved = await plugin.storage.getLocal<SavedStack>(LOCAL_STACK_KEY);
    if (saved && Array.isArray(saved.specs) && saved.specs.length > 0) {
      savedStartupStack = saved;
      for (const item of saved.specs) {
        warmSpineCache(plugin, item.spec);
      }
    }
  } catch {
    // Ignore storage read failure
  }

  await plugin.app.registerWidget('left_spines', WidgetLocation.TopBar, {
    dimensions: { height: 30, width: 30 },
  });
  await plugin.app.registerWidget('peek_spine', WidgetLocation.TopBar, {
    dimensions: { height: 30, width: 30 },
  });
  await plugin.app.registerWidget('middle_spine', WidgetLocation.TopBar, {
    dimensions: { height: 30, width: 30 },
  });
  await plugin.app.registerWidget('right_spines', WidgetLocation.TopBar, {
    dimensions: { height: 30, width: 30 },
  });

  await plugin.settings.registerBooleanSetting({
    id: SETTING_ENABLED,
    title: 'Enable Sliding Book-Spine Panes',
    description:
      'Render open panes as an Obsidian-style horizontal stacked paper deck with vertical book spines.',
    defaultValue: true,
  });

  await plugin.settings.registerNumberSetting({
    id: SETTING_SPINE_WIDTH,
    title: 'Book Spine Width (px)',
    description: 'Width of each vertical book spine strip (28 to 60 px).',
    defaultValue: 38,
  });

  await plugin.settings.registerBooleanSetting({
    id: SETTING_SHOW_ACTIVE_SPINE,
    title: 'Show Active Spine Headers',
    description:
      'Keep vertical book spines attached to all open documents (Obsidian Stacked Tabs style).',
    defaultValue: true,
  });

  await plugin.settings.registerBooleanSetting({
    id: SETTING_HIDE_TOP_TABS,
    title: 'Hide Horizontal Top Tab Bar When Spines Active',
    description:
      'Hide RemNote horizontal top tabs while vertical book spines are active for a clean Obsidian look.',
    defaultValue: true,
  });

  await plugin.settings.registerBooleanSetting({
    id: SETTING_SIDEBAR_NEW_SPINE,
    title: 'Open Sidebar Clicks as New Spine',
    description:
      'When enabled, clicking any note in the left sidebar pushes a new book spine automatically (even without holding Shift).',
    defaultValue: false,
  });

  await refreshCachedSettings(plugin);

  await plugin.app.registerCommand({
    id: 'sliding-panes-next',
    name: 'Sliding Panes: Focus Next / Pull Right Spine Left',
    description: 'Step focus to the next right-hand tab and smoothly glide it into view.',
    keyboardShortcut: 'alt+[',
    action: async () => {
      if (!activePlugin || spines.length < 2 || focusedIndex >= spines.length - 1) return;
      await activateSpineByIndex(activePlugin, focusedIndex + 1);
    },
  });

  await plugin.app.registerCommand({
    id: 'sliding-panes-prev',
    name: 'Sliding Panes: Focus Previous / Push Spine Right',
    description: 'Step focus to the previous left-hand tab and smoothly glide it into view.',
    keyboardShortcut: 'alt+]',
    action: async () => {
      if (!activePlugin || spines.length < 2 || focusedIndex <= 0) return;
      await activateSpineByIndex(activePlugin, focusedIndex - 1);
    },
  });

  await plugin.app.registerCommand({
    id: 'sliding-panes-new',
    name: 'Sliding Panes: Open New Spine Tab',
    description: 'Add a new book spine tab immediately to the right of the focused pane.',
    keyboardShortcut: 'alt+shift+t',
    action: async () => {
      if (activePlugin) {
        await addNewSpineTab(activePlugin);
      }
    },
  });

  await plugin.app.registerCommand({
    id: 'sliding-panes-close',
    name: 'Sliding Panes: Close Focused Spine',
    description: 'Close the currently focused book spine tab.',
    keyboardShortcut: 'alt+shift+w',
    action: async () => {
      if (!activePlugin || spines.length <= 1) return;
      const current = spines[focusedIndex];
      if (current) {
        await closeSpineById(activePlugin, current.id);
      }
    },
  });

  await plugin.app.registerCommand({
    id: 'sliding-panes-toggle',
    name: 'Sliding Panes: Toggle On / Off',
    description: 'Pause or resume Sliding Book-Spine Panes.',
    keyboardShortcut: 'alt+shift+s',
    action: async () => {
      if (!activePlugin) return;
      commandPaused = !commandPaused;
      await syncFromWindowTree(activePlugin);
      await activePlugin.app.toast(
        commandPaused ? 'Sliding Book-Spine Panes paused' : 'Sliding Book-Spine Panes active',
      );
    },
  });

  // Listen only to CurrentWindowTreeChange + URLChange (NOT GlobalOpenRem, which
  // fires *before* Shift+Click adds the pane to the tree and used to block syncInFlight!)
  const navEvents = [AppEvents.CurrentWindowTreeChange, AppEvents.URLChange];
  for (const ev of navEvents) {
    plugin.event.addListener(ev, undefined, handleTreeOrNavEvent);
  }
  plugin.event.addListener(AppEvents.FocusedPaneChange, undefined, handleFocusedPaneChange);
  plugin.event.addListener(AppEvents.SettingChanged, undefined, handleSettingChangedEvent);
  plugin.event.addListener(AppEvents.MessageBroadcast, undefined, handleMessageBroadcast);

  await syncFromWindowTree(plugin);

  // Lightweight 1.2s title & tree poller so renaming "Untitled" -> "Sample" updates spines live!
  pollTimer = window.setInterval(() => {
    if (!activePlugin) return;
    const p = activePlugin;
    void refreshSpineTitles(p).then((changed) => {
      if (changed && activePlugin) {
        void publishAndApplyLayout(activePlugin, spines.length > 0, true);
      }
    });
  }, TITLE_POLL_MS);
}

async function onDeactivate(plugin: ReactRNPlugin) {
  // Listen only to CurrentWindowTreeChange + URLChange (NOT GlobalOpenRem, which
  // fires *before* Shift+Click adds the pane to the tree and used to block syncInFlight!)
  const navEvents = [AppEvents.CurrentWindowTreeChange, AppEvents.URLChange];
  for (const ev of navEvents) {
    plugin.event.removeListener(ev, undefined, handleTreeOrNavEvent);
  }
  plugin.event.removeListener(AppEvents.FocusedPaneChange, undefined, handleFocusedPaneChange);
  plugin.event.removeListener(AppEvents.SettingChanged, undefined, handleSettingChangedEvent);
  plugin.event.removeListener(AppEvents.MessageBroadcast, undefined, handleMessageBroadcast);
  if (pollTimer !== undefined) {
    window.clearInterval(pollTimer);
    pollTimer = undefined;
  }
  activePlugin = null;
  hasRestoredStartup = false;
  lastCss = null;
  lastPublishedJson = null;

  try {
    await plugin.app.unregisterWidget('left_spines', WidgetLocation.TopBar);
    await plugin.app.unregisterWidget('peek_spine', WidgetLocation.TopBar);
    await plugin.app.unregisterWidget('middle_spine', WidgetLocation.TopBar);
    await plugin.app.unregisterWidget('right_spines', WidgetLocation.TopBar);
  } catch {
    // Ignore cleanup errors on deactivate
  }
  try {
    await plugin.app.registerCSS(CSS_ID, '');
  } catch {
    // Ignore cleanup errors on deactivate
  }
}

declareIndexPlugin(onActivate, onDeactivate);
