import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Link2, Settings } from "lucide-react";
import { Button, IconButton } from "./Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  Drawer,
  DrawerContent,
  DrawerTitle,
} from "./Dialog";
import { TextAreaField, TextField } from "./Field";
import { SelectField } from "./Select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./Tabs";

describe("Button", () => {
  it("announces and disables its loading state", () => {
    render(
      <Button loading loadingLabel="Đang lưu">
        Lưu
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Đang lưu" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  it("renders an accessible icon-only action without hiding its icon", () => {
    render(
      <IconButton label="Mở cấu hình">
        <Settings data-testid="settings-icon" />
      </IconButton>,
    );

    const button = screen.getByRole("button", { name: "Mở cấu hình" });
    expect(button).toBeVisible();
    expect(button).not.toHaveAttribute("aria-label");
    expect(button).toHaveTextContent("Mở cấu hình");
    expect(screen.getByTestId("settings-icon")).toBeVisible();
  });
});

describe("TextField", () => {
  it("connects label, hint and validation error", () => {
    render(
      <TextField
        error="Tên không hợp lệ"
        hint="Tối đa 120 ký tự"
        label="Tên lớp"
      />,
    );

    const input = screen.getByLabelText("Tên lớp");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(
      "Tối đa 120 ký tự Tên không hợp lệ",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Tên không hợp lệ");
  });

  // FIELD-PILL-01: plain <input>, <select> and <textarea> elements of the web
  // app take the look of the shared fields from this one class.
  it("draws single-line and multi-line fields with the shared field class", () => {
    render(
      <>
        <TextField label="Tên lớp" />
        <TextAreaField label="Mô tả" />
      </>,
    );

    expect(screen.getByLabelText("Tên lớp")).toHaveClass("th-field__control");
    expect(screen.getByLabelText("Mô tả")).toHaveClass(
      "th-field__control",
      "th-field__textarea",
    );
  });
});

describe("SelectField", () => {
  it("connects its trigger to hint and validation error", () => {
    render(
      <SelectField
        ariaLabel="Vai trò"
        error="Hãy chọn vai trò"
        hint="Quyền có thể thay đổi sau"
        label="Vai trò"
        options={[{ label: "Giáo viên", value: "teacher" }]}
      />,
    );

    const trigger = screen.getByRole("combobox", { name: "Vai trò" });
    expect(trigger).toHaveAttribute("aria-invalid", "true");
    expect(trigger).toHaveAccessibleDescription(
      "Quyền có thể thay đổi sau Hãy chọn vai trò",
    );
  });
});

describe("Dialog", () => {
  it("moves focus into the dialog and closes with Escape", async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger asChild>
          <button type="button">Mở cấu hình</button>
        </DialogTrigger>
        <DialogContent>
          <DialogTitle>Cấu hình lớp học</DialogTitle>
          <DialogDescription>Thay đổi cài đặt phòng.</DialogDescription>
          <button type="button">Lưu</button>
        </DialogContent>
      </Dialog>,
    );

    await user.click(screen.getByRole("button", { name: "Mở cấu hình" }));
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(screen.getByRole("button", { name: "Đóng" })).toBeVisible();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mở cấu hình" })).toHaveFocus();
  });

  it("draws the icon above the title as decoration and stacks a card", () => {
    render(
      <Dialog open>
        <DialogContent icon={<Link2 data-testid="link-icon" />} size="lg">
          <DialogTitle>Tạo liên kết</DialogTitle>
          <DialogDescription>Liên kết chỉ hiện một lần.</DialogDescription>
        </DialogContent>
      </Dialog>,
    );

    const dialog = screen.getByRole("dialog", { name: "Tạo liên kết" });
    expect(dialog).toHaveAccessibleDescription("Liên kết chỉ hiện một lần.");
    expect(dialog).toHaveClass(
      "th-dialog-content--card",
      "th-dialog-content--lg",
    );
    const badge = screen.getByTestId("link-icon").parentElement;
    expect(badge).toHaveAttribute("aria-hidden", "true");
    expect(badge).toBe(dialog.firstElementChild);
  });

  it("leaves a dialog without an icon to its own layout", () => {
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Trình xem</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    const dialog = screen.getByRole("dialog", { name: "Trình xem" });
    expect(dialog).not.toHaveClass("th-dialog-content--card");
    expect(dialog.querySelector(".th-dialog-icon")).toBeNull();
  });

  it("gives a drawer the same icon", () => {
    render(
      <Drawer open>
        <DrawerContent aria-describedby={undefined} icon={<Settings />}>
          <DrawerTitle>Tùy chọn</DrawerTitle>
        </DrawerContent>
      </Drawer>,
    );

    const drawer = screen.getByRole("dialog", { name: "Tùy chọn" });
    expect(drawer).toHaveClass(
      "th-drawer-content--right",
      "th-dialog-content--card",
    );
    expect(drawer.querySelector(".th-dialog-icon")).not.toBeNull();
  });
});

describe("Tabs", () => {
  it("supports arrow-key navigation", async () => {
    const user = userEvent.setup();
    render(
      <Tabs defaultValue="overview">
        <TabsList aria-label="Nội dung lớp học">
          <TabsTrigger value="overview">Tổng quan</TabsTrigger>
          <TabsTrigger value="members">Thành viên</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">Nội dung tổng quan</TabsContent>
        <TabsContent value="members">Danh sách thành viên</TabsContent>
      </Tabs>,
    );

    const overview = screen.getByRole("tab", { name: "Tổng quan" });
    await user.click(overview);
    await user.keyboard("{ArrowRight}");

    expect(screen.getByRole("tab", { name: "Thành viên" })).toHaveFocus();
    expect(screen.getByText("Danh sách thành viên")).toBeVisible();
  });
});
