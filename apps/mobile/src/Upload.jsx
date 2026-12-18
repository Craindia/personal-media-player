import { useId, useRef, useState } from 'react';
import { uploadSongs } from '@personal-media-player/api';
import { VideoCategoryDialog } from './VideoCategoryDialog.jsx';

const isVideo = ({ name }) => /\.(mp4|m4v|ts|m2ts)$/i.test(name);

export function Upload({ onImported, onVideoImported, authors }) {
  const input = useRef(null);
  const inFlight = useRef(false);
  const helpId = useId();
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState([]);
  const [pending, setPending] = useState(null);

  async function submit(fileList, classification) {
    const files = Array.from(fileList);
    if (!files.length || inFlight.current || (pending && !classification)) return;
    setMessage('');
    setErrors([]);
    if (files.length > 20) {
      setErrors(['每批最多可匯入 20 個檔案。']);
      return;
    }

    if (!classification && files.some(isVideo)) {
      setPending(files);
      return;
    }
    inFlight.current = true;
    setBusy(true);
    const failures = [];
    const accepted = files.filter((file) => {
      if (!/\.(mp3|wav|flac|mp4|m4v|ts|m2ts|jpe?g|png|txt|pdf)$/i.test(file.name)) {
        failures.push(`${file.name}：不支援這種檔案格式。`);
        return false;
      }
      return true;
    });
    try {
      if (!accepted.length) return;
      const results = await uploadSongs(accepted, classification);
      const songIds = [];
      let videoCount = 0;
      results.forEach((result, index) => {
        if (result.song?.mediaType === 'video') videoCount++;
        else if (result.song) songIds.push(result.song.id);
        else failures.push(`${accepted[index].name}：${result.error}`);
      });
      setMessage(`已匯入 ${songIds.length + videoCount} 個檔案。`);
      if (videoCount) onVideoImported();
      if (songIds.length) onImported(songIds);
    } catch (error) {
      failures.push(error.message || '匯入失敗。');
    } finally {
      inFlight.current = false;
      setBusy(false);
      setErrors(failures);
      setPending(null);
    }
  }

  return (
    <section
      className={`drop-zone${dragging ? ' is-dragging' : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(!inFlight.current);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        void submit(event.dataTransfer.files);
      }}
    >
      <div className="drop-heading">
        <span className="drop-icon" aria-hidden="true">↑</span>
        <div>
          <h2>匯入檔案</h2>
          <p id={helpId}>支援 MP3、WAV、FLAC、MP4、M4V、TS、M2TS、JPG、PNG、TXT、PDF，每批最多 20 檔。</p>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept=".mp3,.wav,.flac,.mp4,.m4v,.ts,.m2ts,.jpg,.jpeg,.png,.txt,.pdf"
        multiple
        hidden
        onChange={(event) => {
          void submit(event.currentTarget.files);
          event.currentTarget.value = '';
        }}
      />
      <button className="primary" type="button" disabled={busy} aria-describedby={helpId} onClick={() => input.current.click()}>
        {busy ? '匯入中…' : '選擇檔案'}
      </button>
      {message && <p className="upload-feedback" role="status">{message}</p>}
      {errors.length > 0 && <ul className="upload-feedback errors" role="alert">{errors.map((error, i) => <li key={i}>{error}</li>)}</ul>}
      {pending && <VideoCategoryDialog authors={authors} title={`將 ${pending.filter(isVideo).length} 部影片加入同一系列`}
        onClose={() => setPending(null)} onConfirm={(details) => submit(pending, details)} />}
    </section>
  );
}
