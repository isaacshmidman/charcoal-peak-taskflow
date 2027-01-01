// @ts-nocheck
/**
 * @file The small drawings that stand for places on the map. Each is 40 by
 * 40, its foot at the middle of the bottom edge, and is of the thing that
 * stands there on the mountain (components/world/engine/props.js).
 */
const wood = "#8a5a33";
const dark = "#4b2f1a";

const GLYPHS = {
  home: <><path d="M4 36 19 9l17 27z" fill="#e2521f" /><path d="M19 9 36 36H25z" fill="#b93d14" /><path d="M19 16 12 36h12z" fill="#ffd98a" /><path d="M19 9l-2-4M19 9l3-4" stroke={dark} strokeWidth="1.8" strokeLinecap="round" /></>,
  today: <><path d="M9 38V9M31 38V9" stroke={dark} strokeWidth="3.4" strokeLinecap="round" /><path d="M4 9.5h32" stroke={wood} strokeWidth="3.6" strokeLinecap="round" /><rect x="11.5" y="14" width="17" height="8" rx="1.6" fill="#ffc02e" stroke={dark} strokeWidth="1.2" /><path d="M15 11v3M25 11v3" stroke={dark} strokeWidth="1.4" /></>,
  climb: <><path d="M20 38V4" stroke="#fff" strokeWidth="3" strokeLinecap="round" /><path d="M20 38V4" stroke={dark} strokeWidth="1.4" strokeLinecap="round" /><path d="M20.7 4.5 37 10l-16.3 6z" fill="#e2521f" /></>,
  tasks: <><path d="M20 38V4" stroke={wood} strokeWidth="3.4" strokeLinecap="round" /><path d="M8 6h20l5 4-5 4H8z" fill="#fffaf0" stroke={dark} strokeWidth="1.2" /><path d="M31 16H13l-5 4 5 4h18z" fill="#fffaf0" stroke={dark} strokeWidth="1.2" /><path d="M12 26h15l4 3.5-4 3.5H12z" fill="#fffaf0" stroke={dark} strokeWidth="1.2" /></>,
  completed: <><ellipse cx="20" cy="34" rx="14" ry="4.6" fill="#8d8677" /><ellipse cx="20.5" cy="27" rx="10.5" ry="4" fill="#a59d8b" /><ellipse cx="19.5" cy="20.5" rx="8" ry="3.6" fill="#8d8677" /><ellipse cx="20.5" cy="14.5" rx="5.6" ry="3" fill="#b5ad9b" /><ellipse cx="20" cy="9.5" rx="3.4" ry="2.4" fill="#8d8677" /></>,
  calendar: <><path d="M3.2 33V22.6q0-1.6 1.6-1.6h2.4q1.6 0 1.6 1.6V33z" fill="#8d8677" stroke={dark} strokeWidth="1.1" /><path d="M9.6 32.5V16.6q0-1.6 1.6-1.6h2.4q1.6 0 1.6 1.6V32.5z" fill="#a59d8b" stroke={dark} strokeWidth="1.1" /><path d="M16.8 31V11.6q0-1.6 1.6-1.6h2.4q1.6 0 1.6 1.6V31z" fill="#ffc02e" stroke={dark} strokeWidth="1.1" /><path d="M24.4 32V15.6q0-1.6 1.6-1.6h2.4q1.6 0 1.6 1.6V32z" fill="#a59d8b" stroke={dark} strokeWidth="1.1" /><path d="M31.2 33V21.6q0-1.6 1.6-1.6h2.4q1.6 0 1.6 1.6V33z" fill="#8d8677" stroke={dark} strokeWidth="1.1" /><ellipse cx="20" cy="34.5" rx="7" ry="2.4" fill="#b5ad9b" stroke={dark} strokeWidth="1.1" /></>,
  notes: <><path d="M8 37V21h24v16z" fill="#a0683c" /><path d="M4 23 20 8l16 15z" fill="#6d3a1c" /><path d="M26 11.5V6h4v9" fill="#6d3a1c" /><path d="M17 37V27h7v10z" fill="#ffd98a" /><path d="M8 26h8M8 31h8M25 26h7M25 31h7" stroke="#7d4c28" strokeWidth="1" /></>,
  camp: <><path d="M8 36 32 30M32 36 8 30" stroke={wood} strokeWidth="4" strokeLinecap="round" /><path className="map-flame" d="M20 31c-9 0-10-8-5-13 1 3 3 3 3 1 0-5 0-8 4-12-1 6 8 9 8 16 0 5-4 8-10 8z" fill="#f2711c" /><path className="map-flame" d="M20.5 31c-5 0-6-5-2-9 2-2 2-3 2-5 3 3 6 6 5 10-.5 3-2.5 4-5 4z" fill="#ffd25a" /></>,
  expeditions: <><path d="M9 38V8M31 38V8" stroke={wood} strokeWidth="3" strokeLinecap="round" /><rect x="5" y="10" width="30" height="18" rx="2" fill="#fffaf0" stroke={dark} strokeWidth="1.3" /><path d="m9 25 7-10 4 6 3-4 7 8z" fill="#397880" /><path d="M16 15V10.5l5 1.7-5 1.8" fill="#e2521f" stroke="#e2521f" /></>,
  range: <><path d="M12 38 15 20M28 38 25 20M13 32h14M14 26h12M13 32l12-6M27 32 15 26" stroke={wood} strokeWidth="2.2" strokeLinecap="round" /><rect x="10" y="13" width="20" height="7.5" rx="1" fill="#a37a50" stroke={dark} strokeWidth="1.2" /><path d="M12 13V9M28 13V9" stroke={dark} strokeWidth="1.8" /><path d="M7 9.5 20 1.5l13 8z" fill="#e2521f" /></>,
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
