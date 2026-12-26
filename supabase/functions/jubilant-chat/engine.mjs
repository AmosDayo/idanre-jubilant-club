const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "private, no-store",
};
const reply = (body, status = 200) =>
  Response.json(body, { status, headers: CORS });
export function quarterlySummary(snapshot, year) {
  const reversed=new Set(snapshot.events.filter(e=>e.kind==="Reverse").map(e=>e.target));
  const rows=Array.from({length:4},(_,i)=>({quarter:"Q"+(i+1),income:0,expenses:0}));
  for(const e of snapshot.events){if(reversed.has(e.seq)||!e.day?.startsWith(year+"-"))continue;const q=Math.floor((Number(e.day.slice(5,7))-1)/3);if(!rows[q])continue;const n=Math.round(Number(e.amount)*100);if(!Number.isFinite(n))continue;if(["Payment","Income","Interest"].includes(e.kind))rows[q].income+=n;if(e.kind==="Refund")rows[q].income-=n;if(e.kind==="Expense")rows[q].expenses+=n;}
  return rows;
}
const safeText = (s) => String(s ?? "").replace(/[\\`*_{}\[\]<>#|]/g, (ch) => "\\" + ch).replace(/[\r\n]+/g, " ");
const currency = (n) =>
  "₦" + (n / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 });
const date = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);
const finance = "/dashboard/finance";
const sources = {
  leadership: ["Member directory", "/members"],
  history: ["Club profile", "/club/about"],
  membership: ["Member directory", "/members"],
  publicProjects: ["Published projects", "/club/projects"],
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
      !["Dues", "Levy", "Payment", "Refund"].includes(e.kind)
    )
      continue;
    const row = totals.get(e.member) || { name: e.person, due: 0, paid: 0 };
    row[["Payment","Refund"].includes(e.kind) ? "paid" : "due"] += Math.round(Number(e.amount) * 100)*(e.kind==="Refund"?-1:1);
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
    return "Several names match. Please provide the full name.";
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
    return "No matching member records were found for that period.";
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
    (list.length > 20 ? "\nShowing the first 20 matches. Ask for a narrower period or name." : "")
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
      paid = sum(line, ["Payment"]) - sum(line, ["Refund"]);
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
          sum(rows, ["Expense", "Investment", "Refund"]),
      ) +
      ". This is the posted ledger balance, not a reconciled bank statement."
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
    if (guest && (restricted.test(q) || /\b(ledger|private|internal|secretary access)\b/i.test(q))) return denied();
    if (body.mode==="club" && /\b(assign|appoint|delete|remove|approve|post|record|transfer)\b.{0,55}\b(member|officer|secretary|payment|transaction|expense|role|funds?)\b/i.test(q) && !/^(how|where|what|who|when)\b/i.test(q)) return reply({answer:"I can explain the process, but cannot change appointments, approve expenses or post transactions. Use the authorised portal workflow.",gap:false});
    if (
      body.mode === "club" &&
      body.version === 2 &&
      !/audit|reconcil|pending applications?|applicants?|membership applications?/i.test(
        q,
      )
    ) {
      const post = async (name, params) => {
        const r = await request(env("SUPABASE_URL") + "/rest/v1/rpc/" + name, {
          method: "POST",
          headers,
          body: JSON.stringify(params),
          signal: AbortSignal.timeout(12000),
        });
        if (!r.ok) throw Error();
        return r.json();
      };
      const direct = await directClubAnswer(q, body, user, guest, rpc, read);
      if (direct) return reply(direct);
      const smart = await clubAnswer(q, body, user, guest, rpc, post);
      if (smart) return reply(smart);
    }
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
            "You are Jubilant, a helpful conversational assistant. Respond naturally and concisely using Markdown headings, paragraphs, bullets and tables when useful. Distinguish facts from uncertainty. You have no access to private club records, transactions or elections. For those questions direct users to Club records. Never claim to change data. Do not ask for sensitive information.",
        },
        ...past,
        { role: "user", content: q },
      ];
      if (["yo", "pcm", "en"].includes(body.language))
        messages[0].content +=
          " Reply in " +
          { yo: "Yoruba", pcm: "Nigerian Pidgin", en: "English" }[
            body.language
          ] +
          ".";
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
        "No matching election details were verified. Ask about a specific election or published result. Secret votes remain private.",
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
            c.kind === (topic === "meetings" ? "Meeting" : "Project") && (topic !== "meetings" || c.stage === "Closed") &&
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
          "No matching approved record was found. Please specify the subject, date or document title.",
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
    return "Please provide the member’s full name to distinguish similar names.";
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
// Keep authorised extracts and ledger data inside Supabase. The public entry
// point has already replaced any caller credentials with anonymous credentials.
export async function clubAnswer(q, body, user, guest, rpc, post) {
  if (guest && /join|apply|membership application|financial summary|published report|club finances|cash balance|leadership/i.test(q)) return null;
  const clean = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase();
  const s = clean(q),
    now = Number(date().slice(0, 4));
  const yo =
    /\b(elo ni|egbe|odun|ipade|owo|ofin|asanwo|gbese)\b/.test(s) ||
    body.language === "yo";
  const pid =
    /\b(abeg|dey|wetin|how far|don pay|wey|una)\b/.test(s) ||
    body.language === "pcm";
  const say = (en, y, p) => (yo ? y : pid ? p : en);
  const prev = body.context || {};
  const follow =
    /\b(he|his|her|she|they|him|it|that|those|compare|what about|how about|last year|same|nko|last payment)\b/.test(
      s,
    );
  const yrs = [...new Set(s.match(/\b20\d{2}\b/g) || [])];
  const year =
    yrs[0] ||
    (/last year|odun to koja/.test(s)
      ? String(now - 1)
      : /this year|odun yii/.test(s)
        ? String(now)
        : follow && /^20\d\d$/.test(prev.year)
          ? prev.year
          : "");
  const result = (answer, topic, context = {}, extra = {}) => ({
    answer,
    topic,
    title: sources[topic]?.[0],
    href: sources[topic]?.[1],
    context: { year, ...context },
    ...extra,
  });
  const gap = () => ({
    gap: true,
    topic: "documents",
    answer: say(
      "I couldn’t verify this in an approved club record. Specify the subject, date or document title so I can search again.",
      "Mi ò rí ìdáhùn nínú àkọsílẹ̀ tí ẹgbẹ́ fọwọ́ sí. Ẹ béèrè lọ́wọ́ Akọ̀wé.",
      "I no see approved club record for this one. Abeg ask the General Secretary.",
    ),
  });
  const policy =
    /quorum|constitution|polic|rule|bylaw|article|responsibilit|eligib|qualify|disqualif|contest|permitted|penalt|fine for|can (i|a|we|members?)|standing order|ofin|welfare benefit|what is the annual|approved rate|how much is (the|our)|must a|requirements/.test(
      s,
    );
  const personal =
    /owe|financially|up to date|don pay|outstanding|debt|payment|paid|pay\b|dues|arrears|balance|gbese|elo ni mo|cleared|left to pay|levies/.test(
      s,
    );
  if (
    /who (did|has).*vot|ballot choice|vote for whom|secret vote|bank account|medical|password|home address|phone number|private welfare/.test(
      s,
    )
  )
    return {
      answer: "I cannot disclose confidential information or ballot choices.",
    };
  if (
    /how (do|can) i (find|open|download)|where (do|can|is)/.test(s) && /\b(page|portal|menu|download|open|form|settings|link)\b/.test(s)
  ) {
    const route = [
      [
        /statement|dues|financial|payment/,
        "Statements",
        "/dashboard/finance/members",
      ],
      [/meeting/, "Meetings", "/dashboard/office/meetings"],
      [/document|constitution/, "Documents", "/resources"],
      [/elect|vote/, "Elections", "/dashboard/elections"],
      [/profile|settings/, "Settings", "/dashboard/settings"],
      [
        /attendance|accountability/,
        "Accountability",
        "/dashboard/accountability",
      ],
    ].find(([re]) => re.test(s));
    if (route && !guest)
      return {
        answer:
          "Open " + route[1] + " from the portal. Use the shortcut below.",
        title: route[1],
        href: route[2],
      };
  }
  if (!guest && !policy) {
    if (/\b(current|who is|who are|list|show)\b.*\b(leadership|officers?|president|financial secretary|treasurer|executives?)\b/.test(s)) {
      const roster=await rpc("accountability");
      const officers=roster.members.filter(m=>m.office && !/^(member|members\*)$/i.test(m.office));
      return result(officers.length?"## Current club appointments\n\n"+officers.map(m=>"- **"+safeText(m.office)+":** "+safeText(m.name)).join("\n"):"No current officer appointments are recorded.","leadership");
    }
    if (/quarterly|quarter.by.quarter|financial trends|income and expenses chart/.test(s)) {
      const y=year||String(now), snap=await rpc("finance_read");
      const rows=quarterlySummary(snap,y);
      return result("## Recorded financial performance — "+y+"\n\n| Quarter | Income | Expenses |\n|---|---:|---:|\n"+rows.map(r=>`| ${r.quarter} | ${currency(r.income)} | ${currency(r.expenses)} |`).join("\n")+"\n\nInvestment principal movements are excluded. Figures reflect posted ledger entries, not bank reconciliation.","report",{},{chart:{year:y,rows}});
    }
    if (/project progress|project status|project delays|overdue projects|project milestones/.test(s)) {
      const rows=(await rpc("club_overview")).cases.filter(c=>c.kind==="Project").slice(0,20);
      return result(rows.length?"## Recorded project status\n\n"+rows.map(c=>"- **"+safeText(c.stage)+"** · "+safeText(c.detail)+(c.response?" — "+safeText(c.response):"")).join("\n"):"No project records are available.","projects");
    }
    if (
      /how many (active )?members|active member count|who joined|joined (this|last)|anniversar|years of membership|every meeting|all meetings|my attendance|attendance percentage/.test(
        s,
      )
    ) {
      const report = await post("accountability", {
        report_year: year ? Number(year) : null,
      });
      const members = report.members.filter(m=>["Active","Dues Paid"].includes(m.status));
      let names = members;
      if (/joined/.test(s))
        names = members.filter((m) =>
          m.joined?.startsWith(year || String(now)),
        );
      else if (/anniversar|years of membership/.test(s)) {
        const n = Number(
          s.match(/\d{1,2}(?= years|th anniversary)/)?.[0] || 10,
        );
        names = members.filter(
          (m) =>
            m.joined?.startsWith(String(Number(year || now) - n)) &&
            m.joined.slice(5) <= date().slice(5),
        );
      } else if (
        /every meeting|all meetings|my attendance|attendance percentage/.test(s)
      ) {
        const all = /every meeting|all meetings/.test(s);
        const events = report.events.filter(
          (e) => !all || /meeting|agm/i.test(e.title),
        );
        const rates = members.map((m) => {
          const possible = events.filter((e) => !m.joined || e.day >= m.joined);
          return {
            ...m,
            count: possible.length,
            n: possible.filter((e) => m.attended.includes(e.id)).length,
          };
        });
        if (!all) {
          const m = rates.find((m) => m.id === user.id);
          return result(
            m?.count
              ? m.n +
                  " of " +
                  m.count +
                  " event check-ins · " +
                  Math.round((100 * m.n) / m.count) +
                  "%"
              : "No eligible event records.",
            "accountability",
          );
        }
        names = rates.filter((m) => m.count && m.n === m.count);
      } else
        return result(
          members.length + " active members in the current register.",
          "accountability",
        );
      return result(
        names.length +
          " matching active members · " +
          names
            .slice(0, 30)
            .map((m) => m.name)
            .join(", "),
        "accountability",
      );
    }
    if (/election|nominee|candidate/.test(s)) {
      const { elections } = await rpc("election_list");
      return result(
        elections
          .filter(
            (c) =>
              !c.cancelled && (!/result/.test(s) || c.phase === "Published"),
          )
          .slice(0, 5)
          .map(
            (c) =>
              c.title +
              " · " +
              c.phase +
              " · " +
              c.starts.slice(0, 10) +
              " to " +
              c.ends.slice(0, 10) +
              "\n" +
              c.candidates
                .map(
                  (n) =>
                    n.name +
                    (c.phase === "Published"
                      ? " · " + (c.results?.[n.code] ?? 0)
                      : ""),
                )
                .join(", "),
          )
          .join("\n\n") || "No matching elections have been recorded.",
        "elections",
      );
    }
    if (
      /ipade|last meeting|last general meeting|latest meeting|resolution|decisions|what did we agree/.test(
        s,
      )
    ) {
      const rows = (await rpc("club_overview")).cases
        .filter(
          (c) =>
            c.kind === "Meeting" && c.stage === "Closed" &&
            c.day <= date() &&
            (!year || c.day.startsWith(year)),
        )
        .sort((a, b) => b.day.localeCompare(a.day));
      const terms = s
        .split(/\W+/)
        .filter(
          (w) =>
            w.length > 4 &&
            !/meeting|general|latest|decision|resolut|about|concerning|summari/.test(
              w,
            ),
        );
      const found = rows.filter(
        (c) =>
          !terms.length ||
          terms.some((w) =>
            clean(c.label + " " + c.detail + " " + c.response).includes(
              w.replace(/s$/, ""),
            ),
          ),
      );
      if (found.length)
        return result(
          found
            .slice(0, /last|latest/.test(s) ? 1 : 3)
            .map((c) =>
              [
                c.day,
                c.label,
                c.detail?.slice(0, 650),
                c.response?.slice(0, 650),
              ]
                .filter(Boolean)
                .join(" · "),
            )
            .join("\n\n"),
          "meetings",
        );
    }
    if (
      /collected|collection rate|percentage.*dues|income|expenditure|expenses|cash position|interest.*invest|expected interest|projected interest|everyone pays|all members pay/.test(
        s,
      ) &&
      !/my | did i |do i /.test(s)
    ) {
      const snapshot = await rpc("finance_read"),
        reversed = new Set(
          snapshot.events
            .filter((e) => e.kind === "Reverse")
            .map((e) => e.target),
        );
      const rows = snapshot.events.filter(
        (e) => !reversed.has(e.seq) && e.kind !== "Reverse",
      );
      const sum = (list, kinds) =>
        list.reduce(
          (a, e) =>
            a + (kinds.includes(e.kind) ? Math.round(e.amount * 100) : 0),
          0,
        );
      if (/interest/.test(s)) {
        const loans = rows.filter(
          (e) => e.kind === "Investment" && (!year || e.day.startsWith(year)),
        );
        return result(
          loans
            .map(
              (e) =>
                "IJC-" +
                e.seq +
                " · projected full-term interest " +
                currency(
                  Math.round(
                    (Math.round(e.amount * 100) *
                      e.rate *
                      (Date.parse(e.maturity) - Date.parse(e.day))) /
                      86400000 /
                      36500,
                  ),
                ) +
                " · matures " +
                e.maturity,
            )
            .join("\n") || "No investments recorded.",
          "investment",
        );
      }
      if (/everyone pays|all members pay|cash position/.test(s)) {
        const cash =
            sum(rows, [
              "Opening",
              "Payment",
              "Income",
              "Interest",
              "Redemption",
            ]) - sum(rows, ["Expense", "Investment", "Refund"]),
          left = sum(rows, ["Dues", "Levy"]) - sum(rows, ["Payment"]) + sum(rows, ["Refund"]);
        return result(
          "Current ledger cash " +
            currency(cash) +
            " · Outstanding " +
            currency(left) +
            " · If all billed balances are paid " +
            currency(cash + left) +
            " before any new expenses.",
          "cash",
        );
      }
      const years = /three years|3 years/.test(s)
        ? [now, now - 1, now - 2].map(String)
        : yrs.length > 1
          ? yrs
          : /compare/.test(s)
            ? [String(now), String(now - 1)]
            : [year];
      return result(
        years
          .map((y) => {
            const period = rows.filter((e) => e.period?.startsWith(y)),
              days = rows.filter((e) => e.day?.startsWith(y));
            const billed = sum(period, ["Dues", "Levy"]),
              paid = sum(period, ["Payment"]);
            return (
              (y || "All years") +
              " · Income " +
              currency(sum(days, ["Payment", "Interest", "Income"])) +
              " · Expenses " +
              currency(sum(days, ["Expense"])) +
              "\nDues and levies collected by billing period " +
              currency(paid) +
              (billed
                ? " of " +
                  currency(billed) +
                  " (" +
                  ((100 * paid) / billed).toFixed(1) +
                  "%)"
                : " · No charges recorded")
            );
          })
          .join("\n\n"),
        "report",
      );
    }
    if (
      (personal || (follow && prev.person)) &&
      !/(club cash|bank|invest|all members|which members|who |show members|list |club balance|total outstanding|club dues)/.test(
        s,
      )
    ) {
      const people = await rpc("club_roster");
      const words = clean(s).split(/[^\p{L}\d]+/u);
      const self = /\b(i|my|me|mo|mi)\b/.test(s);
      const matches = people.filter((m) =>
        clean(m.name)
          .split(" · ")[0]
          .split(/\s+/)
          .some((w) => w.length > 2 && words.includes(w)),
      );
      if (!self && matches.length > 1)
        return result(
          "More than one member matches. Please specify the full name.",
          "register",
        );
      const person = people.find(
        (m) =>
          m.id ===
          (self ? user.id : matches[0]?.id || (follow ? prev.person : null)),
      );
      if (person || self) {
        const selectedPerson=person||{id:user.id,name:"Your account"};
        const snap = await rpc(self?"finance_read_personal":"finance_read"),
          skip = new Set(
            snap.events
              .filter((e) => e.kind === "Reverse")
              .map((e) => e.target),
          );
        const rows = snap.events.filter(
          (e) => e.member === selectedPerson.id && !skip.has(e.seq) && e.period,
        );
        const context = { person: selectedPerson.id };
        const extra = {
          href: self?"/dashboard/ledger":finance + "/members?member=" + selectedPerson.id,
          title: "View statement",
        };
        const who = selectedPerson.name.split(" · ")[0];
        if (/last pay|last.*paid|when.*pay|most recent pay/.test(s)) {
          const last = rows
            .filter((e) => e.kind === "Payment" && e.day.startsWith(year))
            .sort((a, b) => b.day.localeCompare(a.day))[0];
          return result(
            last
              ? who +
                  " · " +
                  say(
                    "Last payment",
                    "Ìsanwó tó kẹ́yìn",
                    "Last money wey dem pay",
                  ) +
                  " · " +
                  currency(Math.round(last.amount * 100)) +
                  " · " +
                  last.day
              : "No payment found in this period.",
            "register",
            context,
            extra,
          );
        }
        const years =
          yrs.length > 1
            ? yrs
            : /compare/.test(s)
              ? [String(now), String(now - 1)]
              : [year];
        return result(
          who +
            "\n" +
            years
              .map((y) => {
                const period = rows.filter((e) => e.period.startsWith(y));
                const amount = (k) =>
                  period
                    .filter((e) => e.kind === k)
                    .reduce((a, e) => a + Math.round(e.amount * 100), 0);
                const dues = amount("Dues"),
                  levy = amount("Levy"),
                  paid = amount("Payment") - amount("Refund");
                return (
                  (y || say("All years", "Gbogbo ọdún", "All years")) +
                  "\n" +
                  (!period.length
                    ? say(
                        "No charges recorded.",
                        "Kò sí owó tí a kọ sílẹ̀.",
                        "No bill dey for this period.",
                      )
                    : [
                        say("Dues", "Owó ẹgbẹ́", "Club dues") +
                          " · " +
                          currency(dues),
                        say("Levies", "Àfikún owó", "Extra levy") +
                          " · " +
                          currency(levy),
                        say("Paid", "A ti san", "Money wey dem don pay") +
                          " · " +
                          currency(paid),
                        say("Outstanding", "Owó tó kù", "Money wey remain") +
                          " · " +
                          currency(dues + levy - paid),
                      ].join("\n"))
                );
              })
              .join("\n\n"),
          "register",
          context,
          extra,
        );
      }
      if (/does|his |her |\bhe\b|\bshe\b/.test(s))
        return result("Please specify the member’s full name.", "register");
    }
  }
  const knowledge =
    policy ||
    /minutes|resolutions?|history|founder|terminology|guidelines?|decision|what did we agree/.test(
      s,
    ) ||
    intent(q, body.topic) === "documents";
  if (knowledge) {
    let vec = null;
    try {
      const model = new globalThis.Supabase.ai.Session("gte-small");
      vec = JSON.stringify(
        Array.from(
          await model.run(q.slice(0, 800), {
            mean_pool: true,
            normalize: true,
          }),
        ),
      );
    } catch {
      /* Keyword search remains available. */
    }
    const hits = await post("jubilant_search", { phrase: q, vec });
    if (hits.length) {
      const hit = hits[0];
      const refs = hits
        .slice(0, 2)
        .map((h) => ({
          title: h.title + " · Passage " + h.part + " · " + h.approved.slice(0, 10),
          href: "/knowledge/" + h.id,
          excerpt: h.content,
        }));
      return {
        answer: say("The approved club record states:", "Àkọsílẹ̀ tí a fọwọ́ sí sọ pé:", "Na wetin approved record talk:") + "\n\n" + String(hit.content||"").split(/\r?\n/).map(safeText).join("\n"),
        topic: "documents",
        refs,
        context: { source: hit.id },
      };
    }
    if (policy || /decision|what did we agree/.test(s)) return gap();
  }
  if (
    !guest &&
    /history of the club|founders?|club history|executives|about the club/.test(
      s,
    )
  )
    return {
      answer: "I could not verify a matching historical passage in approved records.",
      title: "About the club",
      href: "/club/about",
    };
  if (!guest && knowledge && intent(q, body.topic) === "documents")
    return gap();
  return null;
}

// Deterministic direct answers: caller-scoped data only, never send records to a model.
export async function directClubAnswer(q,body,user,guest,rpc,read){
 const s=q.toLowerCase().normalize("NFD").replace(/\p{M}/gu,""),now=Number(date().slice(0,4)),prev=body.context||{};
 const yrs=[...new Set(s.match(/\b20\d{2}\b/g)||[])],follow=/\b(compare|what about|how about|last year|this year|previous year|same period|and in)\b/.test(s);
 const year=yrs[0]||(/last year|previous year/.test(s)?String(now-1):/this year/.test(s)?String(now):follow&&/^20\d\d$/.test(prev.year)?prev.year:"");
 const result=(answer,topic,context={},extra={})=>({answer,topic,title:sources[topic]?.[0],href:sources[topic]?.[1],context:{year,...context},...extra});
 const arr=v=>Array.isArray(v)?v:[], val=(v,n=2000)=>typeof v==="string"?safeText(v.slice(0,n)):"";
 const policy=/\b(constitution|quorum|bylaw|article|rule|policy|policies|requirements|responsibilities|duties|penalty|fine)\b/.test(s);
 const gap=(topic,answer)=>result(answer,topic,{}, {gap:true});
 if(/\b(secret vote|ballot choice|who voted for|password|bank account|home address|phone number|medical records?|private welfare)\b/.test(s))return {answer:"I cannot disclose confidential information or ballot choices."};
 if(/^(where|how (do|can) i (open|find|download))\b/.test(s)&&/\b(page|portal|download|form|settings|open)\b/.test(s))return null;
 if(/\b(history|founders?|founded|established|about the club|club motto|mission|vision|values|contact (the )?club)\b/.test(s)&&!policy&&!/payment|attendance|audit|transaction/.test(s)){
  const [identity,settings]=await Promise.all([read("/rest/v1/club_identity?select=info&limit=1"),read("/rest/v1/site_settings?select=content&id=eq.main&limit=1")]);
  const i=identity?.[0]?.info||{},c=settings?.[0]?.content||{};
  const fields=/contact/.test(s)?[["Contact email",i.email||c.contactEmail]]:/motto/.test(s)?[["Motto",i.motto||c.motto]]:/mission|vision|values/.test(s)?[["Mission",i.mission||c.mission],["Vision",i.vision||c.vision],["Values",arr(c.values).map(v=>typeof v==="string"?v:[v.title,v.description].filter(Boolean).join(": ")).join("; ")]]:[["Club history",i.history],["About the club",c.aboutText||i.welcome]];
  const answer=fields.filter(([,v])=>typeof v==="string"&&v.trim()).map(([label,v])=>"**"+label+"**\n"+val(v,5000)).join("\n\n");
  return answer?result(answer,"history"):gap("history","No matching information is currently published in the club profile.");
 }
 if(/\b(leadership|officers?|executives?|president|secretary|treasurer|auditor)\b/.test(s)&&!policy&&!/meeting|payment|audit log|reconcil|election|project|welfare request|expense|appoint|assign/.test(s)){
  const published=guest?arr(await rpc("club_published_leadership")):arr((await rpc("accountability")).members).filter(m=>m.office&&["Active","Dues Paid"].includes(m.status)&&!/^(member|members\*)$/i.test(m.office)).map(m=>({name:m.name,title:m.office}));
  const match=s.match(/\b(financial secretary|general secretary|vice president|president|treasurer|auditor|welfare officer|secretary)\b/);
  const rows=match?published.filter(m=>String(m.title).toLowerCase()===match[1]||(match[1]==="secretary"&&String(m.title).toLowerCase().includes("secretary"))):published;
  return rows.length?result("## Current club appointments\n\n"+rows.slice(0,40).map(m=>"- **"+val(m.title,120)+":** "+val(m.name,180)).join("\n"),"leadership"):gap("leadership","No matching current officer appointment is available.");
 }
 if(!guest&&!policy&&/\b(how many|count|total|number of|list|show)\b.*\b(active members?|memberships?|members)\b/.test(s)&&!/owe|dues|paid|attendance|contribut|joined|outstanding|election/.test(s)){
  const active=arr((await rpc("accountability")).members).filter(m=>["Active","Dues Paid"].includes(m.status));
  return result("**"+active.length+" active members** in the official register (excluding designated test accounts)."+(/\b(list|show)\b/.test(s)?"\n\n"+active.slice(0,30).map(m=>"- "+val(m.name,160)).join("\n")+(active.length>30?"\n\nShowing the first 30. Ask for a specific member.":""):""),"membership");
 }
 if(!guest&&!policy&&(/\b(my membership status|my membership number|my membership details|when did i join)\b/.test(s)||/\b(member details|membership status of|who is member)\b/.test(s))){
  const self=/\b(my|i|me)\b/.test(s),all=arr((await rpc("accountability")).members).filter(m=>["Active","Dues Paid"].includes(m.status)),words=s.split(/[^\p{L}\d]+/u);
  const matches=all.filter(m=>self?m.id===user.id:String(m.name||"").toLowerCase().split(/\s+/).some(w=>w.length>2&&words.includes(w)));
  if(matches.length!==1)return result(matches.length?"Several members match. Please provide the full name.":"No matching active membership record is available.","membership");
  const m=matches[0];return result("**"+val(m.name,160)+"**\n\n- Membership status: "+val(m.status,50)+(m.joined?"\n- Joined: "+val(m.joined,30):"")+(m.office?"\n- Club position: "+val(m.office,100):"")+(self&&m.number?"\n- Membership number: "+val(m.number,50):""),"membership");
 }
 if(!policy&&/\b(event|events|calendar|next gathering|rsvp|next meeting|upcoming meeting)\b/.test(s)&&!/attendance|attended|resolution|minutes|last meeting/.test(s)){
  const past=/last event|past events|previous event/.test(s),rows=arr(await read("/rest/v1/events?select=title,event_date,description,venue&cancelled_at=is.null&event_date="+(past?"lt.":"gte.")+encodeURIComponent(new Date().toISOString())+"&order=event_date."+(past?"desc":"asc")+"&limit=20"));
  const filtered=/meeting/.test(s)?rows.filter(r=>/meeting|agm/i.test(r.title)):rows;
  return filtered.length?result("## "+(past?"Recent events":"Upcoming events")+"\n\n"+filtered.slice(0,/next|last event/.test(s)?1:5).map(r=>"- **"+val(r.title,180)+"** — "+new Date(r.event_date).toLocaleString("en-GB",{timeZone:"Africa/Lagos"})+" WAT"+(r.venue?" · "+val(r.venue,160):"")+(r.description?"\n  "+val(r.description,500):"")).join("\n"),"events"):gap("events","No matching "+(past?"past":"upcoming")+" event is recorded.");
 }
 if(!guest&&!policy&&(/\b(minutes|resolutions?|decisions|what did we agree|last meeting|latest meeting)\b/.test(s)||follow&&body.topic==="meetings")){
  const rows=arr((await rpc("club_overview")).cases).filter(c=>c.kind==="Meeting"&&c.stage==="Closed"&&c.response&&(!year||c.day?.startsWith(year))).sort((a,b)=>String(b.day).localeCompare(String(a.day)));
  const terms=s.split(/[^a-z0-9]+/).filter(w=>w.length>3&&!/^(meeting|minutes|resolution|resolutions|decision|decisions|what|were|about|latest|last|general|approved|show|tell|summarise|summarize|year|this|that|compare|previous|agreed|agree|from|read)$/.test(w)&&!/^20\d\d$/.test(w));
  const matched=terms.length?rows.filter(c=>terms.some(w=>String(c.label+" "+c.detail+" "+c.response).toLowerCase().includes(w))):rows;
  if(matched.length)return result("## Published meeting records\n\n"+matched.slice(0,/last|latest/.test(s)?1:3).map(c=>"**"+val(c.detail||c.label,180)+" · "+c.day+"**\n\n"+String(c.response).slice(0,24500).split(/\r?\n/).map(safeText).join("\n")).join("\n\n"),"meetings");
  return null;
 }
 if(!guest&&!policy&&/\b(election|elections|candidate|nominee|ballot|voting)\b/.test(s)){
  const all=arr((await rpc("election_list")).elections).filter(c=>!c.cancelled&&(!/result|winner/.test(s)||c.phase==="Published"));
  return all.length?result("## "+(/result|winner/.test(s)?"Published election results":"Recorded elections")+"\n\n"+all.slice(0,5).map(c=>"**"+val(c.title,180)+"** · "+val(c.phase,80)+"\n- Voting: "+String(c.starts||"").slice(0,10)+" to "+String(c.ends||"").slice(0,10)+"\n- Your eligibility: "+(c.eligible?"Eligible":"Not listed as eligible")+(c.phase==="Published"?"\n"+arr(c.candidates).map(n=>"- "+val(n.name,150)+": "+(Object.hasOwn(c.results||{},n.code)?String(c.results[n.code]):"Not published")).join("\n"):"\n- Candidates: "+(arr(c.candidates).map(n=>val(n.name,150)).join(", ")||"None listed"))).join("\n\n"),"elections"):gap("elections","No matching election or published result is recorded.");
 }
 if(!policy&&/\b(projects?|milestones?|community development)\b/.test(s)&&!/contribution|dues|payment/.test(s)){
  if(guest){const rows=arr(await read("/rest/v1/club_public_stories?select=title,summary,body,project_status&kind=eq.Project&published_at=not.is.null&published_at=lte."+encodeURIComponent(new Date().toISOString())+"&order=published_at.desc&limit=10"));return rows.length?result(rows.map(c=>"**"+val(c.title,150)+"** · "+val(c.project_status,80)+"\n"+val(c.summary||c.body,1200)).join("\n\n"),"publicProjects"):gap("publicProjects","No published project records are available.");}
  const rows=arr((await rpc("club_overview")).cases).filter(c=>c.kind==="Project"&&(!year||c.day?.startsWith(year)));
  return rows.length?result("## Recorded projects\n\n"+rows.slice(0,15).map(c=>"**"+val(c.detail,1000)+"** · "+val(c.stage,50)+(c.response?"\nOutcome: "+val(c.response,1000):"")+(Number(c.amount)>0?"\nRecorded amount: "+currency(Math.round(Number(c.amount)*100)):"")).join("\n\n"),"projects"):gap("projects","No matching project record is available.");
 }
 if(!guest&&!policy&&/\b(my welfare request|welfare requests?|welfare case|welfare applications?)\b/.test(s)){
  const rows=arr((await rpc("club_overview")).cases).filter(c=>c.kind==="Welfare"&&c.author===user.id);
  return rows.length?result("## Your welfare requests\n\n"+rows.map(c=>"- "+val(c.label,150)+" · "+val(c.stage,50)+" · "+c.day).join("\n"),"welfare"):gap("welfare","No welfare requests are recorded for your account.");
 }
 if(!guest&&!policy&&(/\b(income|revenue|generated|expenses?|expenditure|spent|financial performance|collections|collection rate|financial trends)\b/.test(s)||follow&&body.topic==="report")&&!/my |\b(i|me)\b.*pay|invest.*interest/.test(s)){
  const snap=await rpc("finance_read"),events=arr(snap.events),reversed=new Set(events.filter(e=>e.kind==="Reverse").map(e=>e.target)),rows=events.filter(e=>!reversed.has(e.seq)&&e.kind!=="Reverse");
  const anchor=/this year/.test(s)?String(now):/^20\d\d$/.test(prev.year)?prev.year:String(now);const target=yrs[0]||(/last year|previous year/.test(s)?String(now-1):String(Number(anchor)-1));const ys=yrs.length>1?yrs:/compare|versus|\bvs\b/.test(s)?[anchor,target===anchor?String(Number(anchor)-1):target]:[year||String(now)];
  const sum=(list,kinds)=>list.reduce((total,e)=>total+(kinds.includes(e.kind)?Math.round(Number(e.amount||0)*100):0),0);
  const data=ys.map(y=>{const days=rows.filter(e=>e.day?.startsWith(y)),period=rows.filter(e=>e.period?.startsWith(y));return {year:y,income:sum(days,["Payment","Income","Interest"])-sum(days,["Refund"]),expenses:sum(days,["Expense"]),billed:sum(period,["Dues","Levy"]),paid:sum(period,["Payment"])-sum(period,["Refund"]),count:days.length};});
  const comparison=data.length>1&&data[1].income!==0?"\n\nIncome change: **"+((data[0].income-data[1].income)/Math.abs(data[1].income)*100).toFixed(1)+"%** ("+data[0].year+" versus "+data[1].year+").":"";
  return result("## Recorded financial performance\n\n| Year | Income | Expenses | Net |\n|---|---:|---:|---:|\n"+data.map(r=>"| "+r.year+" | "+currency(r.income)+" | "+currency(r.expenses)+" | "+currency(r.income-r.expenses)+" |").join("\n")+comparison+"\n\n"+data.map(r=>r.year+": dues and levies collected "+currency(r.paid)+" of "+currency(r.billed)+(r.billed>0?" ("+(100*r.paid/r.billed).toFixed(1)+"%)": " (no charges recorded)")+(r.count===0?"; no posted entries in this period.":".")).join("\n")+"\n\nPosted ledger entries only; excludes principal movements and reversed entries. Refunds reduce receipts.","report",{year:ys[0]},{...(/quarter|trend|chart/.test(s)?{chart:{year:ys[0],rows:quarterlySummary(snap,ys[0])}}:{})});
 }
 return null;
}
