import { notFound } from "next/navigation";
import { VolunteerWorkspace } from "@/components/volunteer-views";

const VALID = new Set(["open", "history", "profile"]);

export default async function VolunteerSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!VALID.has(section)) notFound();
  return <VolunteerWorkspace section={section} />;
}
