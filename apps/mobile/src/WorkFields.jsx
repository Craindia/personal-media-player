import { useId } from 'react';

const fields = [['club', '社團'], ['series', '系列'], ['name', '作品名稱']];

export function WorkFields({ details, onChange, works }) {
  const id = useId();
  const club = details.club.trim();
  const clubs = [...new Set(works.map((work) => work.club).filter(Boolean))];
  const series = [...new Set(works.filter((work) => work.club === club).map((work) => work.series).filter(Boolean))];

  return <div className="work-picker">
    {fields.map(([key, label]) => <label key={key}>{label}<input value={details[key]} required maxLength={80}
      list={key === 'name' ? undefined : `${id}-${key}`} onChange={(event) => onChange({ ...details, [key]: event.target.value })} /></label>)}
    <datalist id={`${id}-club`}>{clubs.map((item) => <option key={item} value={item} />)}</datalist>
    <datalist id={`${id}-series`}>{series.map((item) => <option key={item} value={item} />)}</datalist>
  </div>;
}
