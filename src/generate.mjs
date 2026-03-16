#!/usr/bin/env node
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });
const MESHY_BASE = "https://api.meshy.ai";

const apiKey = process.env.MESHY_API_KEY;
if (!apiKey) {
  console.error("Missing MESHY_API_KEY. Copy .env.example to .env and set the key.");
  process.exit(1);
}

const configPath = path.join(__dirname, "config.json");
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
const { batchSize = 5, aiModel, aspectRatio, outputDir, promptSuffix, prompts } = config;

function buildPrompt(item) {
  const suffix = (promptSuffix || "").trim();
  return suffix ? `${item.prompt}, ${suffix}` : item.prompt;
}

const outDir = path.isAbsolute(outputDir) ? outputDir : path.join(__dirname, "..", outputDir);
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

async function createTask(prompt, model = aiModel, ratio = aspectRatio) {
  const body = { ai_model: model, prompt };
  if (ratio) body.aspect_ratio = ratio;
  const res = await fetch(`${MESHY_BASE}/openapi/v1/text-to-image`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Create task failed ${res.status}: ${t}`);
  }
  const data = await res.json();
  return data.result;
}

async function getTask(taskId) {
  const url = `${MESHY_BASE}/openapi/v1/text-to-image/${taskId}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Get task failed ${res.status} for ${url}: ${text}`);
  }
  return res.json();
}

async function pollUntilDone(taskId, label) {
  const intervalMs = 3000;
  for (;;) {
    const task = await getTask(taskId);
    const { status, progress, task_error } = task;
    if (status === "SUCCEEDED") return task;
    if (status === "FAILED" || status === "CANCELED") {
      throw new Error(`Task ${label} ${status}: ${task_error?.message || "unknown"}`);
    }
    console.log(`  [${label}] ${status} ${progress ?? 0}%`);
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

async function downloadImage(url, filePath) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(filePath, buf);
}

function chunks(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function run() {
  console.log(`Prompts: ${prompts.length}, batch size: ${batchSize}`);
  const batches = chunks(prompts, batchSize);

  for (let b = 0; b < batches.length; b++) {
    const batch = batches[b];
    console.log(`\n--- Batch ${b + 1}/${batches.length} (${batch.length} tasks) ---`);

    const taskIds = [];
    for (const item of batch) {
      try {
        const fullPrompt = buildPrompt(item);
        const taskId = await createTask(fullPrompt);
        taskIds.push({ taskId, slug: item.id, prompt: fullPrompt });
        console.log(`  Created: ${item.id} -> ${taskId}`);
      } catch (e) {
        console.error(`  Create failed for ${item.id}:`, e.message);
      }
    }

    const pollPromises = taskIds.map(({ taskId, slug }) =>
      pollUntilDone(taskId, slug).then((task) => ({ ...task, slug }))
    );
    const results = await Promise.all(pollPromises);

    for (const task of results) {
      const meta = taskIds.find((t) => t.taskId === task.id);
      const slug = meta?.slug || task.id;
      const urls = task.image_urls || [];
      for (let i = 0; i < urls.length; i++) {
        const ext = path.extname(new URL(urls[i]).pathname) || ".png";
        const name = urls.length > 1 ? `${slug}-${i + 1}${ext}` : `${slug}${ext}`;
        const filePath = path.join(outDir, name);
        await downloadImage(urls[i], filePath);
        console.log(`  Saved: ${name}`);
      }
    }
  }

  console.log(`\nDone. Output directory: ${outDir}`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
