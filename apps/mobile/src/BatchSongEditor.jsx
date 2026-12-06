import { useState } from 'react';
import { updateSongs } from '@personal-media-player/api';
import { sortSongs } from '@personal-media-player/player';

const sharedFields = [['artist', '聲優'], ['album', '專輯']];
const coverTypes = ['image/jpeg', 'image/png', 'image/webp'];

export function BatchSongEditor({ songs, listId, onSaved }) {
  const [originalSongs] = useState(() => sortSongs(songs));
  const [fields, setFields] = useState({});
  const [titles, setTitles] = useState({});
  const [coverMode, setCoverMode] = useState('keep');
  const [cover, setCover] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const currentIds = new Set(songs.map(({ id }) => id));
  const listChanged = currentIds.size !== originalSongs.length || originalSongs.some(({ id }) => !currentIds.has(id));
  const titleChanges = originalSongs.flatMap(({ id, title }) => (
    Object.hasOwn(titles, id) && titles[id].trim() !== title ? [{ id, title: titles[id].trim() }] : []
  ));
  const canSave = originalSongs.length && !listChanged &&
    !titleChanges.some(({ title }) => !title) &&
    (coverMode !== 'replace' || cover) &&
    (Object.keys(fields).length || titleChanges.length || coverMode !== 'keep');

  function chooseCover(file) {
    if (!file) return;
    if ((file.type && !coverTypes.includes(file.type)) || file.size > 10 * 1024 * 1024) {
      setCover(null);
      setError('請選擇 10 MiB 以內的 JPEG、PNG 或 WebP 圖片。');
      return;
    }
    setCover(file);
    setError('');
  }

  async function save(event) {
    event.preventDefault();
    if (busy || !canSave) return;
    setBusy(true);
    setError('');
    try {
      const result = await updateSongs({
        listId, songIds: originalSongs.map(({ id }) => id), ...fields,
        titles: titleChanges, removeCover: coverMode === 'remove',
      }, coverMode === 'replace' ? cover : null);
      onSaved(result.updated);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save}>
      <fieldset disabled={busy || listChanged || !originalSongs.length}>
        <p>共 {originalSongs.length} 首歌曲。勾選要套用的欄位，留空可清除該欄位。</p>
        {sharedFields.map(([key, label]) => (
          <div key={key} className="batch-song-field">
            <label className="batch-song-check">
              <input type="checkbox" checked={Object.hasOwn(fields, key)} onChange={(event) => {
                const next = { ...fields };
                if (event.target.checked) next[key] = '';
                else delete next[key];
                setFields(next);
              }} />
              批次修改{label}
            </label>
            {Object.hasOwn(fields, key) && <input type="text" aria-label={label} maxLength={500}
              value={fields[key]} onChange={(event) => setFields({ ...fields, [key]: event.target.value })} />}
          </div>
        ))}
        <label>歌曲封面
          <select value={coverMode} onChange={(event) => { setCoverMode(event.target.value); setError(''); }}>
            <option value="keep">保留各首封面</option>
            <option value="replace">更換整份清單的封面</option>
            <option value="remove">移除整份清單的封面</option>
          </select>
        </label>
        {coverMode === 'replace' && <div className="song-editor-cover"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            if (!busy && !listChanged) chooseCover(event.dataTransfer.files[0]);
          }}>
          <label>拖曳或選擇封面圖片
            <input type="file" accept={coverTypes.join(',')} onChange={(event) => chooseCover(event.target.files[0])} />
          </label>
          {cover && <p className="cover-drop-help" role="status">已選擇 {cover.name}</p>}
        </div>}
        <details className="batch-song-titles">
          <summary>逐首修改歌曲標題</summary>
          {originalSongs.map(({ id, title }, index) => (
            <label key={id}>第 {index + 1} 首
              <input type="text" maxLength={500} value={titles[id] ?? title}
                onChange={(event) => setTitles({ ...titles, [id]: event.target.value })} />
            </label>
          ))}
        </details>
        <button type="submit" className="primary" disabled={!canSave}>
          {busy ? '儲存中…' : `儲存 ${originalSongs.length} 首歌曲的編輯`}
        </button>
      </fieldset>
      {(listChanged || error) && <p role="alert" className="errors">
        {listChanged ? '清單曲目已變更，請重新選擇清單後再編輯。' : error}
      </p>}
    </form>
  );
}
