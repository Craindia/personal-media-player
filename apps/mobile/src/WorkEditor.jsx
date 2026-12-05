import { useState } from 'react';
import { updatePlaylist } from '@personal-media-player/api';
import { WorkFields } from './WorkFields.jsx';

export function WorkEditor({ work, works, onClose, onSaved }) {
  const [details, setDetails] = useState({ name: work.name, club: work.club || '', series: work.series || '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await updatePlaylist(work.id, details);
      onSaved();
    } catch (reason) {
      setError(reason.message);
      setBusy(false);
    }
  }

  return <form className="work-editor" onSubmit={save}>
    <fieldset disabled={busy}>
      <WorkFields details={details} onChange={setDetails} works={works} />
      <div className="work-toolbar">
        <button type="submit" className="primary">儲存分類</button>
        <button type="button" className="secondary" onClick={onClose}>取消</button>
      </div>
    </fieldset>
    {error && <p className="errors" role="alert">{error}</p>}
  </form>;
}
