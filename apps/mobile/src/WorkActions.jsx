import { useEffect, useRef, useState } from 'react';
import { deleteWork } from '@personal-media-player/api';

export function WorkActions({ work, anchor, initialTouch, onClose, onDeleted, confirmImmediately = false }) {
  const dialog = useRef(null);
  const pressedInDialog = useRef(false);
  const backdropPressed = useRef(false);
  const cancel = useRef(null);
  const touchOrigin = useRef(initialTouch);
  const [confirm, setConfirm] = useState(confirmImmediately);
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
    if (confirm) return;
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
  }, [confirm, onClose]);

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await deleteWork(work.id, work.songIds);
      onDeleted();
    } catch (reason) {
      setError(reason.message);
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className={confirm ? 'song-actions' : 'work-card-menu'}
    aria-label={confirm ? '確認刪除作品' : '作品編輯選項'}
    style={confirm ? undefined : { '--menu-x': `${anchor.x}px`, '--menu-y': `${anchor.y}px` }}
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
    {confirm ? <>
      <h2>刪除「{work.name}」？</h2>
      <p>將永久刪除此作品及其中 {work.songIds.length} 首歌曲。這些歌曲也會從其他播放清單和我的最愛移除。</p>
      {error && <p className="errors" role="alert">{error}</p>}
      <button ref={cancel} type="button" disabled={busy} onClick={onClose}>取消</button>
      <button type="button" className="danger" disabled={busy} onClick={remove}>{busy ? '刪除中…' : '確認刪除'}</button>
    </> : <button type="button" onClick={() => setConfirm(true)}>
      刪除
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6m4-6v6" />
      </svg>
    </button>}
  </dialog>;
}
