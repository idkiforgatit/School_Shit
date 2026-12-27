/** Where somebody comes from, so that one script can't take everything. It is only ever counted in memory, and never written down.
 * ponytail: believes these headers, which is fine behind the tunnel. Where strangers reach this server directly they could make them up */
export function whoIs(header: (name: string) => string | null | undefined, socket?: string) {
  const address = (header("cf-connecting-ip") || header("x-forwarded-for")?.split(",")[0] || socket || "").trim().replace(/^::ffff:(?=\d+\.)/, "");
  if (!address.includes(":")) return address || undefined;
  // One home has a whole block of the long ones, all with the same first half
  const [start, end] = address.split("::").map((half) => half.split(":").filter(Boolean));
  return [...start, ...Array<string>(end ? Math.max(0, 8 - start.length - end.length) : 0).fill("0"), ...(end ?? [])].slice(0, 4).join(":");
}
