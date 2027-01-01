// @ts-nocheck
/**
 * @file The small drawings that stand for places on the map. Each is 40 by
 * 40, its foot at the middle of the bottom edge.
 */
const wood = "#8a5a33";
const dark = "#4b2f1a";

const GLYPHS = {
  home: <><path d="M4 36 19 9l17 27z" fill="#e2521f" /><path d="M19 9 36 36H25z" fill="#b93d14" /><path d="M19 16 12 36h12z" fill="#ffd98a" /><path d="M19 9l-2-4M19 9l3-4" stroke={dark} strokeWidth="1.8" strokeLinecap="round" /></>,
  today: <><path d="M20 38V6" stroke={wood} strokeWidth="3.4" strokeLinecap="round" /><path d="M7 9h22l6 5-6 5H7z" fill="#ffc02e" /><path d="M20 24h-9l-4 3.5 4 3.5h9z" fill="#e9a516" /><circle cx="17" cy="14" r="2.6" fill="#fff6d8" /></>,
  climb: <><path d="M20 38V4" stroke="#fff" strokeWidth="3" strokeLinecap="round" /><path d="M20 38V4" stroke={dark} strokeWidth="1.4" strokeLinecap="round" /><path d="M20.7 4.5 37 10l-16.3 6z" fill="#e2521f" /></>,
  tasks: <><path d="M20 38V4" stroke={wood} strokeWidth="3.4" strokeLinecap="round" /><path d="M8 6h20l5 4-5 4H8z" fill="#fffaf0" stroke={dark} strokeWidth="1.2" /><path d="M31 16H13l-5 4 5 4h18z" fill="#fffaf0" stroke={dark} strokeWidth="1.2" /><path d="M12 26h15l4 3.5-4 3.5H12z" fill="#fffaf0" stroke={dark} strokeWidth="1.2" /></>,
  completed: <><ellipse cx="20" cy="34" rx="14" ry="4.6" fill="#8d8677" /><ellipse cx="20.5" cy="27" rx="10.5" ry="4" fill="#a59d8b" /><ellipse cx="19.5" cy="20.5" rx="8" ry="3.6" fill="#8d8677" /><ellipse cx="20.5" cy="14.5" rx="5.6" ry="3" fill="#b5ad9b" /><ellipse cx="20" cy="9.5" rx="3.4" ry="2.4" fill="#8d8677" /></>,
  calendar: <><path d="M2 30c8-13 28-13 36 0" fill="none" stroke={wood} strokeWidth="4.5" /><path d="M2 20c8-11 28-11 36 0" fill="none" stroke={dark} strokeWidth="1.8" /><path d="M8 15.5V25M15 12v9M25 12v9M32 15.5V25" stroke={dark} strokeWidth="1.8" /><path d="M6 36c4-3 8 1 12-1.5s8 1.5 14-1" fill="none" stroke="#5796ac" strokeWidth="2" strokeLinecap="round" /></>,
  notes: <><path d="M8 37V21h24v16z" fill="#a0683c" /><path d="M4 23 20 8l16 15z" fill="#6d3a1c" /><path d="M26 11.5V6h4v9" fill="#6d3a1c" /><path d="M17 37V27h7v10z" fill="#ffd98a" /><path d="M8 26h8M8 31h8M25 26h7M25 31h7" stroke="#7d4c28" strokeWidth="1" /></>,
  camp: <><path d="M8 36 32 30M32 36 8 30" stroke={wood} strokeWidth="4" strokeLinecap="round" /><path className="map-flame" d="M20 31c-9 0-10-8-5-13 1 3 3 3 3 1 0-5 0-8 4-12-1 6 8 9 8 16 0 5-4 8-10 8z" fill="#f2711c" /><path className="map-flame" d="M20.5 31c-5 0-6-5-2-9 2-2 2-3 2-5 3 3 6 6 5 10-.5 3-2.5 4-5 4z" fill="#ffd25a" /></>,
  expeditions: <><path d="M9 38V8M31 38V8" stroke={wood} strokeWidth="3" strokeLinecap="round" /><rect x="5" y="10" width="30" height="18" rx="2" fill="#fffaf0" stroke={dark} strokeWidth="1.3" /><path d="m9 25 7-10 4 6 3-4 7 8z" fill="#397880" /><path d="M16 15V10.5l5 1.7-5 1.8" fill="#e2521f" stroke="#e2521f" /></>,
  range: <><path d="M20 26 12 38M20 26l8 12M20 26v12" stroke={wood} strokeWidth="2.6" strokeLinecap="round" /><rect x="6" y="12" width="20" height="10" rx="3" fill="#397880" transform="rotate(-12 16 17)" /><rect x="24" y="9.5" width="9" height="7" rx="2" fill="#1f5d67" transform="rotate(-12 28 13)" /><circle cx="20" cy="24" r="3" fill={dark} /></>,
  training: <><path d="M7 37V11M33 37V11" stroke={wood} strokeWidth="3" strokeLinecap="round" /><path d="M3 10c10-4 24-4 34 0" fill="none" stroke="#e2521f" strokeWidth="3.6" strokeLinecap="round" /><path d="M20 9v4" stroke={dark} strokeWidth="1.8" /><path d="M13 28c1-3 1.4-5 1.4-8a5.6 5.6 0 0 1 11.2 0c0 3 .4 5 1.4 8z" fill="#ffc02e" /><circle cx="20" cy="30" r="2" fill={dark} /></>,
  settings: <><rect x="9" y="11" width="22" height="26" rx="6" fill="#e9a516" /><path d="M15 11c0-7 10-7 10 0" fill="none" stroke={dark} strokeWidth="2.4" /><path d="M9 20c7 5 15 5 22 0v-4c0-3-2-5-6-5H15c-4 0-6 2-6 5z" fill="#ffc02e" /><rect x="14" y="26" width="12" height="8" rx="2" fill="#c98508" /><path d="M20 20v5" stroke={dark} strokeWidth="2.2" strokeLinecap="round" /></>,
  deleted: <><path d="M3 32 12 24l6 3 5-8 6 2 8-7-6 14-8 2-5 7-7-3z" fill="#eaf5f8" stroke="#5796ac" strokeWidth="1.4" strokeLinejoin="round" /><path d="m9 31 7-3 5-7 6 2-5 7-5 5z" fill="#1d4a63" /></>,
};

export default function Glyph({ kind, className }) {
  return <svg viewBox="0 0 40 40" aria-hidden="true" className={className}>{GLYPHS[kind]}</svg>;
}

/** A storm over what is late. */
export function Storm({ className }) {
  return (
    <svg viewBox="0 0 34 26" aria-hidden="true" className={className}>
      <path d="M8 17a6 6 0 0 1 .6-12A8 8 0 0 1 23 6.5 5.5 5.5 0 0 1 26 17z" fill="#55606c" />
      <path d="M8 17a6 6 0 0 1-5-4c6 2 18 2 27-1a5.5 5.5 0 0 1-4 5z" fill="#3d4650" />
      <path className="map-bolt" d="m17 14-4 6h4l-2 5 6-7h-4l2-4z" fill="#ffc02e" />
    </svg>
  );
}
