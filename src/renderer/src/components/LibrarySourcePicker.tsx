import { unifiedLibrarySources, type LibrarySourceId } from '../../../shared/contracts/library-source';
import { uiStore } from '../stores/ui-store';
import { CustomSelect } from './CustomSelect';

export function LibrarySourcePicker({ sources, value }: {
  sources: ReturnType<typeof unifiedLibrarySources>;
  value: LibrarySourceId;
}) {
  if (sources.length < 2) return null;
  return (
    <CustomSelect
      ariaLabel="Nguồn nhạc"
      className="h-9 max-w-[240px] rounded-full text-[12px]"
      value={value}
      options={sources.map((source) => ({ value: source.id, label: source.name }))}
      onChange={(nextId) => {
        const source = sources.find(({ id }) => id === nextId);
        if (source) uiStore.setLibrarySource(source.id);
      }}
    />
  );
}
