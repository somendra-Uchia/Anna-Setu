import { NextRequest } from "next/server";
import { GET as nearbyGet } from "../nearby/route";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return nearbyGet(req);
}
