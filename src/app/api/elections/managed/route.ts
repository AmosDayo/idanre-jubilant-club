import { createClient as createServiceClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdminAal2 } from "@/lib/server/admin-auth";
import {
  countManagedElection,
  electionCustodyConfigured,
  generateManagedElectionKey,
  managedElectionSetupEnabled,
  type ManagedElectionMaterial,
} from "@/lib/server/election-key-custody";

export const runtime = "nodejs";

function respond(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function serviceClient() {
  return createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin !== request.nextUrl.origin) return respond({ error: "Invalid request origin." }, 403);

  let input: Record<string, unknown>;
  try {
    input = await request.json();
    if (!input || typeof input !== "object" || Array.isArray(input)) throw Error();
  } catch {
    return respond({ error: "A valid JSON request is required." }, 400);
  }

  if (input.operation === "create") {
    const authorization = await requireAdminAal2();
    if (!authorization.ok) return authorization.response;
    if (!managedElectionSetupEnabled()) return respond({ error: "New election setup is unavailable until key custody is connected." }, 503);

    const { text, starts, ends, office, termStart } = input;
    if (
      typeof text !== "string" || text.trim().length < 3 || text.trim().length > 100 ||
      typeof office !== "string" || !office.trim() || office.length > 100 ||
      typeof starts !== "string" || typeof ends !== "string" ||
      !Number.isFinite(Date.parse(starts)) || !Number.isFinite(Date.parse(ends)) ||
      Date.parse(starts) <= Date.now() || Date.parse(ends) <= Date.parse(starts) ||
      typeof termStart !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(termStart)
    ) return respond({ error: "Check the title, office, voting schedule and term start date." }, 400);

    try {
      const { publicKey, privateKey } = await generateManagedElectionKey();
      const { error: stageError } = await serviceClient().rpc("election_stage_managed_key", {
        p_owner: authorization.user.id, p_public_key: publicKey, p_private_key: privateKey,
      });
      if (stageError) throw Error("Unable to stage election key.");
      const { error } = await authorization.supabase.rpc("election_action", {
        payload: { action: "create", text, starts, ends, office, termStart, key: publicKey },
      });
      if (error) return respond({ error: error.code === "P0001" ? error.message : "Election setup could not be completed. Refresh before retrying." }, 400);
      return respond({ created: true }, 201);
    } catch {
      return respond({ error: "Automatic key setup is temporarily unavailable. Refresh before retrying." }, 503);
    }
  }

  if (input.operation !== "count" || typeof input.id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id)) {
    return respond({ error: "Choose a valid election action." }, 400);
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return respond({ error: "Authentication required." }, 401);
  const { data: ready, error } = await supabase.rpc("election_approve_managed_tally", {
    p_contest: input.id, p_approve: false,
  });
  if (error || ready !== true) return respond({ error: "This count is unavailable for your account or election stage." }, 403);
  if (!electionCustodyConfigured()) return respond({ error: "Election key custody is temporarily unavailable." }, 503);

  try {
    const service = serviceClient();
    const election = { p_contest: input.id, p_reviewer: user.id };
    const material = await service.rpc("election_managed_material", election);
    if (material.error || !material.data) throw Error("Election material unavailable.");
    const counts = await countManagedElection(input.id, material.data as ManagedElectionMaterial);
    const attestation = await service.rpc("election_record_managed_tally", { ...election, p_counts: counts });
    if (attestation.error) throw Error("Election tally could not be recorded.");
    return respond({ counts });
  } catch {
    return respond({ error: "The automatic count could not be completed. Refresh before retrying." }, 503);
  }
}
