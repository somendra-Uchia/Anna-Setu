import { NextRequest } from "next/server";
import { GET as allocationsGet } from "../../allocations/route";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return allocationsGet(req);
}
