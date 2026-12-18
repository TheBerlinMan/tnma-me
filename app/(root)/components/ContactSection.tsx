"use client";

import { useEffect, useRef, useState } from "react";

type TurnstileOptions = {
  sitekey: string;
  theme?: "light" | "dark" | "auto";
  size?: "normal" | "flexible" | "compact";
  appearance?: "always" | "execute" | "interaction-only";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: () => void;
};

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: TurnstileOptions) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

const ENDPOINT = "https://form-relay-eta.vercel.app/f/tnma-contact";
const TURNSTILE_SITE_KEY = "0x4AAAAAADi0RqimZ7HsP72J";
const TURNSTILE_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

const fieldClass =
  "w-full border border-gray-300 px-3 py-2 text-base md:text-sm font-light focus:outline-none focus:border-gray-500 bg-white";

// The relay accepts at most this many characters of message.
const MESSAGE_MAX = 5000;

// Contact and Commission share this form (and the relay's tnma-contact form).
// The relay drops any field it doesn't know, so a commission is marked by a
// first line added to the message itself.
const variants = {
  contact: { messagePlaceholder: "Message", messagePrefix: "" },
  commission: {
    messagePlaceholder: "What would you like made? Size, materials, timeline, budget…",
    messagePrefix: "Commission request\n\n",
  },
} as const;

/**
 * Contact or Commission, shown in the carousel's place: the message form,
 * exactly the carousel's 400px tall. It mounts fresh each time the section
 * opens, so a sent message is cleared the next time.
 */
const ContactSection = ({ variant = "contact" }: { variant?: keyof typeof variants }) => {
  const { messagePlaceholder, messagePrefix } = variants[variant];
  const [sent, setSent] = useState(false);
  // Whether Cloudflare has issued a token. The relay silently drops a
  // submission without one (it returns a fake success), so Send waits for it.
  const [verified, setVerified] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);
  const widgetEl = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | undefined>(undefined);

  // Render the Turnstile check while the form is showing; load its script on
  // first use. It runs invisibly and only appears (light, full width) if
  // Cloudflare needs the visitor to click.
  useEffect(() => {
    if (sent) return;

    const render = () => {
      if (widgetEl.current && window.turnstile && widgetId.current === undefined) {
        widgetId.current = window.turnstile.render(widgetEl.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: "light",
          size: "flexible",
          appearance: "interaction-only",
          callback: () => setVerified(true),
          "expired-callback": () => setVerified(false),
          "error-callback": () => setVerified(false),
        });
      }
    };

    let script = document.querySelector<HTMLScriptElement>(
      `script[src="${TURNSTILE_SRC}"]`
    );
    if (window.turnstile) {
      render();
    } else {
      if (!script) {
        script = document.createElement("script");
        script.src = TURNSTILE_SRC;
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", render);
    }

    return () => {
      script?.removeEventListener("load", render);
      if (widgetId.current !== undefined) {
        window.turnstile?.remove(widgetId.current);
        widgetId.current = undefined;
      }
    };
  }, [sent]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!verified) return;
    const body = new FormData(e.currentTarget);
    if (messagePrefix) body.set("message", messagePrefix + body.get("message"));
    setSending(true);
    setError(false);
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setSent(true);
      } else {
        setError(true);
      }
    } catch {
      setError(true);
    } finally {
      setSending(false);
      // Each token works once; get a fresh one for a retry.
      setVerified(false);
      window.turnstile?.reset(widgetId.current);
    }
  };

  return (
    // Centred side to side in the space from lg up, like About.
    <div className="h-[400px] max-w-md font-light lg:mx-auto">
      {sent ? (
        <p>Thank you! Your message has been sent.</p>
      ) : (
        <form onSubmit={handleSubmit} className="relative flex flex-col gap-4">
          <div className="flex flex-col gap-3">
            <input
              type="text"
              name="name"
              placeholder="Name"
              aria-label="Name"
              required
              maxLength={200}
              className={fieldClass}
            />
            <input
              type="email"
              name="email"
              placeholder="Email"
              aria-label="Email"
              required
              className={fieldClass}
            />
            <textarea
              name="message"
              placeholder={messagePlaceholder}
              aria-label="Message"
              required
              maxLength={MESSAGE_MAX - messagePrefix.length}
              rows={4}
              className={`${fieldClass} resize-none`}
            />
          </div>

          <div
            aria-hidden="true"
            className="absolute -left-[9999px] h-0 overflow-hidden opacity-0"
          >
            <label htmlFor="fr-honey">Leave this field empty</label>
            <input
              id="fr-honey"
              type="text"
              name="_honey"
              tabIndex={-1}
              autoComplete="off"
            />
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="submit"
              disabled={sending || !verified}
              className="w-full border border-gray-300 px-3 py-2 text-base md:text-sm font-light cursor-pointer disabled:opacity-50 text-center transition-colors hover:bg-black hover:text-white hover:border-black"
            >
              {sending ? "Sending..." : verified ? "Send" : "Verifying…"}
            </button>
            {error && (
              <p className="text-xs text-gray-500">
                Something went wrong — please try again.
              </p>
            )}
          </div>

          {/* The Cloudflare check: empty unless it needs a click. Below Send so
              its usually-empty slot doesn't leave a gap in the form. */}
          <div ref={widgetEl} />
        </form>
      )}
    </div>
  );
};

export default ContactSection;
