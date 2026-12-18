import { useEffect, useRef, useState } from 'react';
import { deleteWork } from '@personal-media-player/api';

export function WorkActions({ work, anchor, initialTouch, onClose, onDeleted, confirmImmediately = false, onRemove, onRename, seriesAuthor, videoAuthors, canDelete = true, videoCard = false }) {
  const dialog = useRef(null);
  const pressedInDialog = useRef(false);
  const backdropPressed = useRef(false);
  const cancel = useRef(null);
  const touchOrigin = useRef(initialTouch);
  const [confirm, setConfirm] = useState(confirmImmediately);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(work.name);
  const [mergeTarget, setMergeTarget] = useState('');
  const [authorChoice, setAuthorChoice] = useState('current');
  const [authorName, setAuthorName] = useState('');
  const destination = authorChoice === 'current' ? seriesAuthor
    : authorChoice === 'new' ? authorName.trim() : authorChoice.slice(9);
  const mergeOptions = (videoAuthors?.get(destination) ?? []).filter(
    (series) => destination !== seriesAuthor || series !== work.name,
  );
  const emptyAuthor = authorChoice === 'new' && !destination;
  const editor = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (confirm) cancel.current?.focus();
  }, [confirm]);
  useEffect(() => {
    if (renaming) { editor.current?.focus(); editor.current?.select(); }
  }, [renaming]);

  useEffect(() => {
    if (confirm || renaming) return;
    function startTouch(event) {
      const touch = event.touches[0];
      touchOrigin.current = touch && { x: touch.clientX, y: touch.clientY };
    }
    function moveTouch(event) {
      const origin = touchOrigin.current;
      const touch = event.touches[0];
      if (origin && touch && Math.hypot(touch.clientX - origin.x, touch.clientY - origin.y) > 10) {
        touchOrigin.current = null;
        onClose();
      }
    }
    function endTouch() {
      touchOrigin.current = null;
    }
    const options = { capture: true, passive: true };
    document.addEventListener('touchstart', startTouch, options);
    document.addEventListener('touchmove', moveTouch, options);
    document.addEventListener('touchend', endTouch, options);
    document.addEventListener('touchcancel', endTouch, options);
    return () => {
      document.removeEventListener('touchstart', startTouch, options);
      document.removeEventListener('touchmove', moveTouch, options);
      document.removeEventListener('touchend', endTouch, options);
      document.removeEventListener('touchcancel', endTouch, options);
    };
  }, [confirm, renaming, onClose]);

  async function saveName(event) {
    event.preventDefault();
    if (busy || emptyAuthor || (!mergeTarget && !name.trim())) return;
    setBusy(true);
    setError('');
    try {
      await onRename(mergeTarget || name.trim(), Boolean(mergeTarget), destination);
      onClose();
    } catch (reason) {
      setError(reason.message);
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (onRemove) await onRemove();
      else await deleteWork(work.id, work.songIds);
      onDeleted();
    } catch (reason) {
      setError(reason.message);
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className={confirm || renaming ? 'song-actions' : 'work-card-menu'}
    aria-label={renaming ? '重新命名卡片' : confirm ? '確認刪除' : videoCard ? '影片卡片編輯選項' : '作品編輯選項'}
    style={confirm || renaming ? undefined : { '--menu-x': `${anchor.x}px`, '--menu-y': `${anchor.y}px` }}
    onCancel={(event) => {
      event.preventDefault();
      if (!busy) onClose();
    }}
    onPointerDown={(event) => {
      pressedInDialog.current = true;
      backdropPressed.current = event.target === dialog.current;
    }}
    onClickCapture={(event) => {
      if (event.detail > 0 && !pressedInDialog.current) {
        event.preventDefault();
        event.stopPropagation();
      }
      pressedInDialog.current = false;
    }}
    onClick={(event) => {
      if (!busy && backdropPressed.current && event.target === dialog.current) onClose();
      backdropPressed.current = false;
    }}>
    {renaming ? <form className="song-action-buttons" onSubmit={saveName}>
      <h2>重新命名</h2>
      {videoAuthors && <label>作者<select value={authorChoice} disabled={busy} onChange={(event) => {
        setAuthorChoice(event.target.value);
        setMergeTarget('');
      }}>
        <option value="current">保留目前作者（{seriesAuthor}）</option>
        <option value="new">輸入新作者名稱</option>
        {[...videoAuthors.keys()].filter((author) => author !== seriesAuthor).map((author) =>
          <option key={author} value={`existing:${author}`}>{author}</option>)}
      </select></label>}
      {authorChoice === 'new' && <label>新作者名稱<input value={authorName} maxLength={80} required disabled={busy}
        onChange={(event) => { setAuthorName(event.target.value); setMergeTarget(''); }} /></label>}
      {mergeOptions.length > 0 && <label>合併至既有系列<select value={mergeTarget} disabled={busy} onChange={(event) => setMergeTarget(event.target.value)}>
        <option value="">輸入新名稱</option>
        {mergeOptions.map((series) => <option key={series} value={series}>{series}</option>)}
      </select></label>}
      {!mergeTarget && <label>{videoAuthors ? '系列名稱' : '新名稱'}<input ref={editor} value={name} maxLength={80} required disabled={busy}
        onChange={(event) => setName(event.target.value)} /></label>}
      {mergeTarget && <p>「{work.name}」的影片會移至「{mergeTarget}」。</p>}
      {error && <p className="errors" role="alert">{error}</p>}
      <button type="button" disabled={busy} onClick={onClose}>取消</button>
      <button type="submit" disabled={busy || emptyAuthor || (!mergeTarget && !name.trim())}>{busy ? '儲存中…' : mergeTarget ? '確認合併' : '儲存'}</button>
    </form> : confirm ? <>
      <h2>刪除「{work.name}」？</h2>
      {videoCard
        ? <p>將永久刪除此卡片內的 {work.songIds.length} 部影片，並從其他播放清單和我的最愛移除。</p>
        : <p>將永久刪除此作品及其中 {work.songIds.length} 首歌曲。這些歌曲也會從其他播放清單和我的最愛移除。</p>}
      {error && <p className="errors" role="alert">{error}</p>}
      <button ref={cancel} type="button" disabled={busy} onClick={onClose}>取消</button>
      <button type="button" className="danger" disabled={busy} onClick={remove}>{busy ? '刪除中…' : '確認刪除'}</button>
    </> : <>
      {onRename && <button type="button" onClick={() => setRenaming(true)}>重新命名</button>}
      {canDelete && <button className="danger" type="button" onClick={() => setConfirm(true)}>
      刪除
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6m4-6v6" />
      </svg>
    </button>}</>}
  </dialog>;
}
