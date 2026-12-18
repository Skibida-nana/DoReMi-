# UNIFIED_CROSS_PLATFORM_AUTH_GUIDE.md — NỐT v1.2.0 UNIFIED-FIX3

## 1. Cross-Platform Auth Interface Preparation
- **Desktop (`Windows`)**: Loopback `127.0.0.1` PKCE OAuth (`cloud-auth-service.ts`) + `safeStorage` DPAPI encryption.
- **Future Mobile (`Android` / `iOS` / `Automotive` / `TV`)**: Platform-native PKCE OAuth via AppAuth / Custom Tabs / ASWebAuthenticationSession backed by Keystore / Keychain, sharing the same `CloudProviderAdapter` and `CloudAccountSummary` / `CloudDriveSnapshot` contracts in `src/shared/contracts/cloud-drive.ts`.
- **Library Source Contracts**: `SourceProviderKind`, `SourceTransportKind`, and `SourceCategoryKind` in `src/shared/contracts/library-source.ts` are pure TypeScript contracts with zero Electron/Node dependencies, ready for reuse on mobile.
