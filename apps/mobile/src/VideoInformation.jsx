import { Fragment, useMemo } from 'react';

function descriptionParts(text) {
  const pattern = /https?:\/\/[^\s<>"，。！？；、）】]+|(?<![\d:])(?:\d{1,4}:[0-5]\d:[0-5]\d|\d{1,5}:[0-5]\d)(?![\d:])/gi;
  const parts = [];
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const [value] = match;
    if (match.index > cursor) parts.push({ text: text.slice(cursor, match.index), key: cursor });
    if (/^https?:/i.test(value)) {
      const link = value.replace(/[.,!?;]+$/, '');
      if (URL.canParse(link)) {
        parts.push({ text: link, url: link, key: match.index });
        if (link.length < value.length) parts.push({ text: value.slice(link.length), key: match.index + link.length });
      } else {
        parts.push({ text: value, key: match.index });
      }
    } else {
      const seconds = value.split(':').reduce((time, part) => time * 60 + Number(part), 0);
      parts.push({ text: value, seconds, key: match.index });
    }
    cursor = match.index + value.length;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), key: cursor });
  return parts;
}

export function VideoInformation({ description, sourceUrl, onSeek, canSeek }) {
  const parts = useMemo(() => descriptionParts(description || ''), [description]);

  return <details className="video-information">
    <summary>影片資訊</summary>
    {sourceUrl && <a href={sourceUrl} target="_blank" rel="noopener noreferrer">開啟原影片</a>}
    <div className="video-description">
      {parts.length === 0 ? '來源沒有提供資訊欄。' : parts.map(({ key, text, url, seconds }) => {
        if (url) return <a key={key} href={url} target="_blank" rel="noopener noreferrer">{text}</a>;
        if (seconds !== undefined) return (
          <button key={key} type="button" disabled={!canSeek} onClick={() => onSeek(seconds)}>{text}</button>
        );
        return <Fragment key={key}>{text}</Fragment>;
      })}
    </div>
  </details>;
}
