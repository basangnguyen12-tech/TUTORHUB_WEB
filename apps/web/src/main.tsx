import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@tutorhub/design-tokens/fonts.css";
import "@tutorhub/design-tokens/tokens.css";
import "@tutorhub/ui/styles.css";
import "./styles.css";
import { App } from "./App";
import { primePublicAvailabilityPollToken } from "./app/publicAvailabilityPollToken";

// Tự động chuyển hướng tên miền phụ mặc định của Cloudflare Pages (*.tutorhub-web.pages.dev)
// về tên miền chính thức https://tutorhub.vn để khớp ranh giới Origin & WebAuthn Passkey rpId.
const CANONICAL_WEB_ORIGIN = "https://tutorhub.vn";
const PAGES_DEV_HOST = "tutorhub-web.pages.dev";

if (
  window.location.hostname === PAGES_DEV_HOST ||
  window.location.hostname.endsWith(`.${PAGES_DEV_HOST}`)
) {
  window.location.replace(
    `${CANONICAL_WEB_ORIGIN}${window.location.pathname}${window.location.search}${window.location.hash}`,
  );
} else {
  // Xóa mã capability trên URL fragment trước khi React khởi tạo bất kỳ truy vấn nào.
  primePublicAvailabilityPollToken();

  const root = document.getElementById("root");

  if (!root) {
    throw new Error("Không tìm thấy phần tử #root.");
  }

  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
