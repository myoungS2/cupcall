export function FormError({ message }: { message?: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-xl border border-thread bg-thread/10 px-3 py-2 text-sm font-medium text-thread">
      {message}
    </p>
  )
}
