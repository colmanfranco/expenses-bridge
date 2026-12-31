import { type Category, categoryById } from '../../domain/categories.ts';
import { type CategorizedRow, keepsCustomText, type PendingName } from '../../domain/categorize.ts';
import { normalize } from '../../domain/normalize.ts';
import { categorizeWithDerived, toTricount } from '../../domain/tricountCategory.ts';
import { es } from '../../i18n/es.ts';
import { useTags } from '../../state/tagsStore.ts';
import { useCategoryWrites } from '../writes/CategoryWrites.tsx';
import { ReviewSheet } from './ReviewSheet.tsx';

// The review sheet with its confirm flow, shared by Gastos' suggestion strip and Resumen's note so
// the confirm logic exists once. The parent mounts it only while the review is open.
export function ReviewHost({
  token,
  rows,
  custom,
  pending,
  onClose,
}: {
  token: string;
  rows: readonly CategorizedRow[];
  custom: readonly Category[];
  pending: readonly PendingName[];
  onClose(): void;
}) {
  const tags = useTags(token);
  const { writeOne, startBulk } = useCategoryWrites();

  // The review's confirm (D-05): the rows of each ticked name that still show a suggestion, written
  // with the chosen category. A single expense is one optimistic write; more run as a paced bulk
  // (D-17), whose 'Reintentar' plans again from freshly loaded data, so a row that gained a Tricount
  // category meanwhile drops out. Unticked names and stored categories are never in the set (D-05).
  const confirmReview = (choices: { nameKey: string; categoryId: string }[]) => {
    onClose();
    const suggestionWrites = (all: readonly CategorizedRow[]) =>
      choices.flatMap(({ nameKey, categoryId }) => {
        const label = categoryById(categoryId, custom)?.label ?? es.uncategorized;
        return all
          .filter(
            (row) =>
              row.kind === 'expense' &&
              row.nameKey === nameKey &&
              row.source === 'suggestion' &&
              // The review picker can still offer OTHER; such a row keeps its suggestion and is not
              // written (D-22 answer 1).
              !(categoryId === 'OTHER' && keepsCustomText(row)),
          )
          .map((row) => ({ id: row.id, categoryId, label }));
      });
    const [only, ...rest] = suggestionWrites(rows);
    if (only === undefined) return;
    if (rest.length === 0) {
      writeOne(only.id, only.categoryId, only.label);
      return;
    }
    startBulk({
      title: es.reviewTitleBulk,
      plan: (snapshot) =>
        suggestionWrites(
          categorizeWithDerived(normalize(snapshot).rows, tags.customCategories),
        ).map((write) => ({
          entryId: write.id,
          ...toTricount(write.categoryId, write.label),
        })),
    });
  };

  return (
    <ReviewSheet pending={pending} custom={custom} onConfirm={confirmReview} onClose={onClose} />
  );
}
