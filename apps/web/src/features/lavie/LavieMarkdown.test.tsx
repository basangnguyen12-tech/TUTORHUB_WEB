import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { I18nProvider } from "../../app/i18n";
import { LavieMarkdown } from "./LavieMarkdown";

function renderMarkdown(text: string, streaming = false) {
  return render(
    <I18nProvider initialLanguage="vi">
      <LavieMarkdown streaming={streaming} text={text} />
    </I18nProvider>,
  );
}

describe("LavieMarkdown", () => {
  afterEach(cleanup);

  it("renders headings one level down, lists, quotes and emphasis", () => {
    const { container } = renderMarkdown(
      "# Bài 1\n\n- **đậm** và *nghiêng*\n- ~~bỏ~~\n\n1. một\n2. hai\n\n> trích dẫn\n\n---",
    );
    expect(
      screen.getByRole("heading", { level: 3, name: "Bài 1" }),
    ).toBeVisible();
    expect(container.querySelector("strong")).toHaveTextContent("đậm");
    expect(container.querySelector("em")).toHaveTextContent("nghiêng");
    expect(container.querySelector("del")).toHaveTextContent("bỏ");
    expect(container.querySelector("ol")).not.toBeNull();
    expect(container.querySelector("blockquote")).toHaveTextContent(
      "trích dẫn",
    );
    expect(container.querySelector("hr")).not.toBeNull();
  });

  it("wraps tables in a focusable horizontal scroll region", () => {
    renderMarkdown("| x | y |\n| - | - |\n| 1 | 2 |");
    const region = screen.getByRole("region", { name: "Bảng" });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(within(region).getByRole("table")).toBeInTheDocument();
    expect(within(region).getAllByRole("cell")).toHaveLength(2);
  });

  it("shows code fences with ChatCodeBlock, also while the fence is open", () => {
    const { container, rerender } = renderMarkdown(
      "Mã:\n\n```python\nprint('**không đậm**')",
      true,
    );
    const code = container.querySelector("figure.chat-code");
    expect(code).not.toBeNull();
    expect(code).toHaveTextContent("print('**không đậm**')");
    expect(container.querySelector("strong")).toBeNull();
    rerender(
      <I18nProvider initialLanguage="vi">
        <LavieMarkdown text={"Mã:\n\n```python\nprint(1)\n```\n\nXong."} />
      </I18nProvider>,
    );
    expect(container.querySelector("figure.chat-code")).toHaveTextContent(
      "print(1)",
    );
  });

  it("closes open emphasis while streaming", () => {
    const { container } = renderMarkdown("Đây là **quan trọng", true);
    expect(container.querySelector("strong")).toHaveTextContent("quan trọng");
    expect(container).not.toHaveTextContent("**");
  });

  it("refuses dangerous links and never loads Markdown images", () => {
    const { container } = renderMarkdown(
      "[bấm](javascript:alert(1)) [dữ liệu](data:text/html,x) [ok](https://tutorhub.vn/a)\n\n![pixel](https://tracker.example/p.png?q=secret) ![nhúng](data:image/png;base64,AAAA)",
    );
    expect(container.querySelector("img")).toBeNull();
    const links = [...container.querySelectorAll("a")];
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "https://tutorhub.vn/a",
      "https://tracker.example/p.png?q=secret",
    ]);
    for (const link of links) {
      expect(link).toHaveAttribute("rel", "noopener noreferrer nofollow");
      expect(link).toHaveAttribute("target", "_blank");
    }
    expect(screen.getByText("bấm")).toBeInTheDocument();
    expect(screen.getByText("Ảnh: pixel")).toBeInTheDocument();
    expect(screen.getByText("Ảnh: nhúng").closest("a")).toBeNull();
  });

  it("shows raw HTML as text", () => {
    const { container } = renderMarkdown(
      'Chào <img src=x onerror="alert(1)"> bạn\n\n<script>alert(2)</script>',
    );
    expect(container.querySelector("img, script")).toBeNull();
    expect(container).toHaveTextContent('<img src=x onerror="alert(1)">');
    expect(container).toHaveTextContent("<script>alert(2)</script>");
  });

  it("renders math lazily with KaTeX and keeps prices and code as text", async () => {
    const { container } = renderMarkdown(
      "Giá $5 và $10. Code `$x$`.\n\nTa có $x^2$ và \\(y\\).\n\n$$\n\\frac{a}{b}\n$$\n\n\\[z\\]",
    );
    const math = container.querySelectorAll(".lavie-math");
    expect(math).toHaveLength(4);
    expect(container.querySelector("code.lavie-md__code")).toHaveTextContent(
      "$x$",
    );
    expect(container).toHaveTextContent("Giá $5 và $10.");
    await waitFor(() =>
      expect(
        container.querySelectorAll('.lavie-math[data-state="ready"]'),
      ).toHaveLength(4),
    );
    expect(container.querySelector(".katex-mathml math")).not.toBeNull();
    expect(
      container.querySelector('.lavie-math[data-display="true"]'),
    ).not.toBeNull();
  });

  it("keeps the source visible for an unfinished formula", async () => {
    const { container } = renderMarkdown("$$\n\\frac{a}{", true);
    const math = container.querySelector(".lavie-math");
    expect(math).not.toBeNull();
    await waitFor(() => expect(math).toHaveAttribute("data-state", "invalid"));
    expect(container.querySelector(".lavie-math__source")).toBeVisible();
    expect(container.querySelector(".katex-error")).toBeNull();
  });
});
