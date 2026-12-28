import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../app/i18n";
import { useAppliedSearch, useSearchMode } from "../app/searchMode";
import { SearchField } from "./SearchField";

function Page() {
  const [text, setText] = useState("");
  const { areaProps, fieldProps } = useSearchMode(text, setText);
  return (
    <>
      <div {...areaProps} role="search">
        <SearchField
          {...fieldProps}
          aria-label="Tìm lớp học"
          clearLabel="Xóa từ khóa"
        />
        <a href="#ket-qua">Kết quả</a>
      </div>
      <button type="button">Bên ngoài</button>
    </>
  );
}

describe("SEARCH-FIELD-01 shared search bar", () => {
  afterEach(cleanup);

  function renderPage() {
    render(
      <I18nProvider>
        <Page />
      </I18nProvider>,
    );
    return screen.getByRole("searchbox", { name: "Tìm lớp học" });
  }
  const clear = () => screen.queryByRole("button", { name: "Xóa từ khóa" });
  const active = (field: HTMLElement) =>
    field.closest(".search-field")?.getAttribute("data-active") ?? null;

  it("says the same thing on every page and is quiet until it is used", () => {
    const field = renderPage();
    expect(field).toHaveAttribute("placeholder", "Tìm kiếm");
    expect(field).toHaveAttribute("autocomplete", "off");
    expect(clear()).toBeNull();
    expect(active(field)).toBeNull();
  });

  it("shows ✕ from focus, even while empty, until the focus leaves the area", () => {
    const field = renderPage();
    act(() => field.focus());
    expect(clear()).not.toBeNull();
    expect(active(field)).toBe("true");

    // Results next to the field still belong to the search.
    act(() => screen.getByRole("link", { name: "Kết quả" }).focus());
    expect(clear()).not.toBeNull();

    act(() => screen.getByRole("button", { name: "Bên ngoài" }).focus());
    expect(clear()).toBeNull();
    expect(active(field)).toBeNull();
  });

  it("keeps ✕ beside text that was left in the field", () => {
    const field = renderPage();
    act(() => field.focus());
    fireEvent.change(field, { target: { value: "toán" } });
    act(() => field.blur());
    expect(field).toHaveValue("toán");
    expect(clear()).not.toBeNull();
  });

  it.each([
    ["✕", () => fireEvent.click(clear() as HTMLElement)],
    [
      "Escape",
      () =>
        fireEvent.keyDown(document.activeElement as Element, { key: "Escape" }),
    ],
  ])(
    "clears and leaves search mode with %s but keeps the focus",
    (_, leave) => {
      const field = renderPage();
      act(() => field.focus());
      fireEvent.change(field, { target: { value: "toán" } });
      leave();
      expect(field).toHaveValue("");
      expect(field).toHaveFocus();
      expect(clear()).toBeNull();

      // Typing again is a new search.
      fireEvent.change(field, { target: { value: "lí" } });
      expect(clear()).not.toBeNull();
    },
  );

  it("leaves Escape to the page when there is no search to leave", () => {
    const field = renderPage();
    expect(fireEvent.keyDown(field, { key: "Escape" })).toBe(true);
    act(() => field.focus());
    expect(fireEvent.keyDown(field, { key: "Escape" })).toBe(false);
  });
});

function ServerSearch({
  applied,
  onApply,
}: {
  applied: string;
  onApply: (search: string) => void;
}) {
  const { applyNow, setText, text } = useAppliedSearch(applied, onApply);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        applyNow();
      }}
    >
      <input
        aria-label="Tìm"
        onChange={(event) => setText(event.target.value)}
        value={text}
      />
    </form>
  );
}

describe("SEARCH-FIELD-01 search the server answers", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  function renderSearch(applied = "") {
    const onApply = vi.fn();
    const view = render(<ServerSearch applied={applied} onApply={onApply} />);
    const field = screen.getByRole("textbox", { name: "Tìm" });
    return {
      field,
      onApply,
      /** What the page searches by now, whoever changed it. */
      pageSearches: (search: string) =>
        view.rerender(<ServerSearch applied={search} onApply={onApply} />),
      type: (value: string) => fireEvent.change(field, { target: { value } }),
    };
  }
  const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it("asks once, after a pause in typing", () => {
    const { field, onApply, type } = renderSearch();
    type("t");
    pass(200);
    type("toán ");
    pass(299);
    expect(onApply).not.toHaveBeenCalled();
    pass(1);
    expect(onApply.mock.calls).toEqual([["toán"]]);
    // The space at the end is not a new search, and is not taken away.
    pass(1000);
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(field).toHaveValue("toán ");
  });

  it("does not wait on Enter, or once the field is empty", () => {
    const { field, onApply, pageSearches, type } = renderSearch();
    type("toán");
    fireEvent.submit(field);
    expect(onApply.mock.calls).toEqual([["toán"]]);
    pass(1000);
    expect(onApply).toHaveBeenCalledTimes(1);
    pageSearches("toán");
    type("");
    pass(0);
    expect(onApply.mock.calls).toEqual([["toán"], [""]]);
  });

  it("keeps what was typed while the page was still catching up", () => {
    const { field, onApply, pageSearches, type } = renderSearch();
    type("toán");
    pass(300);
    type("toán 12");
    pageSearches("toán");
    expect(field).toHaveValue("toán 12");
    pass(300);
    expect(onApply.mock.calls).toEqual([["toán"], ["toán 12"]]);
    pageSearches("toán 12");
    expect(field).toHaveValue("toán 12");
  });

  it("follows a search that something else changed", () => {
    const { field, onApply, pageSearches, type } = renderSearch("lí");
    expect(field).toHaveValue("lí");
    type("toán");
    pass(300);
    pageSearches("toán");
    pageSearches("");
    expect(field).toHaveValue("");
    pageSearches("toán");
    expect(field).toHaveValue("toán");
    pass(1000);
    expect(onApply).toHaveBeenCalledTimes(1);
  });
});
