// RED stub: replaced by the real header in the next commit.
export const REFRESH_COOLDOWN_MS = 30_000;

type Props = {
  title: string;
  memberNames: string[];
  fetchedAt: string;
  isFetching: boolean;
  onRefresh(): void;
  onChange(): void;
};

export function Header(_props: Props) {
  return null;
}
