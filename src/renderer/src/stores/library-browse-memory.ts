interface BrowseDetail {
  kind: 'album' | 'artist';
  id: string;
  name: string;
}

export interface LibraryBrowseView {
  query: string;
  sort: string;
  descending: boolean;
  view: string;
  status: string;
  facet: string;
  facetValue: string;
  folder: string | null;
  includeSubfolders: boolean;
  detail: BrowseDetail | null;
  detailTrail: BrowseDetail[];
  pageOffset: number;
  pageScope: string;
  catalogRevision?: string;
}

export interface LibraryBrowseAnchor {
  row: string | null;
  offset: number;
  top: number;
  focus: string | null;
}

const PREFERENCES_KEY = 'doremi_library_browse_v1';
const MAX_VIEWS = 64;
const DEFAULTS: LibraryBrowseView = {
  query: '', sort: '', descending: false, view: '', status: 'all', facet: '', facetValue: '',
  folder: null, includeSubfolders: false, detail: null, detailTrail: [],
  pageOffset: 0, pageScope: '',
};

export class LibraryBrowseMemory {
  private readonly views = new Map<string, LibraryBrowseView>();
  private readonly anchors = new Map<string, LibraryBrowseAnchor>();
  private readonly durable = new Map<string, Pick<LibraryBrowseView, 'sort' | 'descending' | 'view'>>();

  constructor(private readonly storage?: Pick<Storage, 'getItem' | 'setItem'>) {
    try {
      const entries = JSON.parse(storage?.getItem(PREFERENCES_KEY) ?? '[]') as Array<[string, Partial<LibraryBrowseView>]>;
      if (!Array.isArray(entries)) return;
      for (const [key, entry] of entries.slice(-MAX_VIEWS)) {
        if (typeof key !== 'string' || key.length > 110 || !entry) continue;
        this.durable.set(key, {
          sort: typeof entry.sort === 'string' ? entry.sort.slice(0, 40) : '',
          descending: entry.descending === true,
          view: typeof entry.view === 'string' ? entry.view.slice(0, 40) : '',
        });
      }
    } catch {
      // Browsing works when storage is unavailable.
    }
  }

  getView(key: string, preferenceKey = key): LibraryBrowseView {
    return {
      ...DEFAULTS,
      ...this.views.get(key),
      ...this.durable.get(preferenceKey),
    };
  }

  updateView(key: string, change: Partial<LibraryBrowseView>, preferenceKey = key): void {
    const view = { ...this.getView(key, preferenceKey), ...change };
    this.remember(this.views, key, view);
    if (change.sort !== undefined || change.descending !== undefined || change.view !== undefined) {
      const { sort, descending, view: mode } = view;
      this.remember(this.durable, preferenceKey, { sort, descending, view: mode });
      try {
        this.storage?.setItem(PREFERENCES_KEY, JSON.stringify([...this.durable]));
      } catch {
        // Keep the in-session preferences.
      }
    }
  }

  getAnchor(key: string): LibraryBrowseAnchor | undefined {
    return this.anchors.get(key);
  }

  setAnchor(key: string, anchor: LibraryBrowseAnchor): void {
    this.remember(this.anchors, key, anchor);
  }

  clearSourceSession(source: string): void {
    for (const key of this.views.keys()) {
      if (key.startsWith(`${source}/`)) this.views.delete(key);
    }
    for (const key of this.anchors.keys()) {
      if (key.startsWith(`${source}/`)) this.anchors.delete(key);
    }
  }

  private remember<T>(map: Map<string, T>, key: string, value: T): void {
    map.delete(key);
    map.set(key, value);
    if (map.size > MAX_VIEWS) map.delete(map.keys().next().value!);
  }
}
