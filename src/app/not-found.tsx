import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-5xl font-semibold">404</p>
      <p className="text-muted-foreground">This page does not exist or you do not have access to it.</p>
      <Link href="/content" className="text-sm underline">
        Back to Content
      </Link>
    </div>
  );
}
