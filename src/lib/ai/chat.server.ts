import { convertToModelMessages, streamText, validateUIMessages } from "ai";
import { z } from "zod";
import { createLovableAiGatewayProvider, withLovableAiGatewayRunIdHeader } from "./gateway-helpers.server.ts";
import { jabalSystemPrompt } from "./prompt.server";
import { aiFailure } from "./errors";

const requestSchema = z.object({ messages: z.array(z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  parts: z.array(z.object({ type: z.enum(["text", "reasoning"]), text: z.string() })),
})) });

export async function handleJabalChat(request: Request): Promise<Response> {
  let messages;
  try {
    const body = await request.text();
    if (body.length > 300_000) return Response.json({ message: "المحادثة طويلة جداً؛ ابدأ محادثة جديدة أو اختصر الرسالة." }, { status: 413 });
    const input = requestSchema.parse(JSON.parse(body));
    if (!input.messages.length || input.messages.at(-1)?.role !== "user") {
      return Response.json({ message: "أرسل سؤالاً لبدء الإجابة." }, { status: 400 });
    }
    messages = await validateUIMessages({ messages: input.messages });
  } catch {
    return Response.json({ message: "بيانات المحادثة غير صالحة." }, { status: 400 });
  }

  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) return Response.json({ message: "اتصال المساعد غير مهيأ. يرجى التواصل مع إدارة جبل." }, { status: 401 });

  try {
    const gateway = createLovableAiGatewayProvider(apiKey, undefined, { baseURL: "https://ai.gateway.lovable.dev/v1" });
    const result = streamText({
      model: gateway("google/gemini-2.5-pro"),
      system: jabalSystemPrompt(),
      messages: await convertToModelMessages(messages),
      abortSignal: request.signal,
      maxRetries: 0,
    });

    const response = result.toUIMessageStreamResponse({
      originalMessages: messages,
      sendReasoning: false,
      onError: (error) => aiFailure(error).message,
      headers: { "Cache-Control": "no-store, no-transform" },
    });
    return await withLovableAiGatewayRunIdHeader(response, gateway);
  } catch (error) {
    const failure = aiFailure(error);
    return Response.json({ message: failure.message }, { status: failure.status });
  }
}
