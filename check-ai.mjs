// npm run check:ai: does the key in .env.local work? It asks Haiku one small thing the way app/api/classes/teacher.ts does, and never shows the key.
import Anthropic from "@anthropic-ai/sdk";

const stop = (why) => {
  console.error(`✖ ${why}`);
  process.exit(1);
};
const key = process.env.ANTHROPIC_API_KEY;
if (!key) stop("There is no key yet. Paste it in the file .env.local, after ANTHROPIC_API_KEY=");
if (key !== key.trim() || /["'\s]/.test(key)) stop("There are spaces or quotes in the key in .env.local. Take them out.");

try {
  const answer = await new Anthropic({ maxRetries: 2, timeout: 60_000 }).messages.create({
    model: "claude-haiku-5-5",
    max_tokens: 2000,
    output_config: { effort: "low", format: { type: "json_schema", schema: { type: "object", properties: { sum: { type: "integer" } }, required: ["sum"], additionalProperties: false } } },
    messages: [{ role: "user", content: "What is 17 + 25?" }],
  });
  const { sum } = JSON.parse(answer.content.map((block) => (block.type === "text" ? block.text : "")).join(""));
  if (sum !== 42) stop(`Claude answered, but strangely: ${sum}`);
  console.log("✔ The key works, and Haiku answers. Start the server again, so that it reads the key.");
} catch (error) {
  const { status, type, apiMessage } = error;
  if (status === 401) stop("The key isn't right. Copy it again, all of it, from https://platform.claude.com");
  if (status === 402 || type === "billing_error" || /credit balance/i.test(apiMessage ?? "")) stop("The key is right, but there is no credit. Add some under Billing at https://platform.claude.com");
  if (status === 403 || status === 404) stop("This key may not use claude-haiku-5-5. Look at its workspace at https://platform.claude.com");
  if (status === 429) stop("The key works, but it asked too much just now. Try again in a minute.");
  stop(status ? `Claude says ${status} ${type ?? ""}: ${apiMessage ?? ""}` : `Can't reach Claude: ${error.message}`);
}
