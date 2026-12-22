import { useApp } from '../state';

/** Something went wrong that the user should know of; a click puts it away. */
export function Notice({ className }: { className?: string | undefined }) {
  const notice = useApp((s) => s.notice);
  const dismissNotice = useApp((s) => s.dismissNotice);
  if (notice === null) return null;
  return (
    <div className={className} role="alert" data-floating onClick={dismissNotice}>
      {notice}
    </div>
  );
}
