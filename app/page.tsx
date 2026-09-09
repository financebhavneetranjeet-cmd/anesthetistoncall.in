import { getChatGPTUser } from "./chatgpt-auth";
import { HomePage } from "@/components/home/home-page";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await getChatGPTUser();
  return <HomePage user={user ? { displayName: user.displayName } : null} />;
}
