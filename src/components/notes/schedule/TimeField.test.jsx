// @ts-nocheck
import React, { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { DAY, formatClock, nearestTime } from "@/lib/schedule";
import TimeField from "./TimeField";

/** An end time for a slot starting at `start`, the way a schedule row uses it. */
function EndOfSlot({ start = 7 * 60, initial = 8 * 60, onCommit, onProblem, refuse, after }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <TimeField
        end
        after={after}
        value={value}
        label="End"
        validate={(m) => (m <= start ? `The end has to be after the start (${formatClock(start)}).` : null)}
        onCommit={(m) => {
          onCommit?.(m);
          if (refuse) return refuse;
          setValue(m);
          return null;
        }}
        onProblem={onProblem}
      />
      <button type="button">elsewhere</button>
    </>
  );
}

const part = (name) => screen.getByLabelText(new RegExp(`^End, ${name}`));
const shown = () => `${part("hour").value}:${part("minutes").value} ${part("(AM|PM)").textContent}`;
const type = (el, keys) => {
  for (const key of keys) fireEvent.keyDown(el, { key });
};
/** Focus leaving the field for something else on the page. */
const leave = () => {
  const elsewhere = screen.getByText("elsewhere");
  act(() => elsewhere.focus());
};

describe("TimeField", () => {
  it("7:00 – 8:00 AM: click the end hour, type 07 then 30, and it becomes 7:30 AM", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot onCommit={onCommit} />);
    act(() => part("hour").focus());
    type(part("hour"), ["0", "7"]);
    // On to the minutes by itself; 7:00 AM isn't after the start, so it reads as PM for now.
    expect(document.activeElement).toBe(part("minutes"));
    expect(shown()).toBe("7:00 PM");
    expect(onCommit).not.toHaveBeenCalled();
    type(part("minutes"), ["3", "0"]);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(7 * 60 + 30);
    expect(shown()).toBe("7:30 AM");
    expect(screen.queryByRole("alert")).toBeNull();
    // Leaving afterwards doesn't commit it again.
    leave();
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it("a first digit that can't start two finishes the part at once", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot onCommit={onCommit} />);
    act(() => part("hour").focus());
    type(part("hour"), ["9"]);
    expect(document.activeElement).toBe(part("minutes"));
    type(part("minutes"), ["7"]);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(9 * 60 + 7);
  });

  it("1 then 3 is 13:00, said the 12-hour way", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot start={60} onCommit={onCommit} />);
    act(() => part("hour").focus());
    type(part("hour"), ["1"]);
    expect(part("hour").value).toBe("1");
    type(part("hour"), ["3"]);
    leave();
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(13 * 60);
    expect(shown()).toBe("1:00 PM");
  });

  it("20:30 typed with its colon on the 12-hour clock is 8:30 PM", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot onCommit={onCommit} />);
    act(() => part("hour").focus());
    type(part("hour"), ["2"]);
    type(part("minutes"), ["0", ":", "3", "0"]);
    expect(onCommit).toHaveBeenLastCalledWith(20 * 60 + 30);
    expect(shown()).toBe("8:30 PM");
  });

  it("a whole time pasted in is taken as written", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot onCommit={onCommit} />);
    act(() => part("hour").focus());
    fireEvent.change(part("hour"), { target: { value: "14:30" } });
    expect(onCommit).toHaveBeenLastCalledWith(14 * 60 + 30);
    expect(shown()).toBe("2:30 PM");
  });

  it("a time that isn't valid is put back when you leave, and says why", () => {
    const onCommit = vi.fn();
    const onProblem = vi.fn();
    // A slot that starts ten minutes before midnight: no 9 o'clock can end it.
    render(<EndOfSlot start={DAY - 10} initial={DAY} onCommit={onCommit} onProblem={onProblem} />);
    act(() => part("hour").focus());
    type(part("hour"), ["9"]);
    expect(screen.getByRole("alert").textContent).toBe("The end has to be after the start (11:50 PM).");
    leave();
    expect(onCommit).not.toHaveBeenCalled();
    expect(onProblem).toHaveBeenCalledWith("The end has to be after the start (11:50 PM).");
    expect(shown()).toBe("12:00 AM");
  });

  it("Esc puts it back without changing anything", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot onCommit={onCommit} />);
    act(() => part("hour").focus());
    type(part("hour"), ["1", "1"]);
    type(part("minutes"), ["Escape"]);
    leave();
    expect(onCommit).not.toHaveBeenCalled();
    expect(shown()).toBe("8:00 AM");
  });

  it("AM/PM flips with a click, and A or P", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot onCommit={onCommit} />);
    fireEvent.click(part("AM"));
    expect(onCommit).toHaveBeenLastCalledWith(20 * 60);
    expect(shown()).toBe("8:00 PM");
    type(part("PM"), ["a"]);
    expect(onCommit).toHaveBeenLastCalledWith(8 * 60);
  });

  it("an end of 12:00 AM is the end of the day", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot start={23 * 60} initial={23 * 60 + 30} onCommit={onCommit} />);
    act(() => part("hour").focus());
    type(part("hour"), ["1", "2"]);
    type(part("minutes"), ["0", "0"]);
    // Noon is before 11 PM, so the 12 typed can only be midnight.
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(DAY);
  });

  it("arrow keys step a part, and Enter commits", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot onCommit={onCommit} />);
    act(() => part("minutes").focus());
    type(part("minutes"), ["ArrowUp", "ArrowUp"]);
    expect(part("minutes").value).toBe("02");
    type(part("minutes"), ["Enter"]);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(8 * 60 + 2);
  });

  it("a change the schedule refuses is put back, with the reason", () => {
    const onProblem = vi.fn();
    render(<EndOfSlot refuse="“Standup” is in the way." onProblem={onProblem} />);
    act(() => part("minutes").focus());
    type(part("minutes"), ["4", "5"]);
    expect(onProblem).toHaveBeenCalledWith("“Standup” is in the way.");
    expect(shown()).toBe("8:00 AM");
  });

  it("digits that arrive together (paste, dictation) fill the parts in order", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot onCommit={onCommit} />);
    act(() => part("minutes").focus());
    fireEvent.change(part("minutes"), { target: { value: "30" } });
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(8 * 60 + 30);
    act(() => part("hour").focus());
    fireEvent.change(part("hour"), { target: { value: "0945" } });
    expect(onCommit).toHaveBeenLastCalledWith(9 * 60 + 45);
  });

  it("an hour without AM or PM: 7 to 11 is morning, 12 to 6 afternoon", () => {
    for (const [keys, hour] of [[["9"], 9], [["1", "1"], 11], [["7"], 7], [["6"], 18], [["1", "2"], 12], [["2"], 14]]) {
      const onCommit = vi.fn();
      // The value is late in the evening, which must not pull a 9 to 9 PM.
      const { unmount } = render(<EndOfSlot start={0} initial={22 * 60} onCommit={onCommit} />);
      act(() => part("hour").focus());
      type(part("hour"), keys);
      leave();
      expect(onCommit).toHaveBeenLastCalledWith(hour * 60);
      unmount();
    }
  });

  it("an end is always after its start", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot start={20 * 60} after={20 * 60} initial={21 * 60} onCommit={onCommit} />);
    act(() => part("hour").focus());
    type(part("hour"), ["9", "Enter"]);
    expect(onCommit).not.toHaveBeenCalled(); // already 9 PM
    act(() => part("hour").focus());
    type(part("hour"), ["1", "1", "Enter"]);
    expect(onCommit).toHaveBeenLastCalledWith(23 * 60);
    expect(shown()).toBe("11:00 PM");
  });

  it("the half of the day is worked out again as the minutes come", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot after={7 * 60} onCommit={onCommit} />);
    act(() => part("hour").focus());
    type(part("hour"), ["7"]);
    expect(shown()).toBe("7:00 PM"); // 7:00 AM would not be after 7:00 AM
    type(part("minutes"), ["3", "0"]);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(7 * 60 + 30);
    expect(shown()).toBe("7:30 AM");
  });

  it("a phone keyboard that doesn't report keys still types", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot onCommit={onCommit} />);
    act(() => part("minutes").focus());
    fireEvent.change(part("minutes"), { target: { value: "1" } });
    fireEvent.change(part("minutes"), { target: { value: "15" } });
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(8 * 60 + 15);
  });
});

describe("a time that can be on the next day", () => {
  function Late({ onCommit }) {
    const [value, setValue] = useState(23 * 60);
    const start = 20 * 60;
    return (
      <TimeField
        end
        after={start}
        value={value}
        label="End"
        resolve={(parts) => nearestTime(parts, value)}
        validate={(m) => (m <= start ? "too early" : null)}
        onCommit={(m) => { onCommit(m); setValue(m); return null; }}
      />
    );
  }

  it("1 typed over 11 PM is 1 AM the next day, and 11 over that is back on the first", () => {
    const onCommit = vi.fn();
    render(<Late onCommit={onCommit} />);
    act(() => part("hour").focus());
    type(part("hour"), ["1", "Enter"]);
    expect(onCommit).toHaveBeenLastCalledWith(DAY + 60);
    expect(shown()).toBe("1:00 AM");
    act(() => part("hour").focus());
    type(part("hour"), ["1", "1", "Enter"]);
    expect(onCommit).toHaveBeenLastCalledWith(23 * 60);
    expect(shown()).toBe("11:00 PM");
  });
});

describe("with the 24-hour clock", () => {
  beforeEach(() => window.localStorage.setItem("pref:clock", "24"));
  afterEach(() => window.localStorage.removeItem("pref:clock"));

  it("shows 0 to 23 with no AM or PM, and takes 14:30", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot onCommit={onCommit} />);
    expect(part("hour").value).toBe("08");
    expect(screen.queryByLabelText(/^End, (AM|PM)/)).toBeNull();
    act(() => part("hour").focus());
    type(part("hour"), ["1", "4"]);
    type(part("minutes"), ["3", "0"]);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(14 * 60 + 30);
    expect(part("hour").value).toBe("14");
  });

  it("2 then a 4 is 2 o'clock and a minute, and 00 ends the day", () => {
    const onCommit = vi.fn();
    render(<EndOfSlot start={60} initial={23 * 60} onCommit={onCommit} />);
    act(() => part("hour").focus());
    type(part("hour"), ["2", "4"]);
    type(part("minutes"), ["5"]);
    expect(onCommit).toHaveBeenLastCalledWith(2 * 60 + 45);
    act(() => part("hour").focus());
    type(part("hour"), ["0", "0"]);
    type(part("minutes"), ["0", "0"]);
    expect(onCommit).toHaveBeenLastCalledWith(DAY);
  });
});
