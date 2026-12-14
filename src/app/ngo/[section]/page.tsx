import { notFound } from "next/navigation";
import { NgoWorkspace } from "@/components/ngo-views";

const VALID = new Set([
  "discover",
  "map",
  "allocations",
  "incoming",
  "capacity",
  "history",
  "locations",
  "profile",
]);

export default async function NgoSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!VALID.has(section)) notFound();
  return <NgoWorkspace section={section} />;
}
