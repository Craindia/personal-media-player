import { useEffect, useRef, useState } from 'react';
import { assignWorkBatch } from '@personal-media-player/api';

const emptyChoice = { value: '', adding: false };

export function WorkChoice({ label, options, choice, onChange }) {
  const adding = choice.adding || !options.length;
  return <div className="batch-work-choice">
    {options.length > 0 && <label>{label}<select aria-label={label} value={adding ? 'new' : choice.value ? `/${choice.value}` : ''} onChange={(event) => {
      const selected = event.target.value;
      onChange({ adding: selected === 'new', value: selected.startsWith('/') ? selected.slice(1) : '' });
    }}>
      <option value="">選擇{label}</option>
      {options.map((value) => <option key={value} value={`/${value}`}>{value}</option>)}
      <option value="new">新增{label}</option>
    </select></label>}
    {adding && <label>新增{label}<input value={choice.value} required maxLength={80}
      onChange={(event) => onChange({ adding: true, value: event.target.value })} /></label>}
  </div>;
}

function names(works, key) {
  return [...new Set(works.map((work) => work[key]).filter(Boolean))];
}

export function BatchWorkDialog({ songIds, works, onClose, onSaved }) {
  const dialog = useRef(null);
  const [club, setClub] = useState(emptyChoice);
  const [series, setSeries] = useState(emptyChoice);
  const [work, setWork] = useState(emptyChoice);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const details = { club: club.value.trim(), series: series.value.trim(), name: work.value.trim() };
  const clubWorks = works.filter((item) => item.club === details.club);
  const seriesWorks = clubWorks.filter((item) => item.series === details.series);

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);

  async function save(event) {
    event.preventDefault();
    if (!details.club || !details.series || !details.name || busy) return;
    setBusy(true);
    setError('');
    try {
      onSaved(await assignWorkBatch(details, songIds));
    } catch (reason) {
      setError(reason.message || '無法儲存作品分類。');
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="song-actions batch-work-dialog" aria-labelledby="batch-work-title" onCancel={(event) => {
    event.preventDefault();
    if (!busy) onClose();
  }}>
    <h2 id="batch-work-title">將 {songIds.length} 個檔案加入作品</h2>
    <form onSubmit={save}>
      <fieldset disabled={busy} className="batch-work-fields">
        <WorkChoice label="社團" options={names(works, 'club')} choice={club} onChange={(value) => {
          setClub(value); setSeries(emptyChoice); setWork(emptyChoice);
        }} />
        {details.club && <WorkChoice label="系列" options={names(clubWorks, 'series')} choice={series} onChange={(value) => {
          setSeries(value); setWork(emptyChoice);
        }} />}
        {details.club && details.series && <WorkChoice label="作品名稱" options={names(seriesWorks, 'name')} choice={work} onChange={setWork} />}
        <div className="batch-work-buttons">
          <button type="button" onClick={onClose}>稍後分類</button>
          <button type="submit" className="primary" disabled={!details.club || !details.series || !details.name}>{busy ? '儲存中…' : '加入作品'}</button>
        </div>
      </fieldset>
      {error && <p className="errors" role="alert">{error}</p>}
    </form>
  </dialog>;
}
