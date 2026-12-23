import React, { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { act, render, screen } from "@testing-library/react";
import { AnimatePresence, usePresence } from "framer-motion";
import { RowPresence } from "./row-presence";

// The real one: the shared setup replaces it with something that never animates.
vi.mock("framer-motion", async (importOriginal) => await importOriginal());

/** A row whose way out ends when the test says so. */
const ways = {};
function Row({ id }) {
  const [present, gone] = usePresence();
  useEffect(() => { ways[id] = present ? null : gone; }, [id, present, gone]);
  return <p>{id}</p>;
}

/** Take a row out, and put it back between its way out ending and React drawing that. */
async function undoAtTheLastMoment(Presence) {
  let show;
  function List() {
    const [ids, setIds] = useState(["rent", "plants"]);
    show = setIds;
    return <Presence>{ids.map((id) => <Row key={id} id={id} />)}</Presence>;
  }
  render(<List />);
  await act(async () => show(["plants"]));
  expect(screen.getByText("rent")).toBeTruthy();
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    ways.rent();
    flushSync(() => show(["rent", "plants"]));
    await new Promise((done) => { setTimeout(done, 50); });
  } finally {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  }
}

describe("RowPresence", () => {
  it("keeps a row that comes back just as its way out ends", async () => {
    await undoAtTheLastMoment(RowPresence);
    expect(screen.getAllByText(/rent|plants/).map((row) => row.textContent)).toEqual(["rent", "plants"]);
  });

  it("is still needed: AnimatePresence alone loses it", async () => {
    await undoAtTheLastMoment(AnimatePresence);
    expect(screen.queryByText("rent")).toBeNull();
  });

  it("lets a row that stays away go", async () => {
    let show;
    function List() {
      const [ids, setIds] = useState(["rent", "plants"]);
      show = setIds;
      return <RowPresence>{ids.map((id) => <Row key={id} id={id} />)}</RowPresence>;
    }
    render(<List />);
    await act(async () => show(["plants"]));
    await act(async () => ways.rent());
    expect(screen.queryByText("rent")).toBeNull();
    expect(screen.getByText("plants")).toBeTruthy();
  });
});
