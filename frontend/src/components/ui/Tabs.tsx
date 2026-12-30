import { useSearchParams } from "react-router";

interface Props<T extends string> {
  label: string;
  tabs: { value: T; label: string }[];
  current: T;
}

/** Tabs kept in the URL (?tab=), so they survive reloads and the back button. */
export function Tabs<T extends string>({ label, tabs, current }: Props<T>) {
  const [, setParams] = useSearchParams();
  return (
    <div role="group" aria-label={label} className="mb-6 flex gap-6 overflow-x-auto border-b border-line">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          aria-pressed={tab.value === current}
          onClick={() => setParams({ tab: tab.value })}
          className="-mb-px min-h-11 border-b-2 border-transparent font-semibold whitespace-nowrap text-muted transition-colors hover:text-ink aria-pressed:border-peacock-700 aria-pressed:text-peacock-700"
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
