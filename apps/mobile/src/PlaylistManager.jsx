import { useContext, useState } from 'react';
import { CoverPrivacy } from './coverPrivacy.js';
import { formatTime } from '@personal-media-player/player';
import { WorkActions } from './WorkActions.jsx';
import { WorkEditor } from './WorkEditor.jsx';

export function PlaylistManager({ works, covers, songsById, creating, onCancelCreate, onSaved }) {
  const privateCovers = useContext(CoverPrivacy);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const workCovers = new Map(covers.filter(({ level }) => level === 'work').map(({ workId, coverUrl }) => [workId, coverUrl]));

  return <section className="playlist-manager" aria-label="播放清單管理">
    <p className="playlist-count">共 {works.length} 個播放清單</p>
    {creating && <WorkEditor works={works} onClose={onCancelCreate} onSaved={() => {
      onCancelCreate();
      onSaved();
    }} />}
    <ul className="playlist-manager-list">
      {works.map((work) => {
        const cover = !privateCovers && workCovers.get(work.id);
        const duration = work.songIds.reduce((total, id) => total + (songsById.get(id)?.duration || 0), 0);
        return <li key={work.id} className="playlist-manager-item">
          <div className="playlist-manager-row">
            <span aria-hidden="true" className="playlist-manager-cover">
              {cover ? <img src={cover} loading="lazy" alt="" /> : <span className="mascot-placeholder" />}
            </span>
            <div className="playlist-manager-info">
              <strong>{work.name}</strong>
              <span>{work.songIds.length} 首歌曲 · {formatTime(duration)}</span>
            </div>
            <button className="playlist-manager-action" type="button" aria-label={`編輯「${work.name}」`} onClick={() => setEditing(work.id)}>
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 16-1 5 5-1L20 8l-4-4L4 16Zm10-10 4 4" /></svg>
            </button>
            <button className="playlist-manager-action danger" type="button" aria-label={`刪除「${work.name}」`} onClick={() => setDeleting(work)}>
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6m4-6v6" /></svg>
            </button>
          </div>
          {editing === work.id && <WorkEditor key={work.id} work={work} works={works} onClose={() => setEditing(null)}
            onSaved={() => { setEditing(null); onSaved(); }} />}
        </li>;
      })}
    </ul>
    {!works.length && <p className="library-message">目前沒有播放清單。</p>}
    {deleting && <WorkActions work={deleting} confirmImmediately onClose={() => setDeleting(null)}
      onDeleted={() => { setDeleting(null); onSaved(); }} />}
  </section>;
}
