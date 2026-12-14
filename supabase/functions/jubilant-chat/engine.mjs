const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "private, no-store",
};
const reply = (body, status = 200) =>
  Response.json(body, { status, headers: CORS });
const currency = (n) =>
  "₦" + (n / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 });
const date = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
const finance = "/dashboard/finance";
const sources = {
  accountability: ["Accountability", "/dashboard/accountability"],
  register: ["Member register", finance + "/register"],
  personal: ["My finances", "/dashboard/ledger"],
  outstanding: ["Club dues", finance + "/outstanding"],
  cash: ["Cash balance", finance],
  investment: ["Investments", finance + "/investments"],
  maturity: ["Maturing investments", finance + "/investments"],
  welfare: ["Welfare fund", finance + "/welfare"],
  report: ["Income and expenses", finance + "/reports"],
  meetings: ["Meetings", "/dashboard/office/meetings"],
  events: ["Events", "/events"],
  documents: ["Documents", "/resources"],
  projects: ["Projects", "/dashboard/office/projects"],
  news: ["Announcements", "/updates"],
  elections: ["Secret ballots", "/dashboard/elections"],
};
function intent(q, last) {
  const s = q.toLowerCase();
  if (/election|ballot|vote/.test(s)) return "elections";
  if (
    /attend|check.in|participation|contribut|awards?|committee|leadership/.test(
      s,
    )
  )
    return "accountability";
  if (/meeting|minutes|agenda|resolution/.test(s)) return "meetings";
  if (/constitution|document|resource|polic(y|ies)|bylaw/.test(s))
    return "documents";
  if (/project/.test(s)) return "projects";
  if (/event|calendar|rsvp/.test(s)) return "events";
  if (/announc|update|news/.test(s)) return "news";
  if (/welfare/.test(s)) return "welfare";
  if (/matur/.test(s)) return "maturity";
  if (/invest|portfolio|principal/.test(s)) return "investment";
  if (
    /owe|paid|outstanding|arrears|dues|owing|payment/.test(s) &&
    !/\b(my|i|me|personal)\b/.test(s) &&
    (/\b(who|list|show members|which members|does|fully paid)\b/.test(s) ||
      /\w+ (owes|paid|is owing)\b/.test(s))
  )
    return "register";
  if (/cash|bank/.test(s)) return "cash";
  if (/expense|spen[dt]|income|expenditure|financial report|revenue/.test(s))
    return "report";
  if (
    /club|all members/.test(s) &&
    /dues|owe|owing|outstanding|debt|arrears|balance/.test(s)
  )
    return "outstanding";
  if (
    /\b(my|i|me|personal)\b/.test(s) &&
    /pay|paid|owe|owing|dues|balance|payment|debt|outstanding|levy|levies/.test(
      s,
    )
  )
    return "personal";
  if (/dues|outstanding|arrears/.test(s)) return "outstanding";
  if (/paid|owe|owing|payment/.test(s)) return "personal";
  if (
    /\b(again|it|those|more|that|them|what about|how about|remaining|year|20\d\d)\b/.test(
      s,
    ) &&
    Object.hasOwn(sources, last)
  )
    return last;
  return "documents";
}
export function registerAnswer(snapshot, people, q, year) {
  const reversed = new Set(
    snapshot.events.filter((e) => e.kind === "Reverse").map((e) => e.target),
  );
  const levies = /levy|levies/i.test(q);
  const periods = new Set(
    snapshot.events
      .filter((e) => e.kind === "Levy" && !reversed.has(e.seq))
      .map((e) => e.member + e.period),
  );
  const totals = new Map(
    people.map((p) => [p.id, { name: p.name, due: 0, paid: 0 }]),
  );
  for (const e of snapshot.events) {
    if (
      (levies && !periods.has(e.member + e.period)) ||
      !e.period ||
      !e.period.startsWith(year) ||
      reversed.has(e.seq) ||
      !["Dues", "Levy", "Payment"].includes(e.kind)
    )
      continue;
    const row = totals.get(e.member) || { name: e.person, due: 0, paid: 0 };
    row[e.kind === "Payment" ? "paid" : "due"] += Math.round(
      Number(e.amount) * 100,
    );
    totals.set(e.member, row);
  }
  const words = q.toLowerCase().split(/[^\p{L}\d]+/u);
  const rows = [...totals.values()];
  const matches = rows.filter((r) =>
    r.name
      ?.toLowerCase()
      .split(" · ")[0]
      .split(/\s+/)
      .some((w) => w.length > 2 && words.includes(w)),
  );
  if (matches.length > 1)
    return "Several names match. Select a member in the financial register.";
  const list = matches.length
    ? matches
    : /\b(who|members|list)\b/i.test(q)
      ? rows.filter((r) =>
          /paid/i.test(q) && !/unpaid|outstanding|owing/i.test(q)
            ? r.due > 0 && r.due === r.paid
            : r.due > r.paid,
        )
      : [];
  if (!list.length)
    return "No matching member records. Check the financial register.";
  return (
    (year || "All years") +
    (levies
      ? " · Months with levies, including dues. Only fully settled months confirm levy payment. · "
      : " · Shared ledger · ") +
    list.length +
    " matches\n" +
    list
      .slice(0, 20)
      .map(
        (r) =>
          r.name +
          " · Billed " +
          currency(r.due) +
          " · Paid " +
          currency(r.paid) +
          " · Outstanding " +
          currency(r.due - r.paid),
      )
      .join("\n") +
    (list.length > 20 ? "\nSee the register for the full list." : "")
  );
}
export function financialAnswer(snapshot, topic, year) {
  const skip = new Set(
    snapshot.events.filter((e) => e.kind === "Reverse").map((e) => e.target),
  );
  const rows = snapshot.events.filter(
    (e) => !skip.has(e.seq) && !["Reverse", "Assign", "Close"].includes(e.kind),
  );
  const sum = (list, kinds) =>
    list.reduce(
      (a, e) =>
        a + (kinds.includes(e.kind) ? Math.round(Number(e.amount) * 100) : 0),
      0,
    );
  if (!rows.length)
    return "No shared ledger entries have been posted. Historical contributions are listed separately.";
  if (topic === "personal" || topic === "outstanding") {
    const line = rows.filter(
      (e) =>
        (topic !== "personal" || e.member === snapshot.me) &&
        e.period &&
        (!year || e.period.startsWith(year)),
    );
    if (!line.length)
      return "No matching charges in the shared ledger. Check historical contributions separately.";
    const billed = sum(line, ["Dues", "Levy"]),
      paid = sum(line, ["Payment"]);
    return (
      (topic === "personal" ? "Your" : "Club") +
      " billing totals · " +
      (year || "all years") +
      "\nBilled " +
      currency(billed) +
      " · Paid " +
      currency(paid) +
      " · Outstanding " +
      currency(billed - paid) +
      "."
    );
  }
  if (topic === "investment" || topic === "maturity") {
    const loans = rows
      .filter((e) => e.kind === "Investment")
      .map((e) => ({
        ...e,
        balance:
          Math.round(e.amount * 100) -
          sum(
            rows.filter((r) => r.target === e.seq),
            ["Redemption"],
          ),
      }))
      .filter((e) => e.balance > 0);
    if (topic === "investment")
      return (
        "Current principal outstanding: " +
        currency(loans.reduce((s, x) => s + x.balance, 0)) +
        " across " +
        loans.length +
        " active investments."
      );
    const due = loans.filter(
      (e) =>
        e.maturity >= date() &&
        Date.parse(e.maturity) - Date.parse(date()) <= 90 * 86400000,
    );
    return (
      "Maturities within 90 days: " +
      (due
        .map(
          (e) =>
            "IJC-" + e.seq + " · " + e.maturity + " · " + currency(e.balance),
        )
        .join("\n") || "none.")
    );
  }
  const income = ["Income", "Payment", "Interest"];
  if (topic === "cash")
    return (
      "Current recorded cash: " +
      currency(
        sum(rows, [...income, "Opening", "Redemption"]) -
          sum(rows, ["Expense", "Investment"]),
      ) +
      ". Check the bank reconciliation for confirmation."
    );
  const line = rows.filter(
    (e) =>
      (!year || e.day.startsWith(year)) &&
      (topic !== "welfare" || e.note.startsWith("[Welfare] ")),
  );
  return (
    (topic === "welfare" ? "Welfare" : "Club") +
    " · " +
    (year || "all years") +
    "\nIncome " +
    currency(sum(line, income)) +
    " · Expenses " +
    currency(sum(line, ["Expense"])) +
    ". Investment principal is excluded."
  );
}
const counters = new Map();
function throttle(id) {
  const now = Date.now();
  for (const [key, c] of counters) if (c.end < now) counters.delete(key);
  const v = counters.get(id) || { end: now + 60000, n: 0 };
  v.n++;
  counters.set(id, v);
  return v.n > 12;
}
export async function handle(req, env, request = fetch, publicOnly = false) {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);
  const auth = req.headers.get("authorization");
  if (!publicOnly && !auth?.startsWith("Bearer "))
    return reply({ error: "Sign in first" }, 401);
  try {
    if (Number(req.headers.get("content-length")) > 32000)
      return reply({ error: "Message too large" }, 413);
    const raw = await req.text();
    if (raw.length > 24000) return reply({ error: "Message too large" }, 413);
    const body = JSON.parse(raw),
      q = typeof body?.question === "string" ? body.question.trim() : "";
    if (!q || q.length > 1500 || !["general", "club"].includes(body.mode))
      return reply({ error: "Invalid request" }, 400);
    const guest = publicOnly || body.guest === true;
    const headers = {
      apikey: env("SUPABASE_ANON_KEY"),
      Authorization: guest ? "Bearer " + env("SUPABASE_ANON_KEY") : auth,
      "Content-Type": "application/json",
    };
    async function read(path, post = false) {
      const r = await request(env("SUPABASE_URL") + path, {
        method: post ? "POST" : "GET",
        headers,
        body: post ? "{}" : undefined,
        signal: AbortSignal.timeout(12000),
      });
      if (!r.ok) throw Error("Unavailable");
      return r.json();
    }
    const rpc = (name) => read("/rest/v1/rpc/" + name, true);
    const user = guest ? { id: "public" } : await read("/auth/v1/user");
    if (!user.id || (!guest && (await rpc("finance_allowed")) !== true))
      return reply({ error: "Active membership required" }, 403);
    if (throttle(user.id))
      return reply({
        answer: "Please wait a minute before sending another message.",
        retry: true,
      });

    const restricted =
      /\b(owes?|owing|paid|dues|debts?|outstanding|levies|levy|statements?|attendance|attended|ballots?|votes?|voted|receipts?|transactions?|arrears|committee records|membership numbers?|payment history|personal records?|audit|reconciliation|applications? (list|status)|pending applications?|applicants?|member directory|phone numbers?|birthdays?|welfare requests?|contributions?)\b/i;
    const denied = () =>
      reply({
        answer:
          "Sign in with an authorised club account to access member records.",
        href: "/login",
        title: "Member sign in",
      });
    if (guest && restricted.test(q)) return denied();
    if (guest && body.mode === "club") {
      const pub = (answer, path, title) =>
        reply({ answer, href: "/club/" + path, title });
      if (/join|membership|apply|application/i.test(q))
        return reply({
          answer:
            "Use the membership form to apply. Club administrators review new applications.",
          href: "/signup",
          title: "Apply for membership",
        });
      if (/financial|finances|cash|invested|published report/i.test(q)) {
        const t = await rpc("club_totals");
        return pub(
          t
            ? "Published " +
                t.published.slice(0, 10) +
                " · Cash " +
                currency(Math.round(t.cash * 100)) +
                " · Invested " +
                currency(Math.round(t.invested * 100)) +
                " · Outstanding " +
                currency(Math.round(t.outstanding * 100))
            : "No financial summary has been published.",
          "finances",
          "Public finances",
        );
      }
      if (/events?|calendar/i.test(q)) {
        const events = await read(
          "/rest/v1/events?select=title,event_date&cancelled_at=is.null&order=event_date.asc&limit=3&event_date=gte." +
            encodeURIComponent(new Date().toISOString()),
        );
        return pub(
          events
            .map(
              (e) =>
                e.title +
                " · " +
                new Date(e.event_date).toLocaleString("en-GB", {
                  timeZone: "Africa/Lagos",
                }) +
                " WAT",
            )
            .join("\n") || "No upcoming public events.",
          "events",
          "News and events",
        );
      }
      if (
        /history|about|executives?|leaders?|project|impact|president/i.test(q)
      ) {
        const content =
          (
            await read(
              "/rest/v1/site_settings?select=content&id=eq.main&limit=1",
            )
          )[0]?.content || {};
        if (/executives?|leaders?|president/i.test(q))
          return pub(
            content.executives
              ?.map((p) => p.name + " · " + p.title)
              .join("\n") || "No executives are listed yet.",
            "leadership",
            "Leadership",
          );
        if (/project|impact/i.test(q))
          return pub(
            content.impactText || "Explore the club’s published projects.",
            "projects",
            "Projects",
          );
        return pub(
          content.aboutText || "Read about the club’s history and goals.",
          "about",
          "About the club",
        );
      }
      return denied();
    }
    if (
      !guest &&
      body.mode === "club" &&
      /audit|reconcil|applicants?|pending applications?|membership applications?/i.test(
        q,
      )
    ) {
      const role = await rpc("portal_role");
      const blocked = () =>
        reply({
          answer:
            "Your current role or verification level does not allow this request.",
        });
      if (/reconcil/i.test(q)) {
        if (role !== "Financial Secretary") return blocked();
        const office = await rpc("club_overview");
        if (!office.verified || office.role !== role) return blocked();
        return reply({
          answer:
            office.archive.length +
            " historical payments await reconciliation.",
          href: "/dashboard/office/billing",
          title: "Billing and reconciliation",
        });
      }
      if (role !== "Admin") return blocked();
      if (/audit/i.test(q)) {
        const rows = await read(
          "/rest/v1/admin_audit_log?select=action,entity_type,created_at&order=created_at.desc&limit=5",
        );
        return reply({
          answer:
            rows
              .map(
                (r) =>
                  r.created_at.slice(0, 10) +
                  " · " +
                  r.action +
                  " · " +
                  r.entity_type,
              )
              .join("\n") || "No audit activity.",
          href: "/admin/audit-log",
          title: "Audit trail",
        });
      }
      const rows = await read(
        "/rest/v1/profiles?select=full_name&membership_status=eq.Pending&role=eq.member&limit=20",
      );
      return reply({
        answer: rows.length
          ? "Pending applications (up to 20) · " +
            rows.map((p) => p.full_name).join(", ")
          : "No pending applications.",
        title: "Applications",
        href: "/admin/applications",
      });
    }
    if (body.mode === "general" && restricted.test(q))
      return reply({
        answer:
          "Please switch to Club records for authorised club enquiries. General chat cannot retrieve club data.",
      });
    if (body.mode === "general") {
      const key = env("GROQ_API_KEY");
      if (!key)
        return reply({
          answer:
            "General chat is awaiting its Groq key. Club records remain available.",
          retry: true,
        });
      const past = (Array.isArray(body.history) ? body.history : [])
        .slice(-8)
        .filter(
          (m) =>
            ["user", "assistant"].includes(m?.role) &&
            typeof m.content === "string",
        )
        .map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }));
      const messages = [
        {
          role: "system",
          content:
            "You are Jubilant, a helpful conversational assistant. Respond naturally and concisely. You have no access to private club records, transactions or elections. For those questions direct users to Club records. Never claim to change data. Do not ask for sensitive information.",
        },
        ...past,
        { role: "user", content: q },
      ];
      const res = await request(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "openai/gpt-oss-20b",
            messages,
            reasoning_effort: "low",
            include_reasoning: false,
            max_completion_tokens: 1300,
          }),
          signal: AbortSignal.timeout(35000),
        },
      );
      if (!res.ok)
        return reply({
          answer:
            res.status === 429
              ? "The model is at its usage limit. Please try again later."
              : "General chat is temporarily unavailable. Please try again later.",
          retry: true,
        });
      const answer = (await res.json()).choices?.[0]?.message?.content?.trim();
      if (!answer) throw Error("Empty response");
      return reply({ answer });
    }
    const topic = intent(q, body.topic),
      [title, href] = sources[topic];
    const year =
      q.match(/\b20\d\d\b/)?.[0] ||
      (/last year/i.test(q)
        ? String(Number(date().slice(0, 4)) - 1)
        : /this year/i.test(q)
          ? date().slice(0, 4)
          : "");
    const result = (answer) => reply({ answer, topic, title, href });
    if (topic === "accountability") {
      const report = year
        ? await read("/rest/v1/rpc/accountability?report_year=" + year)
        : await rpc("accountability");
      return result(activityAnswer(report, q, user.id));
    }
    if (topic === "register")
      return result(
        registerAnswer(
          await rpc("finance_read"),
          await rpc("club_roster"),
          q,
          year,
        ),
      );
    if (topic === "elections")
      return result(
        "Open Secret ballots to check eligibility, nominations and published totals. I cannot access or submit votes.",
      );
    if (topic === "events") {
      const events = await read(
        "/rest/v1/events?select=title,event_date&cancelled_at=is.null&order=event_date.asc&limit=5&event_date=gte." +
          encodeURIComponent(new Date().toISOString()),
      );
      return result(
        events
          .map(
            (e) =>
              e.title +
              " · " +
              new Date(e.event_date).toLocaleString("en-GB", {
                timeZone: "Africa/Lagos",
              }) +
              " WAT",
          )
          .join("\n") || "No upcoming events are listed.",
      );
    }
    if (topic === "meetings" || topic === "projects") {
      const rows = (await rpc("club_overview")).cases
        .filter(
          (c) =>
            c.kind === (topic === "meetings" ? "Meeting" : "Project") &&
            (!year || c.day.startsWith(year)),
        )
        .sort((a, b) => b.day.localeCompare(a.day));
      return result(
        rows
          .slice(0, 3)
          .map((c) => [c.day, c.detail, c.response].filter(Boolean).join(" · "))
          .join("\n\n") || "No matching records available.",
      );
    }
    if (topic === "documents" || topic === "news") {
      const news = topic === "news";
      const rows = await read(
        news
          ? "/rest/v1/announcements?select=title,body&order=published_at.desc&limit=5"
          : "/rest/v1/club_resources?select=title,description,category&order=created_at.desc&limit=200",
      );
      const words = q
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length > 3);
      const matches = rows.filter(
        (r) =>
          news ||
          words.some((w) =>
            [r.title, r.description, r.category]
              .join(" ")
              .toLowerCase()
              .includes(w),
          ),
      );
      return result(
        matches
          .slice(0, 4)
          .map((r) => r.title + " · " + (r.body || r.description || r.category))
          .join("\n\n") ||
          "No matching records. Ask about dues, cash, investments, announcements or meetings. For general questions switch to General chat.",
      );
    }
    return result(financialAnswer(await rpc("finance_read"), topic, year));
  } catch {
    return reply({
      answer: "I could not verify this request. Please refresh or try again.",
      retry: true,
    });
  }
}

export function activityAnswer({ events, members }, q, id) {
  const words = q.toLowerCase().split(/[^\p{L}\d]+/u);
  const matches = /\b(my|me|i)\b/i.test(q)
    ? members.filter((m) => m.id === id)
    : members.filter((m) =>
        m.name
          ?.toLowerCase()
          .split(/\s+/)
          .some((w) => w.length > 2 && words.includes(w)),
      );
  if (/who attended|who checked in|attendance list/i.test(q)) {
    const event =
      events.find((e) => q.toLowerCase().includes(e.title.toLowerCase())) ||
      (/meeting/i.test(q)
        ? events.find((e) => /meeting|agm/i.test(e.title))
        : /last|latest/i.test(q)
          ? events[0]
          : null);
    if (!event)
      return "Please use the recorded event title. No matching event found.";
    const names = members
      .filter((m) => m.attended.includes(event.id))
      .map((m) => m.name);
    return (
      event.title +
      " · " +
      event.day +
      " · " +
      names.length +
      " recorded check-ins. " +
      names.join(", ")
    );
  }
  if (/average|overall|club attendance/i.test(q)) {
    const available = members.reduce(
      (n, m) => n + events.filter((e) => !m.joined || e.day >= m.joined).length,
      0,
    );
    return available
      ? "Recorded attendance across past events since joining: " +
          Math.round(
            (100 * members.reduce((n, m) => n + m.attended.length, 0)) /
              available,
          ) +
          "%. Missing check-ins may understate attendance."
      : "No events in this period.";
  }
  if (matches.length !== 1)
    return "Select a member in Accountability to avoid confusing similar or missing names.";
  const m = matches[0];
  const total = Math.round(m.paid * 100) + Math.round(m.archive * 100);
  return (
    m.name +
    " · Contributions " +
    currency(total) +
    " including historical payments not imported as ledger payments. Recorded check-ins: " +
    m.attended.length +
    ". " +
    [m.office, ...m.records.map((r) => r.category + " · " + r.title)]
      .filter(Boolean)
      .join(", ")
  );
}
