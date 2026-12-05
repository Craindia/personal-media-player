import { useState } from 'react';

const label = (value) => value || '未分類';
const options = (items, key) => [...new Set(items.map((item) => item[key] || ''))];

export function WorkPicker({ works, value, onChange, disabled = false, clubFilter = null }) {
  const [clubChoice, setClubChoice] = useState(null);
  const [seriesChoice, setSeriesChoice] = useState(null);
  const work = works.find((item) => item.id === value);
  const club = clubFilter ?? (work ? work.club || '' : clubChoice);
  const series = work ? work.series || '' : seriesChoice;
  const clubWorks = works.filter((item) => (item.club || '') === club);
  const seriesWorks = clubWorks.filter((item) => (item.series || '') === series);

  return (
    <div className="work-picker">
      {clubFilter === null && <label>社團<select aria-label="社團" value={club === null ? '' : `/${club}`} disabled={disabled} onChange={(event) => {
        setClubChoice(event.target.value ? event.target.value.slice(1) : null);
        setSeriesChoice(null);
        onChange('');
      }}>
        <option value="">選擇社團</option>
        {options(works, 'club').map((item) => <option key={item} value={`/${item}`}>{label(item)}</option>)}
      </select></label>}
      <label>系列<select aria-label="系列" value={series === null ? '' : `/${series}`} disabled={disabled || club === null} onChange={(event) => {
        setClubChoice(club);
        setSeriesChoice(event.target.value ? event.target.value.slice(1) : null);
        onChange('');
      }}>
        <option value="">選擇系列</option>
        {options(clubWorks, 'series').map((item) => <option key={item} value={`/${item}`}>{label(item)}</option>)}
      </select></label>
      <label>作品名稱<select aria-label="作品名稱" value={work?.id || ''} disabled={disabled || series === null} onChange={(event) => {
        setClubChoice(club);
        setSeriesChoice(series);
        onChange(event.target.value);
      }}>
        <option value="">選擇作品</option>
        {seriesWorks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
    </div>
  );
}
