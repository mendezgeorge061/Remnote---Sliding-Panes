import { usePlugin, useOnMessageBroadcast } from '@remnote/plugin-sdk';
import type React from 'react';
import { useEffect, useState } from 'react';
import {
  SESSION_STATE_KEY,
  type DockSpineEntry,
  type SpineDockSide,
  type SpinesSharedState,
} from './spineTypes';

interface SpineShelfViewProps {
  side: SpineDockSide;
}

const DEFAULT_ICON_SVG = (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="8" y1="13" x2="16" y2="13" />
    <line x1="8" y1="17" x2="13" y2="17" />
  </svg>
);

const DOCS_FOLDER_SVG = (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </svg>
);

export function SpineShelfView({ side }: SpineShelfViewProps) {
  const plugin = usePlugin();
  const [state, setState] = useState<SpinesSharedState | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const saved = await plugin.storage.getSession<SpinesSharedState>(SESSION_STATE_KEY);
        if (mounted && saved) {
          setState(saved);
        }
      } catch {
        // Ignore initial session read errors
      }
      try {
        await plugin.messaging.broadcast({ type: 'SPINES_REQUEST_STATE' });
      } catch {
        // Ignore broadcast errors on startup
      }
    })();
    return () => {
      mounted = false;
    };
  }, [plugin]);

  useOnMessageBroadcast((event) => {
    const msg = (event as { message?: unknown })?.message ?? event;
    const payload = msg as { type?: string; state?: SpinesSharedState } | undefined;
    if (payload?.type === 'SPINES_STATE_UPDATE' && payload.state) {
      setState(payload.state);
    }
  });

  if (!state || !state.enabled || state.totalSpines === 0) {
    return null;
  }

  let entries: DockSpineEntry[] = [];
  if (side === 'left') {
    entries = state.leftEntries;
  } else if (side === 'peek') {
    entries = state.peekEntry ? [state.peekEntry] : [];
  } else if (side === 'middle') {
    entries = state.middleEntry ? [state.middleEntry] : [];
  } else {
    entries = state.rightEntries;
  }

  if (entries.length === 0) {
    return null;
  }

  const { spineWidth, totalSpines } = state;
  const hasInterior = Boolean(state.middleEntry || state.peekEntry);

  const activateSpine = (id: string) => {
    void plugin.messaging.broadcast({ type: 'SPINES_ACTIVATE', id });
  };

  const closeSpine = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    e.preventDefault();
    void plugin.messaging.broadcast({ type: 'SPINES_CLOSE', id });
  };

  const addNewSpine = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    void plugin.messaging.broadcast({ type: 'SPINES_ADD_NEW' });
  };

  return (
    <>
      <style>{`
        html, body, #root {
          margin: 0 !important;
          padding: 0 !important;
          width: 100% !important;
          height: 100% !important;
          overflow: hidden !important;
          background: transparent !important;
        }
        body {
          --sp-bg-inactive: var(--kf-bg-sidebar, var(--ng-bg-paper, var(--rn-clr-background-secondary, #f1ede6)));
          --sp-bg-hover: var(--kf-bg-hover, var(--ng-bg-sand-hover, var(--rn-clr-background--hovered, #e6e0d6)));
          --sp-bg-active: var(--kf-bg-main, var(--ng-bg-main, var(--rn-clr-background-primary, #f8f6f1)));
          --sp-border: var(--kf-border, var(--ng-border, var(--rn-clr-border-opaque, rgba(128, 128, 128, 0.22))));
          --sp-text-muted: var(--kf-text-muted, var(--ng-text-muted, var(--rn-clr-content-secondary, #7a7267)));
          --sp-text-active: var(--kf-text-ink, var(--ng-text-ink, var(--rn-clr-content-primary, #2c2825)));
          --sp-accent: var(--kf-accent, var(--ng-accent-yellow, var(--rn-clr-background-accent, #6b7f62)));
        }
        body.dark {
          --sp-bg-inactive: var(--kf-bg-sidebar, var(--ng-bg-paper, var(--rn-clr-background-secondary, #1c1b19)));
          --sp-bg-hover: var(--kf-bg-hover, var(--ng-bg-sand-hover, var(--rn-clr-background--hovered, #2a2723)));
          --sp-bg-active: var(--kf-bg-main, var(--ng-bg-main, var(--rn-clr-background-primary, #141311)));
          --sp-border: var(--kf-border, var(--ng-border, var(--rn-clr-border-opaque, rgba(255, 255, 255, 0.14))));
          --sp-text-muted: var(--kf-text-muted, var(--ng-text-muted, var(--rn-clr-content-secondary, #9c958b)));
          --sp-text-active: var(--kf-text-ink, var(--ng-text-ink, var(--rn-clr-content-primary, #ece7df)));
          --sp-accent: var(--kf-accent, var(--ng-accent-yellow, var(--rn-clr-background-accent, #93aa87)));
        }
        .sp-dock {
          display: flex;
          flex-direction: row;
          width: 100%;
          height: 100%;
          overflow: hidden;
          box-sizing: border-box;
        }
        .sp-dock--right {
          justify-content: flex-end;
        }
        .sp-spine {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          height: 100%;
          padding: ${totalSpines >= 2 ? '4px 0 14px' : '10px 0 14px'};
          box-sizing: border-box;
          cursor: pointer;
          user-select: none;
          background-color: var(--sp-bg-inactive);
          color: var(--sp-text-muted);
          border-top: ${totalSpines >= 2 ? '0' : '2px solid transparent'};
          transition:
            background-color 0.14s ease,
            color 0.14s ease;
        }
        .sp-dock--left .sp-spine {
          border-right: 1px solid var(--sp-border);
          box-shadow: none;
        }
        .sp-dock--peek .sp-spine,
        .sp-dock--middle .sp-spine {
          border-left: 1px solid var(--sp-border);
          border-right: 1px solid var(--sp-border);
        }
        .sp-dock--right .sp-spine {
          border-left: 1px solid var(--sp-border);
          box-shadow: none;
        }
        .sp-spine:hover {
          background-color: var(--sp-bg-hover);
          color: var(--sp-text-active);
          border-top-color: var(--sp-accent);
        }
        .sp-spine:active {
          transform: scale(0.992);
        }
        .sp-spine--open {
          background-color: var(--sp-bg-active);
          color: var(--sp-text-muted);
          border-top: ${totalSpines >= 2 ? '0' : '3px solid transparent'};
          box-shadow: none !important;
          z-index: 2;
        }
        .sp-spine--focused {
          background-color: var(--sp-bg-active);
          color: var(--sp-text-active);
          border-top: ${totalSpines >= 2 ? '0' : '3px solid var(--sp-accent)'};
          box-shadow: ${totalSpines >= 2 ? 'none' : '-8px 0 22px -6px rgba(0, 0, 0, 0.14)'} !important;
          transition: none !important;
          z-index: 3;
        }
        body.dark .sp-spine--focused {
          box-shadow: ${totalSpines >= 2 ? 'none' : '-10px 0 26px -6px rgba(0, 0, 0, 0.48)'} !important;
        }
        .sp-close {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 22px;
          height: 22px;
          border: 0;
          padding: 0;
          border-radius: 4px;
          background: transparent;
          color: inherit;
          opacity: 0.55;
          cursor: pointer;
          font-size: 14px;
          line-height: 1;
          flex-shrink: 0;
          transition: opacity 0.15s ease, background-color 0.15s ease;
        }
        .sp-spine:hover .sp-close,
        .sp-spine--focused .sp-close,
        .sp-spine--open .sp-close {
          opacity: 0.82;
        }
        .sp-close:hover {
          opacity: 1 !important;
          background-color: rgba(128, 128, 128, 0.18);
        }
        .sp-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 20px;
          height: 20px;
          margin: 8px 0 10px;
          font-size: 13px;
          line-height: 1;
          opacity: 0.82;
          flex-shrink: 0;
        }
        .sp-title {
          writing-mode: vertical-rl;
          text-orientation: mixed;
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
          font-size: 12px;
          font-weight: 500;
          letter-spacing: 0.03em;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          flex: 1;
          min-height: 0;
          line-height: 1;
        }
        .sp-spine--focused .sp-title {
          font-weight: 600;
        }
        .sp-add {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 24px;
          height: 24px;
          margin-top: 8px;
          border: 0;
          padding: 0;
          border-radius: 4px;
          background: transparent;
          color: inherit;
          opacity: 0.55;
          cursor: pointer;
          font-size: 16px;
          line-height: 1;
          flex-shrink: 0;
          transition: opacity 0.15s ease, background-color 0.15s ease;
        }
        .sp-add:hover {
          opacity: 1;
          background-color: rgba(128, 128, 128, 0.18);
        }
      `}</style>
      <div className={`sp-dock sp-dock--${side}`}>
        {entries.map(({ item, isOpen, isFocused }, index) => {
          const showAddBtn =
            (side === 'middle' && Boolean(state.middleEntry)) ||
            (side === 'peek' && !state.middleEntry && Boolean(state.peekEntry)) ||
            (!hasInterior && side === 'left' && index === entries.length - 1 && totalSpines >= 1);
          const isSpecialGrid = item.spec.startsWith('notes');
          const cls = [
            'sp-spine',
            isOpen ? 'sp-spine--open' : '',
            isFocused ? 'sp-spine--focused' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <div
              key={item.id}
              className={cls}
              style={{
                width: `${spineWidth}px`,
                minWidth: `${spineWidth}px`,
              }}
              onClick={() => activateSpine(item.id)}
              title={`${item.emoji ? `${item.emoji} ` : ''}${item.title}  (Alt+[ / Alt+] to switch)`}
            >
              {totalSpines < 2 && (
                <button
                  type="button"
                  className="sp-close"
                  aria-label={`Close ${item.title}`}
                  title="Close spine (Alt+Shift+W)"
                  onClick={(e) => closeSpine(e, item.id)}
                >
                  ×
                </button>
              )}
              <div className="sp-icon">
                {item.emoji ? item.emoji : isSpecialGrid ? DOCS_FOLDER_SVG : DEFAULT_ICON_SVG}
              </div>
              <div className="sp-title">{item.title}</div>
              {showAddBtn && (
                <button
                  type="button"
                  className="sp-add"
                  aria-label="Open new spine tab"
                  title="New spine tab (Alt+Shift+T or Shift+Click any note)"
                  onClick={addNewSpine}
                >
                  +
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
