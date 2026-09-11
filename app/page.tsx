import { getChatGPTUser } from "./chatgpt-auth";
import { HomePage } from "@/components/home/home-page";
import { getSessionUser, isVerifiedPlatformUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export default async function Page() {
  const [chatgptUser, account] = await Promise.all([
    getChatGPTUser(),
    getSessionUser(),
  ]);

  return (
    <HomePage
      account={account ? { fullName: account.fullName, role: account.role, verified: isVerifiedPlatformUser(account) } : null}
      chatgptName={chatgptUser?.displayName ?? null}
    />
  );
}
