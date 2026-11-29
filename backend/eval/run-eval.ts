/**
 * Measures whether retrieval (RAG) improves the analysis.
 *
 * Each case pairs a resolved past incident whose fix depends on company-specific
 * knowledge (an internal host, config key, file or tool) with a reworded
 * recurrence, often in another language. The new ticket never mentions that
 * knowledge, so the model can only produce it by retrieving the past incident.
 *
 * Every case is analyzed twice with the production services:
 *   baseline: no knowledge base
 *   rag:      knowledge base containing all past incidents (others act as distractors)
 *
 * Usage:  npm run eval            (needs GEMINI_API_KEY in backend/.env)
 *         EVAL_LIMIT=3 npm run eval
 *         EVAL_FRESH=1 npm run eval  (ignore saved progress)
 *
 * Cost: 2 generate calls per case (24 for the full set) plus embeddings.
 * Progress is saved after every case, so a run that hits the Gemini free-tier
 * daily quota (20 requests/day) resumes where it stopped on the next run.
 */
import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import { AnalysisService } from '../src/analysis/analysis.service';
import { EmbeddingService } from '../src/knowledge-base/embedding.service';
import { KnowledgeBaseService } from '../src/knowledge-base/knowledge-base.service';

interface Case {
  id: string;
  history: {
    ticket_id: string;
    title: string;
    description: string;
    logs: string[];
    resolution: string[];
    category: string;
    severity: string;
  };
  probe: { language: string; title: string; description: string; logs: string[] };
  expected: { category: string[]; keywords: string[] };
}

interface ModeResult {
  category: string;
  categoryCorrect: boolean;
  knowledgeHit: boolean;
  retrieved: string[];
}

const DELAY_MS = Number(process.env.EVAL_DELAY_MS ?? 4000);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class DailyQuotaError extends Error {}

/** Retries per-minute rate limits and transient errors with backoff. */
async function withRetry<T>(label: string, fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      const msg = String(err?.message ?? err);
      // A per-day quota won't recover by waiting minutes: stop immediately.
      if (/PerDay|per day/i.test(msg)) throw new DailyQuotaError(msg);
      const transient = /429|quota|exhausted|503|overloaded|malformed/i.test(msg);
      if (!transient || attempt >= 5) throw err;
      const wait = 15000 * attempt;
      console.log(`  ${label}: ${msg.slice(0, 80)}... retrying in ${wait / 1000}s`);
      await sleep(wait);
    }
  }
}

async function main() {
  if (!process.env.GEMINI_API_KEY) {
    console.error('GEMINI_API_KEY is not set (backend/.env).');
    process.exit(1);
  }

  const all: Case[] = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'dataset.json'), 'utf8'),
  );
  const cases = process.env.EVAL_LIMIT
    ? all.slice(0, Number(process.env.EVAL_LIMIT))
    : all;

  // Real embedding service, cached so each text is embedded once.
  const embeddings = new EmbeddingService();
  const cache = new Map<string, number[]>();
  const embed = embeddings.generateEmbedding.bind(embeddings);
  embeddings.generateEmbedding = async (text: string) => {
    if (!cache.has(text)) {
      cache.set(text, await withRetry('embed', () => embed(text)));
    }
    return cache.get(text)!;
  };

  // Knowledge base of every past incident, as verified entries. All cases
  // share it, so each probe has to pick its own incident out of 11 distractors.
  console.log(`Embedding ${all.length} past incidents...`);
  const kbEntries: any[] = [];
  for (const c of all) {
    const h = c.history;
    kbEntries.push({
      ...h,
      detected_language: 'English',
      verified: true,
      embedding: await embeddings.generateEmbedding(
        embeddings.prepareTicketText(h.title, h.description, h.logs),
      ),
    });
  }
  const repo: any = { find: async () => kbEntries };
  const kb = new KnowledgeBaseService(repo, embeddings);
  const noKb: any = { findSimilar: async () => [] };

  const rag = new AnalysisService(kb);
  const baseline = new AnalysisService(noKb);

  const score = (c: Case, a: any): ModeResult => {
    const text = [a.summary, a.root_cause, ...(a.resolution ?? [])]
      .join(' ')
      .toLowerCase();
    return {
      category: a.category,
      categoryCorrect: c.expected.category.includes(a.category),
      knowledgeHit: c.expected.keywords.some((k) => text.includes(k.toLowerCase())),
      retrieved: (a.similar_tickets ?? []).map((s: any) => s.ticket_id),
    };
  };

  // Saved progress, keyed by model + case + mode, so reruns skip finished work.
  const model = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
  const outDir = path.join(__dirname, 'results');
  const progressFile = path.join(outDir, 'progress.json');
  fs.mkdirSync(outDir, { recursive: true });
  const progress: Record<string, ModeResult> =
    !process.env.EVAL_FRESH && fs.existsSync(progressFile)
      ? JSON.parse(fs.readFileSync(progressFile, 'utf8'))
      : {};
  const runMode = async (
    c: Case,
    mode: 'baseline' | 'rag',
    service: AnalysisService,
  ): Promise<ModeResult> => {
    const key = `${model}|${c.id}|${mode}`;
    if (progress[key]) return progress[key];
    const p = c.probe;
    const analysis = await withRetry(mode, () =>
      service.analyzeTicket(p.title, p.description, p.logs, 0),
    );
    progress[key] = score(c, analysis);
    fs.writeFileSync(progressFile, JSON.stringify(progress, null, 2));
    await sleep(DELAY_MS);
    return progress[key];
  };

  const rows: { case: Case; baseline: ModeResult; rag: ModeResult }[] = [];
  try {
    for (const [i, c] of cases.entries()) {
      console.log(`[${i + 1}/${cases.length}] ${c.id} (${c.probe.language})`);
      rows.push({
        case: c,
        baseline: await runMode(c, 'baseline', baseline),
        rag: await runMode(c, 'rag', rag),
      });
    }
  } catch (err) {
    if (!(err instanceof DailyQuotaError)) throw err;
    console.error(
      `
Stopped: the Gemini daily quota is used up. ${rows.length} of ${cases.length} cases are saved;` +
        `
run \`npm run eval\` again after the quota resets to finish the rest.`,
    );
    process.exit(2);
  }

  // ── report ────────────────────────────────────────────────────────────────
  const n = rows.length;
  const pct = (k: number) => `${Math.round((k / n) * 100)}%`.padStart(4);
  const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;

  const summary = {
    cases: n,
    retrieval_hit_at_1: count((r) => r.rag.retrieved[0] === r.case.history.ticket_id),
    retrieval_hit_at_3: count((r) => r.rag.retrieved.includes(r.case.history.ticket_id)),
    knowledge_baseline: count((r) => r.baseline.knowledgeHit),
    knowledge_rag: count((r) => r.rag.knowledgeHit),
    category_baseline: count((r) => r.baseline.categoryCorrect),
    category_rag: count((r) => r.rag.categoryCorrect),
  };

  const mark = (b: boolean) => (b ? '✓' : '·');
  console.log('\ncase              lang        retrieved  knowledge(base/rag)  category(base/rag)');
  for (const r of rows) {
    const top = r.rag.retrieved[0] === r.case.history.ticket_id ? 'top-1' : r.rag.retrieved.includes(r.case.history.ticket_id) ? 'top-3' : 'miss';
    console.log(
      `${r.case.id.padEnd(18)}${r.case.probe.language.padEnd(12)}${top.padEnd(11)}` +
        `${mark(r.baseline.knowledgeHit)} / ${mark(r.rag.knowledgeHit)}`.padEnd(21) +
        `${mark(r.baseline.categoryCorrect)} / ${mark(r.rag.categoryCorrect)}`,
    );
  }

  console.log(`
Results over ${n} cases (model: ${model})
  Retrieval: correct past incident ranked first   ${pct(summary.retrieval_hit_at_1)}   in top 3 ${pct(summary.retrieval_hit_at_3)}
  Company-specific fix recovered                  baseline ${pct(summary.knowledge_baseline)}  ->  RAG ${pct(summary.knowledge_rag)}
  Category correct                                baseline ${pct(summary.category_baseline)}  ->  RAG ${pct(summary.category_rag)}
`);

  fs.writeFileSync(
    path.join(outDir, 'latest.json'),
    JSON.stringify(
      {
        ran_at: new Date().toISOString(),
        model,
        summary,
        cases: rows.map((r) => ({ id: r.case.id, language: r.case.probe.language, baseline: r.baseline, rag: r.rag })),
      },
      null,
      2,
    ),
  );
  console.log('Saved eval/results/latest.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
