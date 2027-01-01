import { StrictMode, useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter, useNavigate, useSearchParams } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { forgetBackSteps } from "@/hooks/useBackCloses";

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 120)));
const back = async () => { window.history.back(); await settle(); };
const press = async (name) => { fireEvent.click(screen.getByRole("button", { name, hidden: true })); await settle(); };
const open = () => screen.queryAllByRole("dialog", { hidden: true }).map((d) => d.getAttribute("data-name"));
const where = () => window.location.pathname + window.location.search;

function Page() {
  const navigate = useNavigate();
  const [, setSearch] = useSearchParams();
  const [form, setForm] = useState(false);
  const [sub, setSub] = useState(false);
  const [other, setOther] = useState(false);
  return (
    <>
      <button onClick={() => setForm(true)}>open form</button>
      <Dialog open={form} onOpenChange={setForm}>
        <DialogContent data-name="form" aria-describedby={undefined}>
          <DialogTitle>Form</DialogTitle>
          <button onClick={() => setForm(false)}>close form</button>
          <button onClick={() => setSub(true)}>nest</button>
          <button onClick={() => { setForm(false); setOther(true); }}>swap</button>
          <button onClick={() => { setForm(false); navigate("/there"); }}>go away</button>
          <button onClick={() => { setForm(false); navigate("/there", { replace: true }); }}>replace away</button>
          <button onClick={() => setSearch({ q: "milk" }, { replace: true })}>write address</button>
          <Dialog open={sub} onOpenChange={setSub}>
            <DialogContent data-name="sub" aria-describedby={undefined}><DialogTitle>Sub</DialogTitle></DialogContent>
          </Dialog>
        </DialogContent>
      </Dialog>
      <Dialog open={other} onOpenChange={setOther}>
        <DialogContent data-name="other" aria-describedby={undefined}><DialogTitle>Other</DialogTitle></DialogContent>
      </Dialog>
      <Dialog>
        <DialogTrigger>uncontrolled</DialogTrigger>
        <DialogContent data-name="own" aria-describedby={undefined}><DialogTitle>Own</DialogTitle></DialogContent>
      </Dialog>
    </>
  );
}

async function start() {
  // Two pages, so there is somewhere for a stray Back to go.
  window.history.replaceState({ idx: 0 }, "", "/before");
  window.history.pushState({ idx: 1 }, "", "/here");
  render(<StrictMode><BrowserRouter><Page /></BrowserRouter></StrictMode>);
  await settle();
}

beforeEach(forgetBackSteps);
afterEach(async () => { cleanup(); await settle(); });

describe("Back closes what is open", () => {
  it("closes a dialog and stays on the page", async () => {
    await start();
    await press("open form");
    await back();
    expect(open()).toEqual([]);
    expect(where()).toBe("/here");
    await back();
    expect(where()).toBe("/before");
  });

  it("takes its step out when closed another way", async () => {
    await start();
    await press("open form");
    await press("close form");
    expect(where()).toBe("/here");
    await back();
    expect(where()).toBe("/before");
  });

  it("works for a dialog that holds its own state", async () => {
    await start();
    await press("uncontrolled");
    expect(open()).toEqual(["own"]);
    await back();
    expect(open()).toEqual([]);
    expect(where()).toBe("/here");
  });

  it("closes nested ones one at a time", async () => {
    await start();
    await press("open form");
    await press("nest");
    await back();
    expect(open()).toEqual(["form"]);
    await back();
    expect(open()).toEqual([]);
    expect(where()).toBe("/here");
  });

  it("shares a step between one closing and the next opening", async () => {
    await start();
    await press("open form");
    await press("swap");
    expect(open()).toEqual(["other"]);
    await back();
    expect(open()).toEqual([]);
    await back();
    expect(where()).toBe("/before");
  });

  it("leaves a page gone to from inside, and Back passes over the step", async () => {
    await start();
    await press("open form");
    await press("go away");
    expect(where()).toBe("/there");
    await back();
    await waitFor(() => expect(where()).toBe("/here"));
    await settle();
    await back();
    expect(where()).toBe("/before");
  });

  it("doesn't undo a page written over the step", async () => {
    await start();
    await press("open form");
    await press("replace away");
    expect(where()).toBe("/there");
  });

  it("asks first when the dialog does, and closes the question before it", async () => {
    window.history.replaceState({ idx: 0 }, "", "/here");
    function Careful() {
      const [form, setForm] = useState(true);
      const [sure, setSure] = useState(false);
      return (
        <Dialog open={form} onOpenChange={(next) => (next ? setForm(true) : setSure(true))}>
          <DialogContent data-name="form" aria-describedby={undefined}>
            <DialogTitle>Form</DialogTitle>
            <Dialog open={sure} onOpenChange={setSure}>
              <DialogContent data-name="sure" aria-describedby={undefined}><DialogTitle>Sure?</DialogTitle></DialogContent>
            </Dialog>
          </DialogContent>
        </Dialog>
      );
    }
    render(<Careful />);
    await settle();
    await back();
    expect(open()).toEqual(["form", "sure"]);
    await back();
    expect(open()).toEqual(["form"]);
    expect(where()).toBe("/here");
  });

  it("keeps what was written into the address, however it closes", async () => {
    await start();
    await press("open form");
    await press("write address");
    await press("close form");
    expect(where()).toBe("/here?q=milk");
    await press("open form");
    await back();
    expect(where()).toBe("/here?q=milk");
    expect(open()).toEqual([]);
  });
});
