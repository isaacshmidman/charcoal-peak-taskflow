// @ts-check
/** @file Whether the window is a phone's width (under Tailwind's `md`). */
import { useMedia } from "./useMedia";

export const useIsMobile = () => useMedia("(max-width: 767px)");
