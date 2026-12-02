export function FailureList({ failed }: { failed: { id?: string; error: string }[] }) {
  return (
    <span className="flex flex-col gap-1">
      {failed.map((f, i) => (
        <span key={f.id ?? i}>• {f.error}</span>
      ))}
    </span>
  );
}
