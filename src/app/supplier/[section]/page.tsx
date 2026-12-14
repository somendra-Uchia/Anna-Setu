import { notFound } from "next/navigation";
import { SupplierWorkspace } from "@/components/supplier-views";

const VALID = new Set(["pre-event", "listings", "pickups", "history", "locations", "profile", "impact"]);

export default async function SupplierSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!VALID.has(section)) notFound();
  return <SupplierWorkspace section={section} />;
}
