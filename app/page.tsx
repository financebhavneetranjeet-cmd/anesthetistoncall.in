import { getChatGPTUser } from "./chatgpt-auth";
import { HomePage } from "@/components/home/home-page";
import { getSessionUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export default async function Page() {
  const [chatgptUser, account] = await Promise.all([
    getChatGPTUser(),
    getSessionUser(),
  ]);

  return (
    <HomePage
      account={account ? { fullName: account.fullName, role: account.role } : null}
      chatgptName={chatgptUser?.displayName ?? null}
    />
  );
}
