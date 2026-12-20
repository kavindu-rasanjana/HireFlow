import type {
  AssistantAnswer,
  AssistantApplicationRow,
  AssistantSavedJobRow,
} from "./engine";

/**
 * Free (non-AI) answers to open questions about the user's job search,
 * computed from their own applications.
 */

export type InsightApplicationRow = AssistantApplicationRow & {
  application_method?: string | null;
};

const ROLE_CATEGORIES: [string, RegExp][] = [
  ["Mobile development", /\b(mobile|android|ios|flutter|react native)\b/i],
  ["Frontend", /\b(front[\s-]?end|ui developer|react|angular|vue)\b/i],
  ["Backend", /\b(back[\s-]?end|api|java developer|node|\.net|php)\b/i],
  ["Full stack", /\bfull[\s-]?stack\b/i],
  ["QA / Testing", /\b(qa|quality assurance|test|tester|sdet)\b/i],
  ["Data / AI", /\b(data|machine learning|ml|ai|analyst|bi|scientist)\b/i],
  ["UI/UX design", /\b(ui\/ux|ux|ui designer|product designer|designer)\b/i],
  ["DevOps / Cloud", /\b(devops|cloud|sre|infrastructure|platform)\b/i],
  ["Business / BA", /\b(business analyst|ba\b|project|product manager|scrum)\b/i],
  ["Software engineering", /\b(software|engineer|developer|programmer|swe)\b/i],
];

const INTENTS: { name: string; re: RegExp }[] = [
  { name: "followup", re: /\b(follow[\s-]?up|no reply|reply nathi|reply naha|waiting|awaiting|pending|reply awe nathi)\b/i },
  { name: "reply", re: /\b(reply|replies|response|respond|pilithuru|answer(?:ed)?)\b/i },
  { name: "success", re: /\b(interview rate|offer rate|success|conversion|selected|rejection rate|rejected rate)\b/i },
  { name: "roles", re: /\b(roles?|positions?|titles?|job types?|mona wage|monawage|field)\b/i },
  { name: "companies", re: /\b(compan(?:y|ies)|employers?|kawda|kauda|ayathana)\b/i },
  { name: "time", re: /\b(month|months|masaya|masa|mase|week|weeks|sathiya|sathiye|day|dawas|when|kawadada|year)\b/i },
  { name: "method", re: /\b(method|email|website|linkedin|referral|recruiter|source|how did i apply)\b/i },
  { name: "advice", re: /\b(tips?|advice|advise|improve|suggest|better|more interviews|hoda karanna|wadi karanna|mokada karanna)\b/i },
];

function topCounts(values: string[], limit = 5): [string, number][] {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

function pct(part: number, total: number): string {
  return total === 0 ? "0%" : `${Math.round((part / total) * 100)}%`;
}

function categorize(title: string): string {
  return ROLE_CATEGORIES.find(([, re]) => re.test(title))?.[0] ?? "Other";
}

function daysSince(date: string, today: Date): number {
  const then = new Date(date.length === 10 ? `${date}T00:00:00Z` : date).getTime();
  return Math.floor((today.getTime() - then) / 86_400_000);
}

function monthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function reply(text: string, matches: AssistantAnswer["matches"] = []): AssistantAnswer {
  return { reply: text, matches, handled: true };
}

export function answerInsightQuestion(
  question: string,
  applications: InsightApplicationRow[],
  savedJobs: AssistantSavedJobRow[],
  today = new Date(),
): AssistantAnswer {
  const total = applications.length;
  if (total === 0) {
    return reply(
      "Thama applications kisiwak na. Applications page eken hari Gmail sync eken hari applications add kalama mama analysis karannam.",
    );
  }

  const intent = INTENTS.find((entry) => entry.re.test(question))?.name ?? "overview";
  const replied = applications.filter((app) => app.last_reply_at);
  const byStatus = (status: string) => applications.filter((app) => app.status === status).length;
  const interviews = byStatus("Interview") + byStatus("Offer");

  switch (intent) {
    case "roles": {
      const categories = topCounts(applications.map((app) => categorize(app.job_title)));
      const titles = topCounts(applications.map((app) => app.job_title.trim()), 3);
      return reply(
        `Oya wadiyenma apply karala thiyenne mewa walata (applications ${total}n):\n` +
          categories.map(([name, count]) => `• ${name}: ${count} (${pct(count, total)})`).join("\n") +
          `\n\nWadiyenma thiyena job titles:\n` +
          titles.map(([name, count]) => `• ${name} × ${count}`).join("\n"),
      );
    }
    case "companies": {
      const companies = topCounts(applications.map((app) => app.company_name.trim()));
      const repeat = companies.filter(([, count]) => count > 1);
      return reply(
        `Oya companies ${new Set(applications.map((app) => app.company_name.toLowerCase())).size}kata apply karala thiyenawa.\n` +
          (repeat.length
            ? `Ekama company ekata kipa parak apply karapu ewa:\n${repeat.map(([name, count]) => `• ${name}: ${count}`).join("\n")}`
            : `Hama company ekatama ekak bagin apply karala thiyenne.`),
      );
    }
    case "time": {
      const months = topCounts(applications.map((app) => app.applied_date.slice(0, 7)), 3);
      const last7 = applications.filter((app) => daysSince(app.applied_date, today) <= 7).length;
      const last30 = applications.filter((app) => daysSince(app.applied_date, today) <= 30).length;
      return reply(
        `Wadiyenma apply karapu masa:\n` +
          months.map(([key, count]) => `• ${monthLabel(key)}: ${count}`).join("\n") +
          `\n\nPasugiya dawas 7: ${last7} · Pasugiya dawas 30: ${last30}`,
      );
    }
    case "reply": {
      const categories = topCounts(replied.map((app) => app.reply_category ?? "reply"), 5);
      return reply(
        `Applications ${total}n ${replied.length}kata reply awa (${pct(replied.length, total)}).` +
          (categories.length
            ? `\n${categories.map(([name, count]) => `• ${name.replace(/_/g, " ")}: ${count}`).join("\n")}`
            : "") +
          `\nReply nathi ewa: ${total - replied.length}.`,
      );
    }
    case "followup": {
      const waiting = applications
        .filter(
          (app) =>
            !app.last_reply_at &&
            (app.status === "Applied" || app.status === "Screening") &&
            daysSince(app.applied_date, today) >= 7,
        )
        .slice(0, 8);
      if (waiting.length === 0) {
        return reply("Dawas 7kata wada reply nathuwa thiyena applications na. 👍");
      }
      return reply(
        `Me applications walata dawas 7kata wada reply awe na. Follow-up email ekak yawanna hoda welawa:`,
        waiting.map((app) => ({
          kind: "application" as const,
          id: app.id,
          company_name: app.company_name,
          job_title: app.job_title,
          status: app.status,
          date: app.applied_date,
          location: app.location,
          url: app.job_url,
        })),
      );
    }
    case "success": {
      return reply(
        `Applications ${total}:\n` +
          `• Interview / Offer: ${interviews} (${pct(interviews, total)})\n` +
          `• Offers: ${byStatus("Offer")} (${pct(byStatus("Offer"), total)})\n` +
          `• Rejected: ${byStatus("Rejected")} (${pct(byStatus("Rejected"), total)})\n` +
          `• Thama Applied / Screening: ${byStatus("Applied") + byStatus("Screening")}`,
      );
    }
    case "method": {
      const methods = topCounts(applications.map((app) => app.application_method ?? "website"));
      const lines = methods.map(([method, count]) => {
        const group = applications.filter((app) => (app.application_method ?? "website") === method);
        const groupInterviews = group.filter((app) => app.status === "Interview" || app.status === "Offer").length;
        return `• ${method}: ${count} (interview rate ${pct(groupInterviews, group.length)})`;
      });
      return reply(`Oya apply karapu widi:\n${lines.join("\n")}`);
    }
    case "advice": {
      const tips: string[] = [];
      const replyRate = replied.length / total;
      const waiting = applications.filter(
        (app) => !app.last_reply_at && app.status === "Applied" && daysSince(app.applied_date, today) >= 7,
      ).length;
      if (waiting > 0) tips.push(`Reply nathi applications ${waiting}kata follow-up email ekak yawanna.`);
      if (replyRate < 0.2) tips.push("Reply rate eka adu. Hama job ekatama ekama CV eka yawanne nathuwa, job eke skills walata CV eka tikak wenas karanna (job description eka mata paste karala match eka balanna).");
      const categories = topCounts(applications.map((app) => categorize(app.job_title)), 3);
      if (categories.length >= 3) tips.push(`Oya roles walata pathirila apply karanawa (${categories.map(([c]) => c).join(", ")}). Ekak hari dekak hari focus karala CV eka ekata hadanna.`);
      if (savedJobs.length > 0) tips.push(`Saved Jobs eke jobs ${savedJobs.length}k thiyenawa. Closing date ekata kalin ewata apply karanna.`);
      if (interviews > 0) tips.push(`Interview ${interviews}k labila thiyenawa. Ewa mona wage roles da kiyala balala, ewage wage jobs walata wadiyen apply karanna.`);
      return reply(tips.length ? `Oyage data anuwa tips:\n${tips.map((tip) => `• ${tip}`).join("\n")}` : "Dan oya hondata karagena yanawa! Digatama apply karanna. 💪");
    }
    default:
      return reply(
        `Mata eka hariyatama therenne na, eth oyage summary eka:\n` +
          `• Applications: ${total} · Reply awa: ${replied.length} · Interview/Offer: ${interviews}\n` +
          `• Saved jobs: ${savedJobs.length}\n\n` +
          `Mewa ahanna puluwan: "wadiyenma apply kale mona roles walatada?", "reply rate eka kiyada?", ` +
          `"follow-up karanna ona ewa", "wadiyenma apply kala masaya", "tips denna".`,
      );
  }
}
