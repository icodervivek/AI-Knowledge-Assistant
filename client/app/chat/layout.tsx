import { auth } from "@clerk/nextjs/server";

// The chat workspace requires a signed-in user; the landing page stays public
export default async function ChatLayout({ children }: { children: React.ReactNode }) {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();
  return children;
}
