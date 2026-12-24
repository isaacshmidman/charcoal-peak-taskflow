// @ts-check
/** @file Where the journal lies: a hillside, with a strip of sky over the top of the book. From a tablet up; on a phone the notebook fills the screen. */
import { memo } from "react";
import Company from "@/components/company/Company";
import { Land, Ridge } from "@/components/sky/Scene";
import { useMedia } from "@/hooks/useMedia";

/** The top edge of the book, to sit on. @type {Array<[number, number]>} */
const EDGE = [[0, 20], [1000, 20]];

function DeskDrawing() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden overflow-x-clip sm:block">
      <div className="absolute inset-x-0 top-[5.2rem]">
        <Ridge behind on={0} seed={11} height={92} />
        <Ridge behind on={1} seed={17} height={66} />
      </div>
      <Land on={3} seed={6} height={40} trees={34} treeHeight={34} className="!absolute inset-x-0 bottom-0 top-[5rem]" />
    </div>
  );
}
export default memo(DeskDrawing);

/** The climber, sat on the top edge of the book with a notebook, and the dog. */
export function OnTheEdge() {
  const roomy = useMedia("(min-width: 640px)");
  if (!roomy) return null;
  return <Company doing="write" line={EDGE} width={1000} height={20} spot={0.8} size={0.95} style={{ bottom: "calc(100% - 4px)" }} />;
}
