import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

export async function DashboardContent({ searchParams }: { searchParams: PageProps<"/overview">["searchParams"] }) {
  const user = await requireUser();
  await searchParams;
  const posts = await db.post.count({ where: { userId: user.id, deletedAt: null } });
  return (
    <div className="rounded-xl border p-6">
      <p className="text-sm text-muted-foreground">Signed in as {user.email}</p>
      <p className="mt-2 text-2xl font-semibold">{posts} posts</p>
    </div>
  );
}
