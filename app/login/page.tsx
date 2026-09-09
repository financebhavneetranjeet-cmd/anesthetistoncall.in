import { getChatGPTUser } from "../chatgpt-auth";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";
export default async function LoginPage() {
  const user = await getChatGPTUser();
  return <LoginForm signedInName={user?.displayName ?? null} />;
}
