// @ts-check
/** @file Whether the window is wide enough for a picture beside the page (Tailwind's `lg`). */
import { useMedia } from "./useMedia";

export const useWide = () => useMedia("(min-width: 1024px)");
