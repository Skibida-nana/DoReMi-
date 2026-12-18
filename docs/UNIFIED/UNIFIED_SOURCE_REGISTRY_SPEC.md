# UNIFIED_SOURCE_REGISTRY_SPEC.md — NỐT v1.2.0 UNIFIED-FIX3

## 1. Source Taxonomy
Defined in `src/shared/contracts/library-source.ts`:
- `LibrarySourceId`: `'all' | 'local' | 'connect:<hostId>' | 'gdrive'`
- `SourceProviderKind`: `'aggregate' | 'local' | 'gdrive' | 'connect_host'`
- `SourceTransportKind`: `'local_disk' | 'gdrive_https' | 'lan_direct' | 'remote_https' | 'tunnel' | 'multi'`
- `SourceCategoryKind`: `'all' | 'local' | 'online'`

## 2. Classification Rules
- **Local (`local`)**: `category: 'local'`, `providerKind: 'local'`, `activeTransport: 'local_disk'`.
- **Google Drive (`gdrive`)**: `category: 'online'`, `providerKind: 'gdrive'`, `activeTransport: 'gdrive_https'`.
- **Connect Host (`connect:<hostId>`)**: `category: 'online'`, `providerKind: 'connect_host'`, `activeTransport: inferConnectTransport(snapshot, hostId)` (`'lan_direct'`, `'remote_https'`, or `'tunnel'`).
- **Aggregate (`all`)**: `category: 'all'`, `providerKind: 'aggregate'`, `activeTransport: 'multi'`.
