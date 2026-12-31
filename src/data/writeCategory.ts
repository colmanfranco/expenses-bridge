import { categoryWriteSchema } from '../../shared/categoryWrite.ts';
import { errorBodySchema } from '../../shared/snapshot.ts';
import { ApiError } from './fetchSnapshot.ts';

// The browser side of one category write (D-18): one request, no retry, no queue, nothing stored. A
// write the shared schema refuses is never sent. The proxy re-validates (T-02.1-09). Every failure
// is an ApiError whose code the UI can show.
export async function postCategoryWrite(
  token: string,
  write: { entryId: string; category: string; categoryCustom: string },
  signal?: AbortSignal,
): Promise<void> {
  const parsed = categoryWriteSchema.safeParse({ token, ...write });
  if (!parsed.success) throw new ApiError('INVALID_REQUEST', 0);

  let response: Response;
  try {
    response = await fetch('/api/tricount', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsed.data),
      cache: 'no-store',
      signal,
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', 0);
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = errorBodySchema.safeParse(body);
    throw new ApiError(
      failure.success ? failure.data.error.code : 'UPSTREAM_UNAVAILABLE',
      response.status,
    );
  }
  if (typeof body !== 'object' || body === null || !('ok' in body) || body.ok !== true) {
    throw new ApiError('INVALID_RESPONSE', response.status);
  }
}
