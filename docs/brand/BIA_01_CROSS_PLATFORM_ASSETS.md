# BIA-01.7 — Cross-Platform Brand Assets (`NỐT`)

**Unified Root:** `assets/branding/`  
**Manifest:** [`assets/branding/documentation/brand-manifest.json`](../../assets/branding/documentation/brand-manifest.json)  
**Generator:** `scripts/generate-cross-platform-brand-assets.cjs` (derived from `build/brand/*.svg` official Editorial Signature masters)

## Platform Coverage

| Platform | Directory | Assets Prepared | Notes / Guidelines |
|---|---|---|---|
| **Master** | `assets/branding/master/` | 16 official SVGs + 1024×1024 transparent, dark, light, mono-dark, mono-light PNGs | Single source of truth (`n.` / `nốt.`) |
| **Windows** | `assets/branding/windows/` & `assets/branding/tray/` | `icon.ico` (10-res: 16..256), `icon-{16..256}.png`, `icon-light-256.png`, `tray.ico` (5-res: 16..48), `tray-{16..48}.png` | Synced with `build/icon.ico` and `build/tray.ico` |
| **Web** | `assets/branding/web/` & `src/renderer/public/` | `favicon.svg`, `favicon.ico` (16, 32, 48), `favicon-{16,32,48}.png`, `apple-touch-icon.png` (180×180), `icon-192.png`, `icon-512.png`, `icon-512-maskable.png` | Ready for PWA & Vite web preview |
| **Android Phone & Tablet** | `assets/branding/android/phone/` | `ic_launcher_foreground.{svg,png}` (432×432, 78% safe-zone scale), `ic_launcher_background.{svg,png}` (432×432 `#17191D`), `ic_launcher_monochrome.{svg,png}` (432×432), `ic_launcher_512.png`, `mipmap-{mdpi..xxxhdpi}/ic_launcher.png` | Adaptive Icon System shared by Phone & Tablet |
| **Android Car** | `assets/branding/android/car/` | `car_icon_512_high_contrast.png`, `car_icon_128_high_contrast.png` | High-contrast `#0E1014` / `#FFFFFF` / `#D4C7B0`; distinguish Android Auto vs AAOS vs head units during Phase Android |
| **Android TV** | `assets/branding/android/tv/` | `tv_icon_512.png` (512×512), `tv_banner_1280x720.{svg,png}`, `tv_banner_320x180.png` (16:9 xhdpi) | Distance-readable `nốt.` lockup on dark gradient |
| **iOS** | `assets/branding/ios/` | `AppIcon-1024x1024.png` (opaque unrounded), `AppIcon-Dark-1024x1024.png`, `AppIcon-Light-1024x1024.png`, `AppIcon-Tinted-1024x1024.png`, `Contents.json` | No manual corner rounding; iOS applies platform squircle mask |
