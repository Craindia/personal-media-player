import { useEffect, useRef, useState } from 'react';

export function MarqueeLine({ as: Tag = 'span', text }) {
  const line = useRef(null);
  const label = useRef(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const measure = () => {
      const textWidth = label.current.getBoundingClientRect().width;
      setWidth(textWidth > line.current.clientWidth + 1 ? Math.ceil(textWidth) : 0);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(line.current);
    observer.observe(label.current);
    measure();
    return () => observer.disconnect();
  }, [text]);

  return <Tag ref={line} className="player-marquee" title={text}>
    <span className={width ? 'marquee-track is-overflowing' : 'marquee-track'}
      style={width ? { '--marquee-width': `${width}px`, '--marquee-duration': `${Math.max(5, (width + 28) / 30)}s` } : undefined}>
      <span ref={label}>{text}</span>
      {width > 0 && <span aria-hidden="true">{text}</span>}
    </span>
  </Tag>;
}
