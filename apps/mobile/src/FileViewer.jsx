import { useEffect, useRef, useState } from 'react';

export function isPlayable(item) {
  return item.mediaType !== 'image' && item.mediaType !== 'document';
}

export function FileViewer({ file, onClose }) {
  const dialog = useRef(null);
  const [content, setContent] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);

  useEffect(() => {
    if (file.fileType !== 'text/plain') return;
    const controller = new AbortController();
    fetch(file.streamUrl, { signal: controller.signal }).then((response) => {
      if (!response.ok) throw new Error('無法讀取文字檔。');
      return response.text();
    }).then(setContent).catch((reason) => {
      if (!controller.signal.aborted) setError(reason.message);
    });
    return () => controller.abort();
  }, [file]);

  return <dialog ref={dialog} className="song-actions file-viewer" aria-label={file.title}
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header>
      <h2>{file.title}</h2>
      <button type="button" onClick={onClose}>關閉</button>
    </header>
    {file.mediaType === 'image' ? <img className="file-preview-image" src={file.streamUrl} alt={file.title} />
      : file.fileType === 'application/pdf' ? <iframe title={file.title} src={file.streamUrl} />
      : error ? <p role="alert" className="errors">{error}</p>
      : content === null ? <p role="status">正在讀取文字檔…</p> : <pre>{content}</pre>}
    <footer>
      {file.fileType === 'application/pdf' && <a href={file.streamUrl} target="_blank" rel="noopener">在新分頁開啟 PDF</a>}
      <a href={file.downloadUrl} download>下載原檔</a>
    </footer>
  </dialog>;
}
