import { useEffect, useId, useRef, useState } from 'react';
import { WorkChoice } from './BatchWorkDialog.jsx';

export function VideoCategoryDialog({ title, authors, initialAuthor = '', initialSeries = '', onConfirm, onClose }) {
  const dialog = useRef(null);
  const heading = useId();
  const authorName = initialAuthor.slice(0, 80).trim();
  const seriesName = initialSeries.slice(0, 80).trim();
  const [author, setAuthor] = useState(() => ({
    value: authorName,
    adding: Boolean(authorName) && !authors.has(authorName),
  }));
  const [series, setSeries] = useState(() => ({
    value: seriesName,
    adding: Boolean(seriesName) && !authors.get(authorName)?.has(seriesName),
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const details = { author: author.value.trim(), series: series.value.trim() };
  const seriesOptions = [...(authors.get(details.author)?.keys() ?? [])];

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);

  async function confirm(event) {
    event.preventDefault();
    if (busy || !details.author || !details.series) return;
    setBusy(true);
    setError('');
    try {
      await onConfirm(details);
    } catch (reason) {
      setError(reason.message);
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="song-actions batch-work-dialog" aria-labelledby={heading}
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <h2 id={heading}>設定影片分類</h2>
    <p>{title}</p>
    <form onSubmit={confirm}>
      <fieldset className="batch-work-fields" disabled={busy}>
        <WorkChoice label="作者" options={[...authors.keys()]} choice={author} onChange={(next) => {
          setAuthor(next);
          setSeries((current) => initialSeries
            ? { value: current.value, adding: Boolean(current.value) && !authors.get(next.value.trim())?.has(current.value) }
            : { value: '', adding: false });
        }} />
        {details.author && <WorkChoice label="系列" options={seriesOptions} choice={series} onChange={setSeries} />}
        <div className="batch-work-buttons">
          <button type="button" onClick={onClose}>取消</button>
          <button className="primary" type="submit" disabled={!details.author || !details.series}>
            {busy ? '匯入中…' : '確認匯入'}
          </button>
        </div>
      </fieldset>
      {error && <p className="errors" role="alert">{error}</p>}
    </form>
  </dialog>;
}
