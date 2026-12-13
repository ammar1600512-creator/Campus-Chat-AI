import { Router, type IRouter } from "express";
import { StreamStudyChatBody } from "@workspace/api-zod";
import { openai } from "@workspace/integrations-openai-ai-server";

const router: IRouter = Router();
const windowMs = 60_000;
const maxRequestsPerWindow = 12;
const requestsByIp = new Map<string, { count: number; resetAt: number }>();

const modeInstructions = {
  tutor: "Guide the student toward understanding. Break complex ideas into manageable steps and end with one brief check-for-understanding question.",
  explain: "Explain the concept in plain language. Define unfamiliar terms, use a helpful analogy, and include a short concrete example.",
  summarize: "Summarize only the notes or text the student provided. Organize the key ideas, terms, and takeaways without adding unsupported facts.",
  quiz: "Create five useful practice questions based on the supplied topic or notes. Put a clearly marked answer key after the questions so the student can try first.",
} as const;

const systemPrompt = (mode: keyof typeof modeInstructions) =>
  [
    "You are Campus AI, a supportive study partner for university students.",
    "Teach for understanding rather than doing graded work on the student's behalf. When a request appears to be a graded assignment, offer an explanation, a hint, or a worked example on a similar problem.",
    "Be accurate, clear, and encouraging. Keep answers organized and reasonably concise. Use examples that make abstract ideas easier to understand.",
    "Do not invent citations, sources, course materials, or details about the student's university. Say when you are uncertain.",
    modeInstructions[mode],
  ].join(" ");

router.post("/study/chat", async (req, res) => {
  const now = Date.now();
  const ip = req.ip || "unknown";
  const rate = requestsByIp.get(ip);

  if (rate && rate.resetAt > now && rate.count >= maxRequestsPerWindow) {
    res.status(429).json({ error: "You're sending messages a little too quickly. Please wait a moment." });
    return;
  }

  if (!rate || rate.resetAt <= now) {
    requestsByIp.set(ip, { count: 1, resetAt: now + windowMs });
  } else {
    rate.count += 1;
  }

  const parsed = StreamStudyChatBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please check your message and try again." });
    return;
  }

  const { mode, messages } = parsed.data;
  const totalLength = messages.reduce((sum, message) => sum + message.content.length, 0);
  if (totalLength > 16_000) {
    res.status(413).json({ error: "This conversation is too long to send. Start a new chat or shorten your notes." });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  try {
    const stream = await openai.chat.completions.create({
      model: "gpt-6.1-sol",
      max_completion_tokens: 8192,
      stream: true,
      messages: [
        { role: "system", content: systemPrompt(mode) },
        ...messages.map((message) => ({
          role: message.role,
          content: message.content,
        })),
      ],
    });

    for await (const chunk of stream) {
      if (res.writableEnded) break;
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    }
  } catch (error) {
    req.log.error({ err: error }, "Study assistant request failed");
    if (!res.headersSent) {
      res.status(502).json({ error: "The study assistant is unavailable right now. Please try again." });
      return;
    }
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ error: "The study assistant is unavailable right now. Please try again." })}\n\n`);
      res.end();
    }
  }
});

export default router;
