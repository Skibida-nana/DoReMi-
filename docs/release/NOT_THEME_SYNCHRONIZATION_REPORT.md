# NOT_THEME_SYNCHRONIZATION_REPORT.md — Đồng bộ Theme & Personalization (R19 + IUR)

- **Main Process:** `SystemAppearanceService` (`src/main/services/system-appearance-service.ts`) lắng nghe `nativeTheme.on('updated')` và phát `SYSTEM_APPEARANCE_CHANGED` tới cả `mainWindow` và `miniPlayerWindow`.
- **Renderer:** `App.tsx`, `ui-store.ts`, `theme-presets.ts` giữ nguyên quy tắc kế thừa System / Light / Dark Theme, Accent, Custom Background, Album Artwork Background, Blur, Overlay, Opacity và Glass UI của R19.
- **Settings Migration:** `UpdateService` lưu cấu hình riêng tại `update-settings.json` & `update-recovery.json`, không ghi đè hoặc reset bất kỳ preference cá nhân nào trong `library.db` hoặc `localStorage`.
