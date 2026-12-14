import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { introLogo, introLetters } from "@/lib/intro-assets";

type Phase = "pending" | "intro" | "short" | "out" | "done";

/** The uploaded dashboard's intro, once per tab, without its auth or data code. */
export function EntryAnimation({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("pending");
  const [longIntro, setLongIntro] = useState(false);

  useEffect(() => {
    let disposed = false;
    let started = false;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) {
      setPhase("done");
      return;
    }
    let firstVisit = true;
    try {
      firstVisit = !sessionStorage.getItem("jabal_intro");
      sessionStorage.setItem("jabal_intro", "1");
    } catch {
      // Storage restrictions must never prevent access to the site.
    }
    // Start every animation only after the original artwork is decoded.
    // Starting the exit timer before React paints shortened the visible sequence.
    const artwork = [introLogo, ...introLetters].map(src => {
      const image = new Image();
      image.src = src;
      return image.decode().catch(() => undefined);
    });
    const fallback = window.setTimeout(start, 1500);
    function start() {
      if (disposed || started) return;
      started = true;
      window.clearTimeout(fallback);
      setLongIntro(firstVisit);
      setPhase(motion.matches ? "done" : firstVisit ? "intro" : "short");
    }
    void Promise.all(artwork).then(start);
    const onMotionChange = () => {
      if (motion.matches) setPhase("done");
    };
    motion.addEventListener("change", onMotionChange);
    return () => {
      disposed = true;
      window.clearTimeout(fallback);
      motion.removeEventListener("change", onMotionChange);
    };
  }, []);

  useEffect(() => {
    if (phase !== "out") return;
    const timer = window.setTimeout(() => setPhase("done"), longIntro ? 700 : 400);
    return () => window.clearTimeout(timer);
  }, [phase, longIntro]);

  const blocking = phase !== "done" && phase !== "out";
  useEffect(() => {
    if (phase === "done") return;
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = previousOverflow; };
  }, [phase === "done"]);

  return (
    <>
      <div inert={blocking} className={blocking ? "entry-content-waiting" : undefined}>
        {children}
      </div>
      {phase !== "done" && (
        <div
          className={`entry-splash ${longIntro ? "entry-intro" : "entry-short"} ${phase === "out" ? "entry-out" : ""} ${phase === "pending" ? "entry-pending" : ""}`}
          data-phase={phase}
          onAnimationEnd={event => {
            if (event.target !== event.currentTarget) return;
            if (phase === "intro" || phase === "short") setPhase("out");
          }}
        >
          <div role="status" aria-label="جاري التحميل / Loading JABAL" className="sr-only" />
          <div className="entry-stage" aria-hidden="true">
            <div className="entry-icon"><img src={introLogo} alt="" fetchPriority="high" /></div>
            <div className="entry-word">
              {introLetters.map((src, index) => <img key={src} src={src} alt="" className={`entry-letter entry-letter-${index}`} />)}
            </div>
          </div>
          <div className="entry-disc" aria-hidden="true"><i /></div>
          <div className="entry-expand" aria-hidden="true" />
          <div className="entry-progress" aria-hidden="true"><i /></div>
          {blocking && (
            <Button variant="ghost" className="entry-skip" onClick={() => setPhase("out")} aria-label="تخطي المقدمة / Skip introduction">
              <span className="sr-only">تخطي المقدمة / Skip introduction</span>
            </Button>
          )}
        </div>
      )}
    </>
  );
}