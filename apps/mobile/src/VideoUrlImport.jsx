import { useEffect, useState } from 'react';
import { getVideoImports, importVideoUrl, previewVideoUrl } from '@personal-media-player/api';
import { VideoCategoryDialog } from './VideoCategoryDialog.jsx';
import { MarqueeLine } from './MarqueeLine.jsx';

export function VideoUrlImport({ active, authors }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [draft, setDraft] = useState(null);
  const [imports, setImports] = useState({ jobs: [], failures: [] });
  const [revision, setRevision] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const hiddenCount = Math.max(0, imports.jobs.length - 3);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    let timer;
    async function update() {
      try {
        const data = await getVideoImports(controller.signal);
        if (!controller.signal.aborted) setImports(data);
      } catch {
        // Keep the latest progress visible while reconnecting.
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(update, 2000);
      }
    }
    void update();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [active, revision]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setResult(null);
    try {
      const source = url.trim();
      setDraft({ ...await previewVideoUrl(source), url: source });
    } catch (error) {
      setResult({ error: error.message });
    } finally {
      setBusy(false);
    }
  }

  async function confirm(category) {
    const { job, count } = await importVideoUrl(draft.url, draft.title, category, draft.previewId);
    if (job) setImports((current) => current.jobs.some(({ id }) => id === job.id) ? current
      : { ...current, jobs: [...current.jobs, job] });
    setRevision((current) => current + 1);
    setUrl('');
    setDraft(null);
    setResult(count ? { message: `已將 ${count} 部影片加入匯入佇列。` } : null);
  }

  return (<>
    <form className="video-url-import" onSubmit={submit}>
      <h2>從網址匯入影片</h2>
      <p>支援影片網址與 YouTube 播放清單。確認作者及系列後開始下載。</p>
      <label htmlFor="video-import-url">影片或播放清單網址</label>
      <input id="video-import-url" type="url" value={url} maxLength={2048} placeholder="https://…"
        required disabled={busy} onChange={(event) => setUrl(event.target.value)} />
      <button className="primary" type="submit" disabled={busy}>
        {busy ? '讀取影片資料中…' : '讀取影片資料'}
      </button>
      {result?.error && <p className="errors" role="alert">{result.error}</p>}
      {result?.message && <p role="status">{result.message}</p>}
    </form>
    {(imports.jobs.length > 0 || imports.failures.length > 0) && <section className="video-import-progress" aria-label="網址匯入進度">
      {imports.jobs.length > 0 && <>
        <ul id="video-import-jobs">
          {(expanded ? imports.jobs : imports.jobs.slice(0, 3)).map(({ id, title, progress, status }) => (
            <li key={id}>
              <MarqueeLine text={title} />
              <span>{status === 'queued' && '排隊中 '}{progress}%</span>
            </li>
          ))}
        </ul>
        {hiddenCount > 0 && <button type="button" className="secondary" aria-expanded={expanded}
          aria-controls="video-import-jobs" onClick={() => setExpanded((open) => !open)}>
          {expanded ? '收合' : `展開另外 ${hiddenCount} 部`}
        </button>}
      </>}
      {imports.failures.length > 0 && <ul className="errors">
        {imports.failures.map(({ id, title, error }) => <li key={id}><span>{title}　{error}</span></li>)}
      </ul>}
    </section>}
    {draft && <VideoCategoryDialog title={draft.count ? `${draft.title}（${draft.count} 部影片）` : draft.title}
      authors={authors} initialAuthor={draft.author} initialSeries={draft.series}
      onClose={() => setDraft(null)} onConfirm={confirm} />}
  </>
  );
}
