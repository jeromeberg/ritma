import { api } from "../api.ts";

function safeAddress(url: string): string {
  const { protocol, href } = new URL(url);
  if (protocol !== "https:" && protocol !== "http:")
    throw new Error("The service gave a sign-in address that cannot be opened");
  return href;
}

export async function openSignIn(agentId: string, connectorId: string) {
  const page = window.open("about:blank", "_blank");
  if (!page) throw new Error("The browser blocked the sign-in page. Allow pop-ups for this address.");
  page.opener = null;
  try {
    page.location.href = safeAddress((await api.signInToConnector(agentId, connectorId)).url);
  } catch (error) {
    page.close();
    throw error;
  }
}
