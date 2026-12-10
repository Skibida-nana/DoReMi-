import type { LibraryRootRecord } from './library';
import type { TrackAvailabilityState, TrackStatus } from './track';

export type LibrarySortField = 'added_at' | 'title' | 'artist' | 'album' | 'duration_ms';
export type LibrarySortDirection = 'asc' | 'desc';
export type LibraryFilterMode =
  | 'all'
  | 'available'
  | 'missing'
  | 'source_unavailable'
  | 'access_error';

export interface LibraryPageQuery {
  offset: number;
  limit: number;
  sortBy?: LibrarySortField;
  sortDir?: LibrarySortDirection;
  filterMode?: LibraryFilterMode;
  searchQuery?: string;
  album?: string;
  artist?: string;
}

export type LibraryIdsQuery = Omit<LibraryPageQuery, 'offset' | 'limit'>;

export interface LibraryTrackRowDto {
  id: string;
  title: string;
  artist: string;
  album: string;
  album_artist: string | null;
  duration_ms: number | null;
  codec: string | null;
  sample_rate_hz: number | null;
  bit_depth: number | null;
  status: TrackStatus;
  availability_state?: TrackAvailabilityState;
  added_at: string;
  artwork_thumb_url?: string | null;
  artwork_url?: string | null;
}

export interface LibrarySummaryDto {
  totalCount: number;
  availableCount: number;
  missingCount: number;
  totalDurationMs: number;
  revisionToken: string;
  roots: LibraryRootRecord[];
}

export interface LibraryPageResult {
  items: LibraryTrackRowDto[];
  totalMatching: number;
  offset: number;
  limit: number;
  revisionToken: string;
}

export interface LibraryIdsResult {
  trackIds: string[];
  totalMatching: number;
  revisionToken: string;
}

export interface LibraryDeltaEvent {
  revisionToken: string;
  kind: 'tracks-added' | 'tracks-updated' | 'tracks-removed' | 'full-resync';
  trackIds?: string[];
}
