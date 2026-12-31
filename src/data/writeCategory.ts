import { categoryWriteSchema } from '../../shared/categoryWrite.ts';
import { ApiError } from './fetchSnapshot.ts';

// The browser side of one category write (D-18): one request, no retry, no queue, nothing stored. A
// write the shared schema refuses is never sent. The proxy re-validates (T-02.1-09).
export async function postCategoryWrite(
  token: string,
  write: { entryId: string; category: string; categoryCustom: string },
  signal?: AbortSignal,
): Promise<void> {
  const parsed = categoryWriteSchema.safeParse({ token, ...write });
  if (!parsed.success) throw new ApiError('INVALID_REQUEST', 0);

  const response = await fetch('/api/tricount', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(parsed.data),
    cache: 'no-store',
    signal,
  });
  if (!response.ok) throw new ApiError('UPSTREAM_UNAVAILABLE', response.status);
}
