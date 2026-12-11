import React, { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../store.js';
import { FACTION_ES, groupLogEntries } from '../ui/i18n.js';
import { BookIconSvg, ChatIconSvg } from '../ui/icons.js';
import { audioManager } from '../ui/audio.js';

export const RightLogChatPanel: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const view = useGameStore((s) => s.view);
  const events = useGameStore((s) => s.events);
  const chatMessages = useGameStore((s) => s.chatMessages);
  const layoutMode = useGameStore((s) => s.layoutMode);
  const rightCollapsed = useGameStore((s) => s.rightCollapsed);
  const toggleRightPanel = useGameStore((s) => s.toggleRightPanel);
  const flashClearingHighlight = useGameStore((s) => s.flashClearingHighlight);
  const sendChat = useGameStore((s) => s.sendChat);

  const [chatText, setChatText] = useState('');
  const logScrollRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const showChat = mode === 'ONLINE';
  const grouped = view ? groupLogEntries(events, view) : [];

  useEffect(() => {
    const el = logScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [grouped.length, rightCollapsed]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [chatMessages.length, rightCollapsed]);

  if (!view || layoutMode === 'FOCUS') return null;

  if (rightCollapsed) {
    return (
      <aside
        className="floating-rail is-right"
        aria-label={showChat ? 'Registro y chat colapsados' : 'Registro de partida colapsado'}
      >
        <button
          type="button"
          className="rail-expand-btn"
          onClick={() => {
            audioManager.playSfx('uiClickSecondary');
            toggleRightPanel();
          }}
          title={showChat ? 'Expandir registro y chat (])' : 'Expandir registro de partida (])'}
        >
          ‹
        </button>
        <button
          type="button"
          className="rail-icon-btn"
          onClick={() => {
            audioManager.playSfx('uiClickSecondary');
            toggleRightPanel();
          }}
          title={`Registro de partida (${grouped.length} entradas)`}
        >
          <BookIconSvg size={16} />
        </button>
        {showChat && (
          <button
            type="button"
            className="rail-icon-btn"
            onClick={() => {
              audioManager.playSfx('uiClickSecondary');
              toggleRightPanel();
            }}
            title={`Chat de sala (${chatMessages.length} mensajes)`}
          >
            <ChatIconSvg size={16} />
          </button>
        )}
      </aside>
    );
  }

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    sendChat(chatText);
    setChatText('');
  };

  return (
    <aside
      className="floating-drawer is-right"
      aria-label={showChat ? 'Registro y chat' : 'Registro de partida'}
    >
      <div className="drawer-header">
        <div className="drawer-title-wrap">
          <strong className="drawer-title">Registro</strong>
          <span className="muted-badge">#{view.meta.seq}</span>
        </div>
        <button
          type="button"
          className="icon-tool-btn"
          onClick={() => {
            audioManager.playSfx('uiClickSecondary');
            toggleRightPanel();
          }}
          title="Plegar panel derecho (])"
          aria-label="Plegar panel"
        >
          ›
        </button>
      </div>

      <div className="log-scroll" ref={logScrollRef}>
        {grouped.map((entry) => {
          if (entry.kind === 'DIVIDER') {
            return (
              <div
                key={entry.id}
                className="log-divider"
                style={{ color: entry.color }}
              >
                <span>{entry.text}</span>
              </div>
            );
          }
          return (
            <button
              key={entry.id}
              type="button"
              className={`log-entry ${entry.clearingId ? 'is-clickable' : ''}`}
              style={{ borderLeftColor: entry.color }}
              onClick={() => {
                if (entry.clearingId) {
                  audioManager.playSfx('uiClickSecondary');
                  flashClearingHighlight(entry.clearingId);
                }
              }}
              title={entry.clearingId ? 'Hacé clic para resaltar el claro en el mapa' : undefined}
            >
              {entry.text}
            </button>
          );
        })}
      </div>

      {showChat && (
        <div className="drawer-chat-section">
          <div className="box-head" style={{ marginBottom: 4 }}>
            <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.82rem' }}>
              <ChatIconSvg size={14} />
              <span>Chat de Sala</span>
            </strong>
          </div>
          <div className="chat-scroll" ref={chatScrollRef}>
            {chatMessages.length === 0 ? (
              <span className="muted-note">Escribí un mensaje para la mesa...</span>
            ) : (
              chatMessages.map((m) => {
                const color = m.faction ? FACTION_ES[m.faction].color : '#57534e';
                return (
                  <div key={m.id} className="chat-msg">
                    <strong style={{ color }}>
                      {m.senderName}
                      {m.role === 'SPECTATOR' ? ' (Esp.)' : ''}:
                    </strong>{' '}
                    <span>{m.text}</span>
                  </div>
                );
              })
            )}
          </div>
          <form className="chat-form" onSubmit={handleSend}>
            <input
              type="text"
              className="parchment-input"
              placeholder="Escribí acá..."
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              maxLength={240}
            />
            <button type="submit" className="parchment-primary-btn">
              Enviar
            </button>
          </form>
        </div>
      )}
    </aside>
  );
};
