import { librarySources, type LibrarySourceId } from '../../../shared/contracts/library-source';
import { uiStore } from '../stores/ui-store';

export function LibrarySourcePicker({ sources, value }: {
  sources: ReturnType<typeof librarySources>;
  value: LibrarySourceId;
}) {
  if (sources.length < 2) return null;
  return (
    <select
      aria-label="Nguồn nhạc"
      className="lp-surface-input h-9 max-w-[240px] rounded-full px-3 text-[12px]"
      value={value}
      onChange={(event) => {
        const source = sources.find(({ id }) => id === event.target.value);
        if (source) uiStore.setLibrarySource(source.id);
      }}
    >
      {sources.map((source) => <option key={source.id} value={source.id}>{source.name}</option>)}
    </select>
  );
}
