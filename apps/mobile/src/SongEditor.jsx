import { useContext, useEffect, useState } from 'react';
import { updateSong } from '@personal-media-player/api';
import { CoverPrivacy, defaultCover } from './coverPrivacy.js';

const fields = [['title', '歌曲標題'], ['artist', '聲優'], ['album', '專輯']];

export function SongEditor({ song, onSaved }) {
  const privateCovers = useContext(CoverPrivacy);
  const [original] = useState(() => ({ title: song.title, artist: song.artist || '', album: song.album || '' }));
  const [values, setValues] = useState(original);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draggingCover, setDraggingCover] = useState(false);
  const changed = fields.some(([key]) => values[key] !== original[key]);
  const picture = privateCovers ? defaultCover : removeCover ? null : preview || song.coverUrl;

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function chooseCover(files) {
    if (busy || !files.length) return;
    if (files.length !== 1) {
      setError('一次只能選擇一張封面。');
      return;
    }
    const [next] = files;
    if (next.size > 10 * 1024 * 1024) {
      setError('封面圖片最多 10 MiB。');
      return;
    }
    setError('');
    setRemoveCover(false);
    setFile(next);
  }

  async function save(event) {
    event.preventDefault();
    const form = new FormData();
    for (const [key] of fields) {
      if (values[key] !== original[key]) form.append(key, values[key]);
    }
    if (file) form.append('cover', file);
    if (removeCover) form.append('removeCover', 'true');
    setError('');
    setBusy(true);
    try {
      await updateSong(song.id, form);
      onSaved();
    } catch (reason) {
      setError(reason.message || '無法儲存歌曲資料。');
      setBusy(false);
    }
  }

  return (
    <form className="song-editor-form" onSubmit={save}>
      <fieldset disabled={busy}>
        <div className={`song-editor-cover${draggingCover ? ' is-dragging' : ''}`}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes('Files')) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
            if (!busy) setDraggingCover(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setDraggingCover(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDraggingCover(false);
            chooseCover(event.dataTransfer.files);
          }}>
          {picture ? <img src={picture} alt="封面預覽" /> : <span>無封面</span>}
          <div>
            <p className="cover-drop-help" id="cover-drop-help">將封面圖片拖曳到這裡，或選擇檔案。</p>
            <label>上傳封面<input type="file" aria-describedby="cover-drop-help" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(event) => {
              chooseCover(event.target.files);
              event.target.value = '';
            }} /></label>
            {file && <p className="cover-drop-help" role="status">已選擇 {file.name}</p>}
            {song.coverUrl && <label className="remove-cover"><input type="checkbox" checked={removeCover} onChange={(event) => {
              setRemoveCover(event.target.checked);
              if (event.target.checked) { setFile(null); setPreview(null); }
            }} />移除原封面</label>}
          </div>
        </div>
        {fields.map(([key, label]) => <label key={key}>{label}<input type="text" value={values[key]} maxLength={500} required={key === 'title'} onChange={(event) => setValues({ ...values, [key]: event.target.value })} /></label>)}
        <button type="submit" className="primary" disabled={!values.title.trim() || (!changed && !file && !removeCover)}>{busy ? '儲存中…' : '儲存變更'}</button>
      </fieldset>
      {error && <p className="errors" role="alert">{error}</p>}
    </form>
  );
}
