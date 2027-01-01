import {
  DEFAULT_NAV_ORDER,
  navRouteFor,
  placePath,
  readStartSettings,
  sanitizeNavOrder,
  sanitizeNavRoute,
  saveStartSettings,
  startPath,
  tagsPath,
  tasksPath,
  HIDEABLE_VIEWS,
  isGoToShown,
  isPlaceShown,
  readHiddenViews,
  sanitizeHiddenViews,
  gettingAround,
  saveGettingAround,
  saveHiddenViews,
  shownPlaces,
  shownTaskViews,
  startPlace,
  tagsShown,
  rememberTasksView,
} from "./navigation";

describe("navigation helpers", () => {
  it("opens on Home for someone who never chose a page, and keeps a choice", () => {
    expect(sanitizeNavRoute("/Today")).toBe("/Today");
    expect(sanitizeNavRoute("/Home")).toBe("/Home");
    expect(sanitizeNavRoute(null)).toBe("/Home");
    expect(sanitizeNavRoute("/NotARealRoute")).toBe("/Home");
  });

  it("still opens on the board or Completed for someone who chose it", () => {
    expect(sanitizeNavRoute("/Groupings")).toBe("/Groupings");
    expect(sanitizeNavRoute("/Completed")).toBe("/Completed");
  });

  it("dedupes valid routes and puts back what is missing", () => {
    // An order saved when the board and Completed were places of their
    // own heals itself: they drop out, and anything missing comes back.
    expect(sanitizeNavOrder(["/Completed", "/Notes", "/Notes", "/Today", "/Groupings", "/Bogus"])).toEqual([
      "/Home",
      "/Notes",
      "/Today",
      "/Calendar",
      "/Active",
    ]);
  });

  it("adds Home to the top of an order saved before Home existed, once", () => {
    const before = ["/Calendar", "/Today", "/Active", "/Notes"];
    expect(sanitizeNavOrder(before)).toEqual(["/Home", ...before]);
    // Someone who has since moved Home keeps it where they put it.
    const moved = ["/Calendar", "/Today", "/Home", "/Active", "/Notes"];
    expect(sanitizeNavOrder(moved)).toEqual(moved);
  });

  it("puts a missing place back after the one it follows by default", () => {
    expect(sanitizeNavOrder(["/Notes", "/Home", "/Today", "/Active"])).toEqual(["/Notes", "/Home", "/Today", "/Calendar", "/Active"]);
  });

  it("lights up Tasks for the board and Completed", () => {
    expect(navRouteFor("/Groupings")).toBe("/Active");
    expect(navRouteFor("/Completed")).toBe("/Active");
    expect(navRouteFor("/Active")).toBe("/Active");
    expect(navRouteFor("/Calendar")).toBe("/Calendar");
  });

  it("returns the full default order when storage is empty or invalid", () => {
    expect(sanitizeNavOrder(undefined)).toEqual(DEFAULT_NAV_ORDER);
    expect(sanitizeNavOrder(null)).toEqual(DEFAULT_NAV_ORDER);
  });
});

describe("how the app and Tasks open", () => {
  beforeEach(() => { window.localStorage.clear(); saveGettingAround("links"); });

  it("opens on Home with Tasks as the list for someone who chose nothing", () => {
    expect(readStartSettings()).toEqual({ start: "/Home", tasksView: "list" });
    expect(startPath()).toBe("/Home");
    expect(tasksPath()).toBe("/Active");
    expect(tagsPath()).toBe("/Active");
  });

  it("sends the Tasks link to the chosen view, and leaves other places alone", () => {
    saveStartSettings({ tasksView: "board" });
    expect(placePath("/Active")).toBe("/Groupings");
    expect(placePath("/Calendar")).toBe("/Calendar");
    expect(startPath()).toBe("/Home");
    saveStartSettings({ tasksView: "completed" });
    expect(placePath("/Active")).toBe("/Completed");
  });

  it("opens the app in Tasks' chosen view when Tasks is the start page", () => {
    saveStartSettings({ start: "/Active", tasksView: "board" });
    expect(startPath()).toBe("/Groupings");
  });

  it("leads a tag to the board for someone who opens Tasks as the board, never to Completed", () => {
    saveStartSettings({ tasksView: "board" });
    expect(tagsPath()).toBe("/Groupings");
    saveStartSettings({ tasksView: "completed" });
    expect(tagsPath()).toBe("/Active");
  });

  it("reads an old start page of the board as Tasks opening as the board", () => {
    window.localStorage.setItem("defaultNav", "/Groupings");
    expect(readStartSettings()).toEqual({ start: "/Active", tasksView: "board" });
    expect(startPath()).toBe("/Groupings");
    // Changing the start page keeps the view it implied, and tidies the old value.
    saveStartSettings({ start: "/Today" });
    expect(window.localStorage.getItem("defaultNav")).toBe("/Today");
    expect(readStartSettings()).toEqual({ start: "/Today", tasksView: "board" });
  });

  it("lets a view chosen since win over the old start page", () => {
    window.localStorage.setItem("defaultNav", "/Completed");
    window.localStorage.setItem("defaultTasksView", "list");
    expect(readStartSettings()).toEqual({ start: "/Active", tasksView: "list" });
  });

  it("ignores a view it does not know, and tells the navigation about a change", () => {
    window.localStorage.setItem("defaultTasksView", "kanban");
    expect(tasksPath()).toBe("/Active");
    let told = 0;
    const heard = () => { told += 1; };
    window.addEventListener("navOrderChanged", heard);
    saveStartSettings({ tasksView: "board" });
    window.removeEventListener("navOrderChanged", heard);
    expect(told).toBe(1);
  });
});

describe("getting around by the mountain", () => {
  beforeEach(() => window.localStorage.clear());

  it("is how it is until someone says otherwise, and where the app opens", () => {
    expect(gettingAround()).toBe("mountain");
    expect(startPath()).toBe("/Mountain");
    expect(isGoToShown("/Mountain")).toBe(true);
    // Every page off, even: it is not one of the ones that can be.
    saveHiddenViews(["/Home"]);
    expect(startPath()).toBe("/Mountain");
  });

  it("keeps a start page chosen before there was a mountain", () => {
    saveStartSettings({ start: "/Today" });
    expect(startPath()).toBe("/Today");
  });

  it("goes back to Home for someone who has the links instead, and says so to the navigation", () => {
    let told = 0;
    const hear = () => { told += 1; };
    window.addEventListener("navOrderChanged", hear);
    saveStartSettings({ start: "/Mountain" });
    told = 0;
    saveGettingAround("links");
    window.removeEventListener("navOrderChanged", hear);
    expect(told).toBe(1);
    expect(gettingAround()).toBe("links");
    expect(startPath()).toBe("/Home");
    saveGettingAround("mountain");
    expect(startPath()).toBe("/Mountain");
  });
});

describe("turning pages off", () => {
  beforeEach(() => { window.localStorage.clear(); saveGettingAround("links"); });
  const off = (...paths: string[]) => saveHiddenViews(paths);

  it("has everything on until something is turned off", () => {
    expect(readHiddenViews()).toEqual([]);
    expect(shownPlaces()).toEqual(DEFAULT_NAV_ORDER);
    expect(shownTaskViews().map((view) => view.path)).toEqual(["/Active", "/Groupings", "/Completed"]);
  });

  it("takes a place out of the navigation, keeping the person's order", () => {
    window.localStorage.setItem("navOrder", JSON.stringify(["/Notes", "/Home", "/Today", "/Calendar", "/Active"]));
    off("/Home");
    expect(shownPlaces()).toEqual(["/Notes", "/Today", "/Calendar", "/Active"]);
    expect(isPlaceShown("/Home")).toBe(false);
    expect(isGoToShown("/Home")).toBe(false);
    // Pages that can't be turned off are always offered.
    expect(isGoToShown("/Settings")).toBe(true);
    expect(isGoToShown("/RecentlyDeleted")).toBe(true);
  });

  it("opens on the next place when the start page is turned off — Home, for someone who never chose", () => {
    off("/Home");
    expect(startPlace()).toBe("/Today");
    expect(startPath()).toBe("/Today");
    // A chosen start page that is still on is kept.
    saveStartSettings({ start: "/Notes" });
    expect(startPath()).toBe("/Notes");
    off("/Home", "/Notes");
    expect(startPath()).toBe("/Today");
    // Turning it back on brings the choice back.
    off("/Home");
    expect(startPath()).toBe("/Notes");
  });

  it("keeps Tasks while any of its views is on, leading to the first one that is", () => {
    off("/Active");
    expect(isPlaceShown("/Active")).toBe(true);
    expect(tasksPath()).toBe("/Groupings");
    off("/Active", "/Groupings");
    expect(tasksPath()).toBe("/Completed");
    expect(shownPlaces()).toContain("/Active");
    off("/Active", "/Groupings", "/Completed");
    expect(isPlaceShown("/Active")).toBe(false);
    expect(isGoToShown("/Active")).toBe(false);
    expect(shownPlaces()).not.toContain("/Active");
  });

  it("follows Tasks' chosen view while it is on, and steps past it when it is off", () => {
    saveStartSettings({ start: "/Active", tasksView: "board" });
    expect(startPath()).toBe("/Groupings");
    off("/Groupings");
    expect(tasksPath()).toBe("/Active");
    expect(startPath()).toBe("/Active");
  });

  it("sends tags to whichever of the list and the board is on, and drops them with both off", () => {
    off("/Active");
    expect(tagsPath()).toBe("/Groupings");
    expect(tagsShown()).toBe(true);
    saveStartSettings({ tasksView: "board" });
    off("/Groupings");
    expect(tagsPath()).toBe("/Active");
    off("/Active", "/Groupings");
    expect(tagsShown()).toBe(false);
  });

  it("never lets everything be turned off", () => {
    off("/Today");
    expect(saveHiddenViews([...HIDEABLE_VIEWS])).toEqual(["/Today"]);
    expect(readHiddenViews()).toEqual(["/Today"]);
    // A stored list that hides everything (hand-edited) hides nothing.
    window.localStorage.setItem("hiddenViews", JSON.stringify(HIDEABLE_VIEWS));
    expect(readHiddenViews()).toEqual([]);
    // Everything but one is fine.
    const allButNotes = HIDEABLE_VIEWS.filter((path) => path !== "/Notes");
    off(...allButNotes);
    expect(shownPlaces()).toEqual(["/Notes"]);
    expect(startPath()).toBe("/Notes");
  });

  it("ignores pages it doesn't know, repeats and junk", () => {
    expect(sanitizeHiddenViews(["/Today", "/Today", "/Settings", "/Bogus", 4])).toEqual(["/Today"]);
    expect(sanitizeHiddenViews("nope")).toEqual([]);
    window.localStorage.setItem("hiddenViews", "{not json");
    expect(readHiddenViews()).toEqual([]);
  });

  it("tells the navigation about a change", () => {
    let told = 0;
    const heard = () => { told += 1; };
    window.addEventListener("navOrderChanged", heard);
    off("/Calendar");
    window.removeEventListener("navOrderChanged", heard);
    expect(told).toBe(1);
  });
});

describe("Tasks leads back to the view last used", () => {
  beforeEach(() => window.localStorage.clear());

  it("keeps the list or the board, not Completed", () => {
    expect(tasksPath()).toBe("/Active");
    rememberTasksView("/Groupings");
    rememberTasksView("/Completed");
    rememberTasksView("/Today");
    expect(tasksPath()).toBe("/Groupings");
    rememberTasksView("/Active");
    expect(tasksPath()).toBe("/Active");
  });

  it("gives way to a view chosen in Settings, and to one turned off", () => {
    rememberTasksView("/Groupings");
    saveStartSettings({ tasksView: "list" });
    expect(tasksPath()).toBe("/Active");
    rememberTasksView("/Groupings");
    saveHiddenViews(["/Groupings"]);
    expect(tasksPath()).toBe("/Active");
  });
});
