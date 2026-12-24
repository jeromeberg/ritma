import { BlockList, isIP } from "node:net";
import { PRIVATE_NETWORKS } from "../privateNetworks.ts";

function blockListOf(networks: string[], type: "ipv4" | "ipv6"): BlockList {
  const list = new BlockList();
  for (const cidr of networks) {
    const [network = "", prefix] = cidr.split("/");
    list.addSubnet(network, Number(prefix), type);
  }
  return list;
}

const blockedIpv4 = blockListOf(PRIVATE_NETWORKS, "ipv4");
const publicIpv6 = blockListOf(["2000::/3"], "ipv6");
const blockedIpv6 = blockListOf(["2001::/23", "2001:db8::/32", "2002::/16"], "ipv6");

export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) return !blockedIpv4.check(address, "ipv4");
  return isIP(address) === 6 && publicIpv6.check(address, "ipv6") && !blockedIpv6.check(address, "ipv6");
}
