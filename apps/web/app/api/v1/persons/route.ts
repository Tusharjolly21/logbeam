import { personsApi } from "@/lib/persons";

// People linked by identify(), read with an access token that can read data. See README "People".
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = (req: Request) => personsApi()(req);
