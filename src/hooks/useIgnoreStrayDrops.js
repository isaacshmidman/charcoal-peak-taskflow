// @ts-check
/**
 * @file A file dropped where nothing takes it is ignored. Left to itself the
 * browser would leave the app to open the file. Mounted once, in Layout.
 */
import { useEffect } from "react";

export function useIgnoreStrayDrops() {
  useEffect(() => {
    /** @param {DragEvent} event */
    const ignore = (event) => {
      // Somewhere that takes files has already claimed it, or is a file box.
      if (event.defaultPrevented || !event.dataTransfer?.types.includes("Files")) return;
      if (event.target instanceof HTMLInputElement && event.target.type === "file") return;
      event.preventDefault();
      if (event.type === "dragover") event.dataTransfer.dropEffect = "none";
    };
    window.addEventListener("dragover", ignore);
    window.addEventListener("drop", ignore);
    return () => {
      window.removeEventListener("dragover", ignore);
      window.removeEventListener("drop", ignore);
    };
  }, []);
}
