import { notFound } from "next/navigation";
import { AdminWorkspace } from "@/components/admin-views";

const VALID = new Set([
  "suppliers",
  "ngos",
  "volunteers",
  "listings",
  "safety",
  "allocations",
  "deliveries",
  "disputes",
  "audit",
]);

export default async function AdminSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!VALID.has(section)) notFound();
  return <AdminWorkspace section={section} />;
}
