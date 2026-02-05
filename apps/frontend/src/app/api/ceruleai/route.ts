import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ClientChatRole = "user" | "assistant";
type ClientChatMessage = { role: ClientChatRole; text: string };

function safeJson(v: unknown) {
  try {
    return JSON.stringify(v, null, 2);
  } catch {
    return String(v);
  }
}

function trimHistory(history: ClientChatMessage[], charBudget = 14000) {
  const out: ClientChatMessage[] = [];
  let used = 0;

  for (let i = history.length - 1; i >= 0; i--) {
    const m = history[i];
    const chunk = `${m.role}: ${m.text}\n`;
    if (used + chunk.length > charBudget) break;
    out.unshift(m);
    used += chunk.length;
  }
  return out;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));

  const userMessage: string = body?.message ?? "";
  const history: ClientChatMessage[] = Array.isArray(body?.history) ? body.history : [];
  const studioSnapshot = body?.studioSnapshot ?? {};
  const projectMemory = body?.projectMemory ?? {};

  if (!userMessage.trim()) {
    return NextResponse.json({ message: "Message is required" }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { message: "Server misconfigured: GEMINI_API_KEY missing" },
      { status: 500 }
    );
  }

  const modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  const systemInstruction = `
You are CeruleAI, the built-in assistant inside Cerulea Studio.

Rules:
- Do NOT mention words like "demo", "testing", "fake".
- Be helpful, practical, and concise.
- Use Studio context to answer.
- If context is missing, ask ONE clarifying question.
- Do not invent UI/features that don't exist.
`.trim();

  const trimmed = trimHistory(history, 14000);

  const conversationBlock = trimmed
    .map((m) => (m.role === "user" ? `User: ${m.text}` : `CeruleAI: ${m.text}`))
    .join("\n");

  const finalPrompt = `
${systemInstruction}

[PROJECT MEMORY]
${safeJson(projectMemory)}

[CURRENT STUDIO SNAPSHOT]
${safeJson(studioSnapshot)}

[RECENT CONVERSATION]
${conversationBlock}

[USER MESSAGE]
${userMessage}

Respond as CeruleAI:
`.trim();

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: modelName });

    const result = await model.generateContent(finalPrompt);
    const text = result.response.text() || "";

    return NextResponse.json({ reply: text });
  } catch (err: any) {
    return NextResponse.json(
      { message: typeof err?.message === "string" ? err.message : "Gemini request failed" },
      { status: 500 }
    );
  }
}
