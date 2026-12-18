import { useEffect, useRef } from 'react';

const languages = new Intl.DisplayNames(['zh-Hant'], { type: 'language' });

export function preferredSubtitle(tracks) {
  const traditional = /^(?:zh(?:-(?:hant|tw|hk|mo|cht))|yue-hant)(?:-|$)/i;
  const simplified = /^zh-(?:hans|cn|sg|chs)(?:-|$)/i;
  for (const language of [traditional, simplified]) {
    const matching = tracks.filter((track) => language.test(track.language));
    const preferred = matching.find((track) => track.kind === 'manual') ?? matching[0];
    if (preferred) return preferred;
  }
  return null;
}

function languageName(code) {
  try {
    return languages.of(code.replace(/-orig$/i, '')) || code;
  } catch {
    return code;
  }
}

export function CaptionButton({ children, active, expanded, available, onToggle, onMenu }) {
  const timer = useRef(null);
  const held = useRef(false);
  const start = useRef(null);

  function clearPress() { clearTimeout(timer.current); }
  useEffect(() => clearPress, []);

  return <button type="button" className="fullscreen-cc" disabled={!available} aria-label="CC 字幕"
    aria-pressed={active} aria-expanded={expanded} aria-controls="fullscreen-caption-options"
    title="CC 字幕。長按選擇語言。"
    onPointerDown={(event) => {
      if (!event.isPrimary || event.button !== 0) return;
      held.current = false;
      start.current = { x: event.clientX, y: event.clientY };
      clearPress();
      timer.current = setTimeout(() => {
        held.current = true;
        onMenu();
      }, 500);
    }}
    onPointerMove={(event) => {
      if (start.current && Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > 10) clearPress();
    }}
    onPointerUp={clearPress} onPointerCancel={clearPress} onPointerLeave={clearPress}
    onContextMenu={(event) => { event.preventDefault(); clearPress(); held.current = true; onMenu(); }}
    onKeyDown={(event) => {
      if (event.key === 'ArrowDown') { event.preventDefault(); onMenu(); }
    }}
    onClick={(event) => {
      if (!held.current || event.detail === 0) onToggle();
      held.current = false;
    }}>{children}</button>;
}

export function CaptionMenu({ tracks, selected, onSelect, onClose }) {
  return <section id="fullscreen-caption-options" className="video-chapters fullscreen-video-chapters" aria-label="字幕語言">
    <div>
      <h3>字幕語言</h3>
      <button type="button" className="fullscreen-chapter-close" aria-label="關閉字幕選單" autoFocus onClick={onClose} />
    </div>
    <ol>
      <li><button type="button" aria-current={selected === null ? 'true' : undefined} onClick={() => onSelect(null)}>關閉字幕</button></li>
      {tracks.map(({ url, language, kind }) => <li key={url}>
        <button type="button" aria-current={selected === url ? 'true' : undefined} onClick={() => onSelect(url)}>
          <span>{languageName(language)}</span><span>{kind === 'automatic' ? '自動字幕' : '原作者字幕'}</span>
        </button>
      </li>)}
    </ol>
  </section>;
}
