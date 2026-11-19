import { requestApproval, approve } from "@/services/approvals";
import { createPost } from "@/services/posts";

export async function makeApprovedPost(userId: string, content = "A test post about shipping 3 features in 10 days.\n\nWhat would you cut first?") {
  const post = await createPost(userId, { title: "Test post", origin: "MANUAL", content, hashtags: ["shipping"], source: "MANUAL_EDIT" });
  const approval = await requestApproval(userId, post.id);
  await approve(userId, approval.id, { expectedVersionId: post.currentVersionId });
  return { post, approval };
}
