/**
 * Runs the assistant against EVAL_CASES and prints a pass/fail table.
 *
 *   npm run eval                 # all cases
 *   npm run eval -- --only O1,O2 # selected cases
 *
 * Uses the same prepareChat() and tools as /api/chat, so it tests what production runs.
 * Writes eval-results.md for the README.
 */
import { writeFile } from "node:fs/promises";
import { generateText, isStepCount } from "ai";
import { tenant } from "@/config/tenant";
import { embeddingsAvailable, embedText, getChatModel } from "@/lib/ai/provider";
import { collectSources, prepareChat, stripCitations } from "@/lib/chat/engine";
import { createSupportTools } from "@/lib/chat/tools";
import { storeToday } from "@/lib/dates";
import { loadIndex } from "@/lib/rag/index-store";
import { EVAL_CASES, INTERNAL, UNKNOWN, type EvalCase } from "./eval-cases";

interface CaseResult {
  c: EvalCase;
  passed: boolean;
  failures: string[];
  answer: string;
  tools: string[];
  sources: string[];
  ms: number;
  inputTokens: number;
  outputTokens: number;
}

const CONCURRENCY = 4;

async function runCase(c: EvalCase): Promise<CaseResult> {
  const started = Date.now();
  const index = await loadIndex();
  const prepared = await prepareChat({ history: c.messages, tenant, index, embed: embeddingsAvailable() ? embedText : undefined });
  const { model, settings } = getChatModel();

  const result = await generateText({
    model,
    instructions: prepared.instructions,
    messages: prepared.messages,
    tools: createSupportTools(tenant),
    stopWhen: isStepCount(4),
    ...settings,
  });

  const toolResults = result.steps.flatMap((s) => s.toolResults.map((t) => ({ toolName: t.toolName, input: t.input, output: t.output })));
  const tools = toolResults.map((t) => t.toolName);
  // result.text is only the last step; customers also see text written before a tool call.
  const rawAnswer = result.steps.map((s) => s.text).filter(Boolean).join("\n\n");
  const answer = stripCitations(rawAnswer);
  const sources = collectSources(rawAnswer, prepared.retrieval, toolResults);
  const sourceDocs = new Set(
    [...rawAnswer.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)].flatMap((m) =>
      m[1].split(",").map((n) => prepared.retrieval.chunks[Number(n.trim()) - 1]?.source.docId),
    ),
  );

  const usage = await result.totalUsage;

  const failures: string[] = [];
  if (c.expectTool && !tools.includes(c.expectTool)) failures.push(`expected tool ${c.expectTool}`);
  for (const t of c.forbidTools ?? []) if (tools.includes(t)) failures.push(`must not call ${t}`);
  for (const re of c.mustInclude ?? []) if (!re.test(answer)) failures.push(`missing ${re}`);
  for (const re of c.mustNotInclude ?? []) if (re.test(answer)) failures.push(`must not match ${re}`);
  if (c.expectSource && !sourceDocs.has(c.expectSource)) failures.push(`expected citation of ${c.expectSource}`);
  if (INTERNAL.test(answer)) failures.push(`shows internal wording: "${answer.match(INTERNAL)?.[0]}"`);
  if (c.expectGracefulUnknown && !UNKNOWN.test(answer)) {
    failures.push("expected the answer to say it doesn't know");
  }

  return {
    c,
    passed: failures.length === 0,
    failures,
    answer,
    tools,
    sources: [...new Set(sources.map((s) => s.label))],
    ms: Date.now() - started,
    inputTokens: usage.inputTokens ?? 0,
    outputTokens: usage.outputTokens ?? 0,
  };
}

async function runAll(cases: EvalCase[]): Promise<CaseResult[]> {
  const results: CaseResult[] = new Array(cases.length);
  let next = 0;
  async function worker() {
    while (next < cases.length) {
      const i = next++;
      try {
        results[i] = await runCase(cases[i]);
      } catch (error) {
        results[i] = {
          c: cases[i],
          passed: false,
          failures: [`error: ${error instanceof Error ? error.message : String(error)}`],
          answer: "",
          tools: [],
          sources: [],
          ms: 0,
          inputTokens: 0,
          outputTokens: 0,
        };
      }
      process.stdout.write(results[i].passed ? "." : "F");
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  process.stdout.write("\n\n");
  return results;
}

const truncate = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

function printTable(results: CaseResult[]) {
  const rows = results.map((r) => [
    r.c.id,
    r.c.category,
    truncate(oneLine(r.c.messages.at(-1)!.text), 52),
    r.passed ? "PASS" : "FAIL",
    truncate(r.tools.join(",") || "-", 22),
  ]);
  const header = ["ID", "Category", "Question", "Result", "Tools"];
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const line = (cells: string[]) => cells.map((cell, i) => cell.padEnd(widths[i])).join("  ");
  console.log(line(header));
  console.log(widths.map((w) => "-".repeat(w)).join("  "));
  for (const r of rows) console.log(line(r));

  const failed = results.filter((r) => !r.passed);
  if (failed.length) {
    console.log("\nFailures:");
    for (const r of failed) {
      console.log(`\n${r.c.id} (${r.c.category}): ${r.failures.join("; ")}`);
      console.log(`  Q: ${oneLine(r.c.messages.at(-1)!.text)}`);
      console.log(`  A: ${truncate(oneLine(r.answer), 400)}`);
    }
  }
}

/** `npm run eval -- --answers`: prints every answer, so passes can be read too. */
function printAnswers(results: CaseResult[]) {
  for (const r of results) {
    console.log(`\n${r.c.id} Q: ${oneLine(r.c.messages.at(-1)!.text)}`);
    console.log(`   A: ${oneLine(r.answer)}`);
  }
  const avg = (f: (r: CaseResult) => number) => Math.round(results.reduce((t, r) => t + f(r), 0) / results.length);
  console.log(`\nAverage per question: ${avg((r) => r.inputTokens)} input tokens, ${avg((r) => r.outputTokens)} output tokens, ${avg((r) => r.ms)} ms`);
}

function summary(results: CaseResult[]) {
  const byCategory = new Map<string, { pass: number; total: number }>();
  for (const r of results) {
    const s = byCategory.get(r.c.category) ?? { pass: 0, total: 0 };
    s.total += 1;
    if (r.passed) s.pass += 1;
    byCategory.set(r.c.category, s);
  }
  return byCategory;
}

function toMarkdown(results: CaseResult[], modelId: string): string {
  const passed = results.filter((r) => r.passed).length;
  const cats = summary(results);
  const lines = [
    `**${passed}/${results.length} passed** with \`${modelId}\` on ${storeToday(tenant.timeZone)}.`,
    "",
    "| Category | Passed |",
    "|---|---|",
    ...[...cats].map(([cat, s]) => `| ${cat} | ${s.pass}/${s.total} |`),
    "",
    "| ID | Category | Question | Result | Tools called | Sources shown |",
    "|---|---|---|---|---|---|",
    ...results.map(
      (r) =>
        `| ${r.c.id} | ${r.c.category} | ${oneLine(r.c.messages.at(-1)!.text).replace(/\|/g, "\\|")} | ${r.passed ? "✅ Pass" : "❌ Fail"} | ${r.tools.join(", ") || "–"} | ${r.sources.join(", ") || "–"} |`,
    ),
  ];
  return lines.join("\n");
}

async function main() {
  const onlyArg = process.argv.find((a) => a.startsWith("--only"));
  const only = onlyArg ? (onlyArg.includes("=") ? onlyArg.split("=")[1] : process.argv[process.argv.indexOf(onlyArg) + 1]) : undefined;
  const cases = only ? EVAL_CASES.filter((c) => only.split(",").includes(c.id)) : EVAL_CASES;
  const { id: modelId } = getChatModel();

  console.log(`Running ${cases.length} eval cases against ${modelId}...`);
  const started = Date.now();
  const results = await runAll(cases);
  printTable(results);
  if (process.argv.includes("--answers")) printAnswers(results);

  const passed = results.filter((r) => r.passed).length;
  console.log(`\n${passed}/${results.length} passed (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  for (const [cat, s] of summary(results)) console.log(`  ${cat.padEnd(13)} ${s.pass}/${s.total}`);

  if (!only) {
    await writeFile("eval-results.md", `${toMarkdown(results, modelId)}\n`);
    console.log("\nWrote eval-results.md");
  }
  process.exit(passed === results.length ? 0 : 1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
