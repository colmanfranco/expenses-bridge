import { es } from '../../i18n/es.ts';

type Props = { reason: string; age: string };

// D-07: the refresh failed but older data is on screen, so say why and how old it is.
export function StaleBanner({ reason, age }: Props) {
  return (
    <p
      role="alert"
      className="rounded border border-amber-300 bg-amber-100 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
    >
      {es.staleBanner(reason, age)}
    </p>
  );
}
