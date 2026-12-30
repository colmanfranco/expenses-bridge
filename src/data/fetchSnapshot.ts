import { errorBodySchema, type Snapshot, snapshotSchema } from '../../shared/snapshot.ts';

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export async function fetchSnapshot(token: string, signal?: AbortSignal): Promise<Snapshot> {
  let response: Response;
  try {
    response = await fetch(`/api/tricount?${new URLSearchParams({ token })}`, {
      cache: 'no-store',
      signal,
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', 0);
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = errorBodySchema.safeParse(body);
    throw new ApiError(
      parsed.success ? parsed.data.error.code : 'UPSTREAM_UNAVAILABLE',
      response.status,
    );
  }
  const parsed = snapshotSchema.safeParse(body);
  if (!parsed.success) throw new ApiError('INVALID_RESPONSE', response.status);
  return parsed.data;
}
