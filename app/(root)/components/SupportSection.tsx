"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, X } from "lucide-react";
import { useFormRelay, widgetClass } from "@/app/(root)/components/useFormRelay";
import { poke } from "@/app/(root)/poke-action";

const COFFEE_URL = "https://buymeacoffee.com/tnma";

const buttonClass =
  "inline-flex w-full items-center justify-center gap-1 border border-gray-300 px-3 py-2 text-base md:text-sm font-light text-black cursor-pointer transition-colors hover:border-black hover:bg-black hover:text-white";

type Point = { x: number; y: number };
type Sketch = { line: string; heads: [string, string]; ring: string };
type Arrow = Omit<Sketch, "ring">;

const cubic = (t: number, a: number, b: number, c: number, d: number) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};

const fmt = (p: Point) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;

/**
 * A hand-drawn-looking arrow along the curve start → end (bent by c1, c2),
 * with a slight wobble along it and a lopsided head, like a pen stroke.
 */
function sketchArrow(start: Point, c1: Point, c2: Point, end: Point): Arrow {
  const dx = end.x - start.x;

  // The chord's normal, to wobble the line across it.
  const len = Math.hypot(dx, end.y - start.y) || 1;
  const normal = { x: -(end.y - start.y) / len, y: dx / len };
  const steps = 48;
  const points: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const wobble = (Math.sin(i * 2.1) * 0.8 + Math.sin(i * 0.7 + 0.5) * 0.7) * Math.sin(Math.PI * t);
    points.push({
      x: cubic(t, start.x, c1.x, c2.x, end.x) + normal.x * wobble,
      y: cubic(t, start.y, c1.y, c2.y, end.y) + normal.y * wobble,
    });
  }

  const angle = Math.atan2(end.y - c2.y, end.x - c2.x);
  const size = Math.min(1, len / 120);
  const barb = (length: number, turn: number) => ({
    x: end.x + length * Math.cos(angle + Math.PI + turn),
    y: end.y + length * Math.sin(angle + Math.PI + turn),
  });

  return {
    line: points.map((p, i) => `${i ? "L" : "M"}${fmt(p)}`).join(" "),
    heads: [
      `M${fmt(end)} L${fmt(barb(8 + 6 * size, -0.5))}`,
      `M${fmt(end)} L${fmt(barb(6 + 5 * size, 0.42))}`,
    ],
  };
}

/**
 * A hand-drawn loop around an ellipse (centre c, radii rx, ry): started at the
 * top, a little past where a compass would, going round once and overshooting,
 * drifting outwards so the ends don't meet, like a pen circling something.
 */
function sketchRing(c: Point, rx: number, ry: number): string {
  const steps = 72;
  const from = -Math.PI / 2 - 0.35;
  const sweep = Math.PI * 2 + 0.55;
  const points: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = from + sweep * t;
    const f = 1 + 0.035 * Math.sin(3 * a + 1) + 0.08 * t;
    points.push({ x: c.x + rx * f * Math.cos(a), y: c.y + ry * f * Math.sin(a) });
  }
  return points.map((p, i) => `${i ? "L" : "M"}${fmt(p)}`).join(" ");
}

/** The drawing from the button (a) to the social icons (b): a loop round the
 * icons, and an arrow onto the loop. With room between them (wide screens)
 * the arrow leaves the button's right end, arcs up and comes down onto the
 * loop's left side; without (phones), it curls out of the button's right end
 * and down onto the loop's top. */
function arrowBetween(a: DOMRect, b: DOMRect): Sketch {
  const centre = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  const rx = b.width / 2 + 12;
  const ry = b.height / 2 + 14;
  const ring = sketchRing(centre, rx, ry);
  const start = { x: a.right + 10, y: a.top + a.height / 2 };
  const room = b.left - a.right;
  if (room >= 80) {
    const end = { x: centre.x - rx - 7, y: centre.y };
    const dx = end.x - start.x;
    const lift = Math.max(40, dx * 0.22);
    const arrow = sketchArrow(
      start,
      { x: start.x + dx * 0.35, y: Math.min(start.y, end.y) - lift },
      { x: end.x - Math.max(30, dx * 0.2), y: end.y - lift * 0.35 },
      end
    );
    return { ...arrow, ring };
  }
  const curlStart = { x: a.right + 4, y: start.y };
  const end = { x: centre.x, y: centre.y - ry - 7 };
  const arrow = sketchArrow(
    curlStart,
    { x: curlStart.x + room * 0.9, y: curlStart.y + 6 },
    { x: end.x, y: end.y - Math.max(24, (end.y - curlStart.y) * 0.5) },
    end
  );
  return { ...arrow, ring };
}

/**
 * The arrow from the "Follow my socials" button to the social icons on the
 * right, and a loop round them, drawn over the page (so the reel window's edge doesn't cut it off)
 * and kept in place as the page moves. It hides once Support starts rolling
 * away.
 */
const SocialsArrow = ({ from }: { from: React.RefObject<HTMLElement | null> }) => {
  const [sketch, setSketch] = useState<Sketch | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let frame = 0;
    let last = "";
    const place = () => {
      const button = from.current;
      const socials = document.querySelector("[data-socials]");
      // On its way out (see HomeContent), or not on the page: no arrow.
      const gone = !button || !socials || button.closest('[aria-hidden="true"]');
      const a = button?.getBoundingClientRect();
      const b = socials?.getBoundingClientRect();
      const key = gone || !a || !b ? "" : `${a.right},${a.top},${b.left},${b.top},${b.height}`;
      if (key !== last) {
        last = key;
        setSketch(key && a && b ? arrowBetween(a, b) : null);
      }
      frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [from]);

  // Draw it in, line, then head, then the loop, the first time it appears.
  const drawn = useRef(false);
  useEffect(() => {
    if (!sketch || drawn.current || !svgRef.current) return;
    drawn.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const [line, headA, headB, ring] = Array.from(svgRef.current.querySelectorAll("path"));
    const draw = [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }];
    line.animate(draw, { duration: 750, easing: "ease-in-out", fill: "backwards" });
    [headA, headB].forEach((head, i) =>
      head.animate(draw, { duration: 160, delay: 700 + i * 120, easing: "ease-out", fill: "backwards" })
    );
    ring.animate(draw, { duration: 650, delay: 1050, easing: "ease-in-out", fill: "backwards" });
  }, [sketch]);

  if (!sketch) return null;
  return createPortal(
    <svg
      ref={svgRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 h-full w-full text-black"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {[sketch.line, ...sketch.heads, sketch.ring].map((d, i) => (
        <path key={i} d={d} pathLength={1} strokeDasharray="1" />
      ))}
    </svg>,
    document.body
  );
};

/**
 * "Coming soon!" for the store (until it opens, at tnma.studio), pointing to
 * the mailing list (`onJoin` closes it and opens the signup). A native modal
 * <dialog>: Escape, the close button or a click on the dimmed backdrop
 * closes it.
 */
const StoreModal = ({
  open,
  onClose,
  onJoin,
}: {
  open: boolean;
  onClose: () => void;
  onJoin: () => void;
}) => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label="Store"
      onClose={onClose}
      onClick={(e) => {
        // A click on the dialog element itself (not its contents) is a click on the backdrop.
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto w-[min(20rem,calc(100vw-2rem))] rounded-sm border border-gray-200 bg-white p-0 font-light text-black shadow-xl backdrop:bg-fixed-black/30"
    >
      <div className="relative px-6 py-10 text-center">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-2 top-2 inline-flex h-8 w-8 cursor-pointer items-center justify-center text-gray-500 transition-colors hover:text-black"
        >
          <X size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
        <p className="text-lg">Coming Soon!</p>
        <p className="mt-2 text-sm text-gray-500">
          <button
            type="button"
            onClick={onJoin}
            className="cursor-pointer underline underline-offset-2 transition-colors hover:text-black"
          >
            Join my mailing list
          </button>{" "}
          to hear about it.
        </p>
      </div>
    </dialog>
  );
};

type InlineFormProps = {
  /** The button's label before it opens. */
  label: string;
  /** Where it's sent: a form of the relay (see useFormRelay; behind the
   * Cloudflare check), this site's own server (`action`, true if taken), or
   * both at once (it counts as sent if either took it). */
  formId?: string;
  action?: (body: FormData) => Promise<boolean>;
  /** The one field it asks for. */
  field: { type: "email" | "text"; name: string; placeholder: string; maxLength?: number };
  /** The submit button's label, and while sending. */
  submit: string;
  submitting: string;
  /** Fields sent along with it, unseen. */
  hidden?: Record<string, string>;
  /** Shown in its place once sent. */
  done: string;
  /** Opened from outside too (the store popup opens the mailing list). */
  open?: boolean;
  onOpen?: () => void;
};

/**
 * A button that opens, in its place, into one field and a submit button
 * (Join my mailing list, Poke me); once sent, a thank-you line takes its
 * place.
 */
const InlineForm = ({
  label,
  formId,
  action,
  field,
  submit,
  submitting,
  hidden = {},
  done,
  open: openedOutside = false,
  onOpen,
}: InlineFormProps) => {
  const [openedHere, setOpen] = useState(false);
  const open = openedHere || openedOutside;
  // Opened from the store popup: once the popup has closed (and handed focus
  // back to its button), put the cursor in the field.
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!openedOutside) return;
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [openedOutside]);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);
  const relay = useFormRelay(open && !sent && formId !== undefined, formId);
  const { widgetEl, widgetShown } = relay;
  const verified = formId ? relay.verified : true;
  const send = async (body: FormData) => {
    const results = await Promise.all([
      formId ? relay.send(body) : false,
      action ? action(body).catch(() => false) : false,
    ]);
    return results.some(Boolean);
  };

  if (sent) {
    return (
      <p role="status" className="border border-gray-300 px-3 py-2 text-center text-base md:text-sm">
        {done}
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          onOpen?.();
        }}
        className={buttonClass}
      >
        {label}
      </button>
    );
  }

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!verified) return;
    const body = new FormData(e.currentTarget);
    setSending(true);
    setError(false);
    const ok = await send(body);
    setSending(false);
    if (ok) setSent(true);
    else setError(true);
  };

  return (
    <form onSubmit={onSubmit} className="relative flex flex-col">
      <div className="flex gap-2">
        <input
          ref={input}
          type={field.type}
          name={field.name}
          placeholder={field.placeholder}
          aria-label={field.placeholder}
          maxLength={field.maxLength}
          required
          autoFocus
          className="min-w-0 flex-1 border border-gray-300 bg-white px-3 py-2 text-base md:text-sm font-light focus:border-gray-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !verified}
          className="shrink-0 border border-gray-300 px-4 py-2 text-base md:text-sm font-light cursor-pointer transition-colors hover:border-black hover:bg-black hover:text-white disabled:cursor-default disabled:text-gray-400 disabled:hover:border-gray-300 disabled:hover:bg-transparent disabled:hover:text-gray-400"
        >
          {sending ? submitting : verified ? submit : "Verifying…"}
        </button>
      </div>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden opacity-0">
        <input type="text" name="_honey" tabIndex={-1} autoComplete="off" />
      </div>
      {error && <p className="mt-1 text-xs text-gray-500">Something went wrong — please try again.</p>}
      {/* The Cloudflare check (relay forms only): empty unless it needs a
          click; then spaced like the buttons */}
      {formId && <div ref={widgetEl} className={`${widgetClass} ${widgetShown ? "mt-2" : ""}`} />}
    </form>
  );
};

/**
 * Support, shown in the carousel's place: a few words and the ways to
 * support, stacked and centred; exactly the carousel's 400px tall, and
 * centred in the space, side to side and top to bottom, from lg up (like
 * Contact).
 */
const SupportSection = ({
  contactHref,
  onContact,
}: {
  /** The Contact section's address, for opening it in a new tab. */
  contactHref: string;
  /** Opens the Contact section in place. */
  onContact: () => void;
}) => {
  const [pointing, setPointing] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);
  const [joining, setJoining] = useState(false);
  const socialsButton = useRef<HTMLButtonElement>(null);

  return (
    // On small screens, the phone's full height (scrolling if it runs longer).
    <div className="no-scrollbar flex max-w-md flex-col gap-2 font-light text-black max-md:h-full max-md:overflow-y-auto md:h-[400px] lg:mx-auto lg:justify-center">
      <p className="text-center">
        I create for myself, but knowing my work is appreciated is immensely
        meaningful to me. If you’d like to show your appreciation, please do
        so through any of the following methods:
      </p>
      <div className="flex flex-col gap-2">
        {/* Counted, with the name, in /admin (see lib/pokes.ts), and emailed
            as "<name> poked you" (relay form tnma-poke) */}
        <InlineForm
          label="Poke me"
          formId="tnma-poke"
          action={poke}
          field={{ type: "text", name: "name", placeholder: "Your name", maxLength: 200 }}
          submit="Poke"
          submitting="Poking…"
          done="Poked! Thanks for saying hi."
        />
        <a
          href={contactHref}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            onContact();
          }}
          className={buttonClass}
        >
          Send me a nice message
        </a>
        <button
          ref={socialsButton}
          type="button"
          aria-pressed={pointing}
          onClick={() => setPointing((on) => !on)}
          className={buttonClass}
        >
          Follow my socials
        </button>
        {/* Through the contact form's relay: arrives as an email headed
            "Mailing list signup". */}
        <InlineForm
          label="Join my mailing list"
          formId="tnma-contact"
          field={{ type: "email", name: "email", placeholder: "Your email" }}
          submit="Join"
          submitting="Joining…"
          hidden={{
            name: "Mailing list signup",
            message: "Mailing list signup: please add this address to the mailing list.",
          }}
          done="You’re on the list. Thank you!"
          open={joining}
          onOpen={() => setJoining(true)}
        />
        <button type="button" onClick={() => setStoreOpen(true)} className={buttonClass}>
          Visit my store
        </button>
        <a href={COFFEE_URL} target="_blank" rel="noopener noreferrer" className={buttonClass}>
          Buy me a coffee
          <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
        </a>
      </div>
      {pointing && <SocialsArrow from={socialsButton} />}
      <StoreModal
        open={storeOpen}
        onClose={() => setStoreOpen(false)}
        onJoin={() => {
          setStoreOpen(false);
          setJoining(true);
        }}
      />
    </div>
  );
};

export default SupportSection;
