import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/use-auth";
import { useEffect, useMemo, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { supabase } from "@/integrations/supabase/client";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Bot, Check, Copy, RotateCcw, Sparkles, User as UserIcon } from "lucide-react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageAction, MessageActions, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputBody, PromptInputSubmit, PromptInputTextarea } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { useI18n } from "@/lib/i18n";
import { CHAT_STORAGE_KEY, LEGACY_STORAGE_KEY, restoreMessages } from "@/lib/ai/history";
import { toast } from "sonner";

export const Route = createFileRoute("/ai-chat")({
  head: () => ({
    meta: [
      { title: "جبل AI | مساعدك الذكي في الأردن" },
      { name: "description", content: "اسأل جبل AI عن البناء والسوق الأردني والحسابات والمقارنات، واحصل على إجابات واضحة ومتدرجة مع حفظ محادثتك." },
      { property: "og:title", content: "جبل AI | مساعدك الذكي في الأردن" },
      { property: "og:description", content: "مساعد محاور يجيب بلغتك ولهجتك، ويوضح افتراضاته وحدود معلوماته." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AIChat,
});

function messageText(message: UIMessage) {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
}

function readableError(message?: string) {
  if (!message) return "";
  try {
    const parsed = JSON.parse(message) as { message?: unknown };
    return typeof parsed.message === "string" ? parsed.message : message;
  } catch {
    return message;
  }
}

function AIChat() {
  const { lang, t } = useI18n();
  const transport = useMemo(() => new DefaultChatTransport({
    api: "/api/chat",
    headers: async (): Promise<Record<string, string>> => {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      return token ? { Authorization: `Bearer ${token}` } : {};
    },
  }), []);
  const { messages, setMessages, sendMessage, regenerate, status, stop, error, clearError } = useChat({
    transport,
    experimental_throttle: 50,
  });
  const { user, loading: authLoading } = useAuth();
  const signedOut = !authLoading && !user;
  const [input, setInput] = useState("");
  const [restored, setRestored] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const generating = status === "submitted" || status === "streaming";

  useEffect(() => {
    try {
      const saved = restoreMessages(localStorage.getItem(CHAT_STORAGE_KEY));
      const legacy = saved.length ? [] : restoreMessages(localStorage.getItem(LEGACY_STORAGE_KEY));
      const initial = saved.length ? saved : legacy;
      if (initial.length) setMessages(initial);
      if (legacy.length) localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(legacy));
    } catch { /* Storage can be unavailable in private browsing. */ }
    setRestored(true);
  }, [setMessages]);

  useEffect(() => {
    if (!restored || generating) return;
    try {
      if (messages.length) localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages));
      else localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch { /* Keep the in-memory conversation when storage is full. */ }
  }, [messages, restored, generating]);

  const copy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success(lang === "ar" ? "تم نسخ الإجابة" : "Answer copied");
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast.error(lang === "ar" ? "تعذّر النسخ؛ حدّد النص وانسخه يدوياً" : "Could not copy; select the text manually");
    }
  };

  const reset = () => {
    if (generating) void stop();
    setMessages([]);
    clearError();
    setInput("");
    try {
      localStorage.removeItem(CHAT_STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch { /* ignore */ }
  };

  const suggestions = lang === "ar"
    ? ["كيف أقدّر كميات البناء لمشروعي؟", "قارن لي بين خيارين وأعطني معايير الاختيار", "ساعدني أراجع عرض سعر", "اكتب لي خطة عمل واضحة"]
    : ["How can I estimate materials for my project?", "Compare two options using clear criteria", "Help me review a quotation", "Write a clear action plan"];

  return (
    <Layout>
      <div className="container mx-auto max-w-4xl px-3 py-5 md:px-4 md:py-8">
        <div className="mb-4 text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-4 py-1.5 text-sm font-semibold text-accent">
            <Sparkles className="h-4 w-4" /> JABAL AI
          </div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{t("nav_ai")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {lang === "ar" ? "اسأل بأي موضوع، واحصل على جواب واضح بلغتك ولهجتك" : "Ask anything and get a clear answer in your language"}
          </p>
        </div>

        <section aria-label={lang === "ar" ? "محادثة جبل AI" : "JABAL AI conversation"} className="flex h-[70dvh] min-h-[30rem] flex-col overflow-hidden rounded-2xl border bg-card shadow-card">
          <div className="flex items-center justify-between border-b bg-muted/30 px-3 py-2">
            <span className="text-xs text-muted-foreground">{messages.length} {lang === "ar" ? "رسالة" : "messages"}</span>
            <Button variant="ghost" size="sm" onClick={reset} className="h-8 text-xs">
              <RotateCcw className="h-3.5 w-3.5" /> {lang === "ar" ? "محادثة جديدة" : "New chat"}
            </Button>
          </div>

          <Conversation className="min-h-0">
            <ConversationContent className="gap-5 p-3 md:p-5">
              {messages.length === 0 && (
                <div className="flex h-full min-h-48 flex-col items-center justify-center px-4 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-accent/10 text-accent"><Bot className="h-6 w-6" /></div>
                  <h2 className="font-semibold">{t("ai_welcome")}</h2>
                  <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">{lang === "ar" ? "اكتب سؤالك بالتفصيل، واذكر الأرقام أو عروض الأسعار التي تريد مني تحليلها." : "Write your question with any figures or quotations you want me to analyse."}</p>
                </div>
              )}

              {messages.map((message) => {
                const text = messageText(message);
                const isLast = message.id === messages.at(-1)?.id;
                return (
                  <Message key={message.id} from={message.role}>
                    <div className={`flex gap-2 ${message.role === "user" ? "flex-row-reverse" : ""}`}>
                      <div className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${message.role === "user" ? "bg-primary text-primary-foreground" : "bg-accent/10 text-accent"}`}>
                        {message.role === "user" ? <UserIcon className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
                      </div>
                      <MessageContent className="leading-7">
                        {message.role === "assistant" && !text && generating && isLast ? (
                          <Shimmer className="py-2 text-sm">{lang === "ar" ? "جبل AI يكتب الإجابة..." : "JABAL AI is writing..."}</Shimmer>
                        ) : message.role === "assistant" ? (
                          <MessageResponse className="prose-chat" isAnimating={generating && isLast}>{text}</MessageResponse>
                        ) : (
                          <p className="whitespace-pre-wrap">{text}</p>
                        )}
                      </MessageContent>
                    </div>
                    {message.role === "assistant" && text && !(generating && isLast) && (
                      <MessageActions className="ms-9">
                        <MessageAction label={lang === "ar" ? "نسخ الإجابة" : "Copy answer"} tooltip={lang === "ar" ? "نسخ الإجابة" : "Copy answer"} onClick={() => copy(text, message.id)}>
                          {copiedId === message.id ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                        </MessageAction>
                      </MessageActions>
                    )}
                  </Message>
                );
              })}
              {status === "submitted" && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground"><Bot className="h-4 w-4 text-accent" /><Shimmer>{lang === "ar" ? "جبل AI يفكر..." : "JABAL AI is thinking..."}</Shimmer></div>
              )}
            </ConversationContent>
            <ConversationScrollButton aria-label={lang === "ar" ? "الانتقال لأحدث رسالة" : "Scroll to latest message"} />
          </Conversation>

          {error && (
            <div role="alert" className="mx-3 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm">
              <span>{readableError(error.message) || (lang === "ar" ? "تعذّر إكمال الإجابة." : "The answer could not be completed.")}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => { clearError(); void regenerate(); }}>{lang === "ar" ? "إعادة المحاولة" : "Retry"}</Button>
            </div>
          )}

          {messages.length === 0 && (
            <div className="flex flex-wrap gap-2 px-3 pb-3">
              {suggestions.map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => setInput(suggestion)} className="rounded-full border bg-muted px-3 py-1.5 text-start text-xs transition-colors hover:border-accent/30 hover:bg-accent/10 hover:text-accent">
                  {suggestion}
                </button>
              ))}
            </div>
          )}

          {signedOut ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t p-3 text-sm">
            <span>{lang === "ar" ? "سجّل الدخول لتتحدث مع JABAL AI." : "Sign in to chat with JABAL AI."}</span>
            <Button asChild size="sm" className="bg-accent text-accent-foreground hover:bg-accent/90">
              <Link to="/auth" search={{ redirect: "/ai-chat" }}>{lang === "ar" ? "تسجيل الدخول" : "Sign in"}</Link>
            </Button>
          </div>
          ) : (
          <div className="border-t p-3">
            <PromptInput
              onSubmit={({ text }) => {
                const clean = text.trim();
                if (!clean || generating) return;
                clearError();
                setInput("");
                void sendMessage({ text: clean });
              }}
            >
              <PromptInputBody>
                <PromptInputTextarea
                  name="message"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder={t("ai_input")}
                  maxLength={8000}
                  rows={1}
                  className="max-h-32 min-h-11"
                  aria-label={lang === "ar" ? "اكتب رسالتك" : "Write your message"}
                />
                <PromptInputSubmit
                  status={status}
                  onStop={() => void stop()}
                  disabled={!generating && !input.trim()}
                  className="me-2 bg-accent text-accent-foreground hover:bg-accent/90"
                  aria-label={generating ? (lang === "ar" ? "إيقاف الإجابة" : "Stop answer") : (lang === "ar" ? "إرسال" : "Send")}
                />
              </PromptInputBody>
            </PromptInput>
          </div>
          )}
        </section>

        <p className="mt-3 text-center text-[11px] leading-5 text-muted-foreground">
          {lang === "ar" ? "قد يخطئ الذكاء الاصطناعي؛ راجع المعلومات الطبية والقانونية والمالية والأسعار المتغيرة مع مصدر موثوق." : "AI can make mistakes; verify medical, legal, financial and changing price information with a trusted source."}
        </p>
      </div>
    </Layout>
  );
}
