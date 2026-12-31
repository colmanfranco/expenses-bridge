import { useId, useMemo, useState } from 'react';
import type { Snapshot } from '../../../shared/snapshot.ts';
import {
  allCategories,
  type Category,
  PREDEFINED_CATEGORIES,
  UNCATEGORIZED_ID,
} from '../../domain/categories.ts';
import { categorizeRows, categoryUsage, storedCategoryId } from '../../domain/categorize.ts';
import { labelKey } from '../../domain/names.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import {
  categorizeWithDerived,
  deriveCustomCategories,
  isAssignable,
  mergeCustomCategories,
  paletteFor,
  rewriteForCategory,
} from '../../domain/tricountCategory.ts';
import { es } from '../../i18n/es.ts';
import { tagsFor, useTags, useTagsStore } from '../../state/tagsStore.ts';
import { Sheet } from '../../ui/Sheet.tsx';
import { useCategoryWrites } from '../writes/CategoryWrites.tsx';
import { CategoryForm } from './CategoryForm.tsx';

// Where the expenses of a custom category go when it is deleted (CAT-08). Mounted only while the
// dialog is open, so the target starts at 'Sin categoría' (D-16) each time. Nothing is written
// until 'Eliminar categoría'; keep, Escape and the backdrop only close it.
export function DeleteDialog({
  category,
  custom,
  stored,
  onConfirm,
  onClose,
}: {
  category: Category;
  custom: readonly Category[];
  // How many expenses Tricount stores as this category: the ones a confirm rewrites (D-13).
  stored: number;
  onConfirm(targetId: string): void;
  onClose(): void;
}) {
  const [target, setTarget] = useState(UNCATEGORIZED_ID);
  const selectId = useId();
  return (
    <Sheet
      title={es.deleteTitle(category.label)}
      variant="dialog"
      onClose={onClose}
      footer={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded border border-gray-300 px-4 font-semibold cursor-pointer motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {es.keepCategory}
          </button>
          <button
            type="button"
            onClick={() => onConfirm(stored === 0 ? UNCATEGORIZED_ID : target)}
            className="min-h-11 cursor-pointer rounded bg-danger px-4 font-semibold text-white enabled:hover:brightness-90 enabled:active:brightness-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {es.confirmDelete}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <p>{stored === 0 ? es.deleteNone : es.deleteBody(stored)}</p>
        {stored > 0 && (
          <div className="space-y-1">
            <label htmlFor={selectId} className="block text-sm font-semibold">
              {es.moveTo}
            </label>
            <select
              id={selectId}
              value={target}
              onChange={(event) => setTarget(event.target.value)}
              className="min-h-11 w-full rounded border border-gray-500 bg-surface px-3 text-base hover:border-gray-900"
            >
              <option value={UNCATEGORIZED_ID}>{es.uncategorized}</option>
              {allCategories(custom)
                // Every expense of the deleted category keeps its text in Tricount, which would show
                // again under OTHER (D-22 answer 1).
                .filter((other) => other.id !== category.id && other.id !== 'OTHER')
                .map((other) => (
                  // Tricount does not accept the text of a category that is not assignable, so it is not
                  // a target (D-11).
                  <option key={other.id} value={other.id} disabled={!isAssignable(other)}>
                    {other.label}
                  </option>
                ))}
            </select>
            <p>{es.tricountUpdates(stored)}</p>
          </div>
        )}
      </div>
    </Sheet>
  );
}

// The count of a rename, before anything is written (D-13). Mounted only while open. 'Mantener
// nombre' and Escape only close it: the edit form stays with the typed name, and nothing is written.
function RenameDialog({
  label,
  count,
  onConfirm,
  onClose,
}: {
  label: string;
  count: number;
  onConfirm(): void;
  onClose(): void;
}) {
  return (
    <Sheet
      title={es.renameTitle(label)}
      variant="dialog"
      onClose={onClose}
      footer={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded border border-gray-300 px-4 font-semibold cursor-pointer motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {es.keepName}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-11 rounded px-4 font-semibold cursor-pointer bg-accent text-on-accent motion-safe:transition-colors hover:bg-gray-700 active:bg-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {es.confirmRename}
          </button>
        </div>
      }
    >
      <p>{es.tricountUpdates(count)}</p>
    </Sheet>
  );
}

// Every category with how many expenses use it (CAT-07). The labels are untrusted text: React text
// nodes only. The color goes through the literal class bg-(--cat) plus data-cat, never a class name
// built from data.
export function CategoriesScreen({
  token,
  ledger,
  onClose,
}: {
  token: string;
  ledger: Ledger;
  onClose(): void;
}) {
  const tags = useTags(token);
  const createCategory = useTagsStore((s) => s.createCategory);
  const deleteCategory = useTagsStore((s) => s.deleteCategory);
  const updateCategory = useTagsStore((s) => s.updateCategory);
  const [creating, setCreating] = useState(false);
  const { startBulk } = useCategoryWrites();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{
    category: Category;
    label: string;
    count: number;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // Tricount's own custom text first, then the categories only this device knows (D-11).
  const custom = useMemo(
    () => mergeCustomCategories(deriveCustomCategories(ledger.rows), tags.customCategories),
    [ledger.rows, tags.customCategories],
  );
  const deleting = custom.find((category) => category.id === deletingId) ?? null;
  const rows = useMemo(
    () => categorizeRows(ledger.rows, { customCategories: custom }),
    [ledger.rows, custom],
  );
  const usage = useMemo(() => categoryUsage(rows), [rows]);
  const storedCount = rows.filter((row) => storedCategoryId(row) === deletingId).length;

  // The rows as Tricount holds them now, for a plan that starts or retries a rewrite: the device-only
  // categories are read at call time so 'Reintentar' plans against fresh data.
  function rowsOf(snapshot: Snapshot) {
    const local = tagsFor(useTagsStore.getState().byToken, token).customCategories;
    return categorizeWithDerived(normalize(snapshot).rows, local);
  }

  // Renames the device-only categories that are this one: itself when it is device-only, or a hidden
  // copy of a derived one, so the copy does not come back under the old name.
  function renameLocal(category: Category, label: string) {
    const key = labelKey(category.label);
    for (const local of tags.customCategories) {
      if (labelKey(local.label) === key) {
        updateCategory(token, local.id, { label, color: paletteFor(labelKey(label)) });
      }
    }
  }

  function row(category: Category, manage = false) {
    if (manage && category.id === editingId) {
      // Mounted only while editing, so the form starts from the stored label each time.
      return (
        <li key={category.id} className="py-3">
          <CategoryForm
            initial={{ label: category.label }}
            custom={custom}
            exceptId={category.id}
            submitLabel={es.saveCategory}
            cancelLabel={es.discardChanges}
            // A rename may change the color: it is the new label's (D-12).
            onSubmit={(label) => {
              const { length } = rewriteForCategory(rows, category.id, category.id, label);
              if (length === 0) {
                renameLocal(category, label);
                setEditingId(null);
              } else {
                setRenaming({ category, label, count: length });
              }
            }}
            onCancel={() => setEditingId(null)}
          />
        </li>
      );
    }
    return (
      <li key={category.id} className="py-2">
        <div className="flex items-center gap-3">
          <span
            data-cat={category.color}
            aria-hidden="true"
            className="size-4 shrink-0 rounded-full bg-(--cat)"
          />
          <span className="min-w-0 flex-1 truncate">{category.label}</span>
          <span className="shrink-0 text-sm text-gray-600">
            {es.usage(usage.get(category.id) ?? 0)}
          </span>
        </div>
        {manage && (
          <div className="mt-1 flex justify-end">
            <button
              type="button"
              aria-label={es.editLabel(category.label)}
              onClick={() => setEditingId(category.id)}
              className="min-h-11 rounded px-3 font-semibold cursor-pointer motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {es.edit}
            </button>
            <button
              type="button"
              aria-label={es.removeLabel(category.label)}
              onClick={() => setDeletingId(category.id)}
              className="min-h-11 rounded px-3 font-semibold text-red-700 cursor-pointer motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {es.remove}
            </button>
          </div>
        )}
      </li>
    );
  }

  return (
    <Sheet title={es.categoriesTitle} variant="full" onClose={onClose}>
      {creating ? (
        <CategoryForm
          custom={custom}
          submitLabel={es.createCategory}
          cancelLabel={es.dontCreate}
          onSubmit={(label) => {
            // The category only exists until the user tags something with it. The id is random so
            // categories made at the same time on two devices never collide. The color is the
            // label's (D-12).
            createCategory(token, {
              id: `cus:${crypto.randomUUID()}`,
              label,
              color: paletteFor(labelKey(label)),
            });
            setCreating(false);
          }}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="min-h-11 rounded px-4 font-semibold cursor-pointer bg-accent text-on-accent motion-safe:transition-colors hover:bg-gray-700 active:bg-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {es.newCategory}
          </button>
          <section className="space-y-1">
            <h3 className="text-lg font-semibold">{es.predefined}</h3>
            <p className="text-sm text-gray-600">{es.predefinedHelp}</p>
            <ul className="divide-y divide-gray-200">
              {PREDEFINED_CATEGORIES.map((category) => row(category))}
            </ul>
          </section>
          <section className="space-y-1">
            <h3 className="text-lg font-semibold">{es.customSection}</h3>
            {custom.length === 0 ? (
              <p className="text-sm text-gray-600">{es.noCustom}</p>
            ) : (
              <ul className="divide-y divide-gray-200">
                {custom.map((category) => row(category, true))}
              </ul>
            )}
          </section>
        </div>
      )}
      {renaming !== null && (
        <RenameDialog
          label={renaming.label}
          count={renaming.count}
          onConfirm={() => {
            const { category, label } = renaming;
            renameLocal(category, label);
            startBulk({
              title: es.renameTitle(label),
              plan: (snapshot) =>
                rewriteForCategory(rowsOf(snapshot), category.id, category.id, label),
            });
            setRenaming(null);
            setEditingId(null);
          }}
          onClose={() => setRenaming(null)}
        />
      )}
      {deleting !== null && (
        <DeleteDialog
          category={deleting}
          custom={custom}
          stored={storedCount}
          onConfirm={(targetId) => {
            // The target's label now, so a retry still knows a device-only target's text.
            const targetLabel =
              allCategories(custom).find((other) => other.id === targetId)?.label ?? '';
            const key = labelKey(deleting.label);
            for (const local of tags.customCategories) {
              if (labelKey(local.label) === key) deleteCategory(token, local.id, targetId);
            }
            if (storedCount > 0) {
              startBulk({
                title: es.deleteTitle(deleting.label),
                plan: (snapshot) =>
                  rewriteForCategory(rowsOf(snapshot), deleting.id, targetId, targetLabel),
              });
            }
            setDeletingId(null);
          }}
          onClose={() => setDeletingId(null)}
        />
      )}
    </Sheet>
  );
}
