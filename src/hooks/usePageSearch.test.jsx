import React from "react";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { usePageSearch } from "./usePageSearch";

it("keeps the words in the address beside what was there, and takes them out again", () => {
  const { result } = renderHook(() => ({ page: usePageSearch(), at: useLocation() }), {
    wrapper: ({ children }) => <MemoryRouter initialEntries={["/Active?tag=work&q=milk"]}>{children}</MemoryRouter>,
  });
  expect(result.current.page[0]).toBe("milk");
  act(() => result.current.page[1]("bread"));
  expect(result.current.page[0]).toBe("bread");
  expect(result.current.at.search).toBe("?tag=work&q=bread");
  act(() => result.current.page[1](""));
  expect(result.current.at.search).toBe("?tag=work");
});
