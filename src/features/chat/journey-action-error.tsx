export function ActionError({ message, className }: { message: string; className?: string }) {
  return (
    <p
      role="alert"
      className={`basis-full rounded-md border border-status-error-border bg-status-error-surface px-3 py-2 text-xs font-medium text-status-error-text ${className ?? ""}`}
    >
      {message}
    </p>
  );
}
