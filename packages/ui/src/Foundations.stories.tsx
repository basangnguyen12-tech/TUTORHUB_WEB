import type { Meta, StoryObj } from "@storybook/react-vite";
import "./stories.css";

const meta = {
  title: "Foundations/Semantic tokens",
  parameters: { layout: "padded" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const colors = [
  ["Canvas", "--color-canvas"],
  ["Surface", "--color-surface"],
  ["Subtle surface", "--color-surface-subtle"],
  ["Accent", "--color-accent"],
  ["Accent soft", "--color-accent-soft"],
  ["Success", "--color-success-soft"],
  ["Warning", "--color-warning-soft"],
  ["Danger", "--color-danger-soft"],
  ["Info", "--color-info-soft"],
] as const;

export const ColorSystem: Story = {
  render: () => (
    <div className="story-token-grid">
      {colors.map(([label, token]) => (
        <div
          className="story-token"
          key={token}
          style={{ background: `var(${token})` }}
        >
          <strong>{label}</strong>
          <small>{token}</small>
        </div>
      ))}
    </div>
  ),
};

const weights = [
  ["Regular 400", "--font-weight-regular"],
  ["Medium 500", "--font-weight-medium"],
  ["Semibold 600", "--font-weight-semibold"],
  ["Bold 700", "--font-weight-bold"],
] as const;

export const Typography: Story = {
  render: () => (
    <div className="story-stack">
      <h1 style={{ fontSize: "var(--font-size-3xl)", margin: 0 }}>
        Lớp học trực tuyến TutorHub
      </h1>
      <h2 style={{ fontSize: "var(--font-size-2xl)", margin: 0 }}>
        Thiết kế rõ ràng cho giáo viên và học sinh
      </h2>
      <p style={{ color: "var(--color-text-muted)", margin: 0 }}>
        Hệ typography dùng Inter Variable tự host (SIL OFL 1.1) giống nhau trên
        mọi hệ điều hành, kèm font dự phòng Inter Variable Fallback căn chỉnh
        metric và thang độ đậm 400 / 500 / 600 / 700 qua token.
      </p>
      {weights.map(([label, token]) => (
        <p key={token} style={{ fontWeight: `var(${token})`, margin: 0 }}>
          {label} · {token} · Phòng học trực tuyến
        </p>
      ))}
      <p style={{ fontVariantNumeric: "tabular-nums", margin: 0 }}>
        tabular-nums: 08:00 · 11:11 · 20:45
      </p>
      <code style={{ fontFamily: "var(--font-family-mono)" }}>
        classroom.join(sessionId)
      </code>
    </div>
  ),
};
