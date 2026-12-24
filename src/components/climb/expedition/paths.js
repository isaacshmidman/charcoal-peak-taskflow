// @ts-check
/** Where the page of one expedition is. @param {string} name */
export const expeditionPath = (name) => `/Expeditions?to=${encodeURIComponent(name)}`;

/** Where a tag is made into one. @param {string} tag */
export const setOffPath = (tag) => `/Expeditions?new=${encodeURIComponent(tag)}`;
