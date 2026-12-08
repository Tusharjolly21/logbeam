import { personsApi } from "@/lib/persons";

// One person: traits, devices, activity and events from every device. See README "People".
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ personId: string }> }) {
  return personsApi()(req, (await params).personId);
}
