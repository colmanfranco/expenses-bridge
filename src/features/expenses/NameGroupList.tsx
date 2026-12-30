import { useState } from 'react';
import { type Category, categoryById } from '../../domain/categories.ts';
import type { CategorizedRow } from '../../domain/categorize.ts';
import { formatEur } from '../../domain/format.ts';
import type { NameGroup } from '../../domain/list.ts';
import { es } from '../../i18n/es.ts';
import { ChevronDownIcon, ChevronRightIcon } from '../../ui/icons.tsx';
import { CategoryPill } from './CategoryPill.tsx';
import { ExpenseRow } from './ExpenseRow.tsx';

// Group-by-name view (D-07, D-08): one flat item per name. The name button expands the name's
// expenses inline with read-only pills; the group pill is a sibling button that tags the whole
// name. Names are untrusted text: React text nodes only, never raw HTML.
export function NameGroupList({
  groups,
  custom,
  onTagName,
}: {
  groups: readonly NameGroup<CategorizedRow>[];
  custom: readonly Category[];
  onTagName(group: NameGroup<CategorizedRow>): void;
}) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (nameKey: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(nameKey)) next.add(nameKey);
      return next;
    });
  return (
    <ul>
      {groups.map((group) => {
        const open = expanded.has(group.nameKey);
        const Chevron = open ? ChevronDownIcon : ChevronRightIcon;
        return (
          <li key={group.nameKey} className="border-b border-gray-100 py-2">
            <div className="flex items-baseline justify-between gap-3">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => toggle(group.nameKey)}
                className="flex min-h-11 min-w-0 items-center gap-1 text-left"
              >
                <Chevron className="shrink-0" />
                <span className="truncate font-semibold">{group.label}</span>
              </button>
              <span className="shrink-0 tabular-nums">{formatEur(group.totalMinor)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-gray-600">{es.timesCount(group.count)}</span>
              <span className="max-w-[60%] shrink-0">
                <CategoryPill
                  resolved={group.resolved}
                  category={categoryById(group.resolved.categoryId, custom)}
                  name={group.label}
                  onPress={() => onTagName(group)}
                />
              </span>
            </div>
            {open && (
              <ul className="pl-4">
                {group.rows.map((row) => (
                  <ExpenseRow key={row.id} row={row} custom={custom} />
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
