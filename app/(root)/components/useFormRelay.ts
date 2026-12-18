"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

// Sending a form to the relay (form-relay: the forms are set up in its
// src/config/forms.ts), behind Cloudflare's Turnstile check. Used by Contact
// and by Support's mailing-list signup (both form "tnma-contact") and poke
// ("tnma-poke").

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

const RELAY = "https://form-relay-eta.vercel.app/f/";
const TURNSTILE_SITE_KEY = "0x4AAAAAADi0RqimZ7HsP72J";
const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** For the check's div: no text line around Cloudflare's frame, so it adds
 * no space beyond its own height. */
export const widgetClass = "text-[0px] leading-[0]";

/** The relay accepts at most this many characters of message. */
export const MESSAGE_MAX = 5000;

// One check for the whole page. Whichever form's check runs first keeps its
// pass (a Cloudflare token) here, and every relay form uses it until one of
// them sends: a token is good for one send, for 5 minutes. Only one form at a
// time runs the check (the "checker"); the others wait for its pass.
type Shared = { token: string | null; checker: string | null };
let shared: Shared = { token: null, checker: null };
const noOne: Shared = shared;
let checkerWidget: string | undefined;
let expiry: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const update = (next: Partial<Shared>) => {
  shared = { ...shared, ...next };
  listeners.forEach((listener) => listener());
};
/** Keeps a new pass (or drops it), dropping it a little before Cloudflare's
 * 5 minutes are up. */
const keepToken = (token: string | null) => {
  clearTimeout(expiry);
  if (token) expiry = setTimeout(() => keepToken(null), 290_000);
  update({ token });
};

/**
 * The Turnstile check and the send. While `active`, the form can send with
 * the page's pass; if there is none yet, and no other form is already
 * getting one, it renders the check into `widgetEl` (a div inside the form),
 * loading Cloudflare's script on first use. The check runs invisibly and only
 * appears (light, full width) if Cloudflare needs a click.
 *
 * `widgetShown`: whether the check is on screen (it's zero-height while it
 * runs invisibly), so the form can space it like its other rows only then.
 * Give the widget's div `widgetClass` too.
 *
 * `verified`: whether there's a pass to send with. The relay silently drops
 * a submission without one (it returns a fake success), so the send button
 * should wait for it.
 */
export function useFormRelay(active: boolean, formId = "tnma-contact") {
  const me = useId();
  const page = useSyncExternalStore(subscribe, () => shared, () => noOne);
  const [widgetShown, setWidgetShown] = useState(false);
  // Sending, or sent: no new check for this form meanwhile (once it's sent,
  // the form closes; if it failed, it can check again).
  const [busy, setBusy] = useState(false);
  const widgetEl = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | undefined>(undefined);

  // This form runs the check if it's the checker, or if no one is and there's
  // no pass yet.
  const checking =
    active && !busy && (page.checker === me || (page.checker === null && page.token === null));
  const verified = active && page.token !== null;

  useEffect(() => {
    if (!checking) return;
    if (shared.checker !== null && shared.checker !== me) return;
    update({ checker: me });

    const render = () => {
      if (widgetEl.current && window.turnstile && widgetId.current === undefined) {
        widgetId.current = window.turnstile.render(widgetEl.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: "light",
          size: "flexible",
          appearance: "interaction-only",
          callback: (token) => keepToken(token),
          "expired-callback": () => keepToken(null),
          "error-callback": () => keepToken(null),
        });
        checkerWidget = widgetId.current;
      }
    };

    // Cloudflare shows and hides the check by resizing it.
    const resize = new ResizeObserver(() =>
      setWidgetShown((widgetEl.current?.offsetHeight ?? 0) > 0)
    );
    if (widgetEl.current) resize.observe(widgetEl.current);

    let script = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SRC}"]`);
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
      resize.disconnect();
      setWidgetShown(false);
      script?.removeEventListener("load", render);
      if (widgetId.current !== undefined) {
        window.turnstile?.remove(widgetId.current);
        if (checkerWidget === widgetId.current) checkerWidget = undefined;
        widgetId.current = undefined;
      }
      // Its pass stays for the other forms; another can take over the check.
      if (shared.checker === me) update({ checker: null });
    };
  }, [checking, me]);

  /** Sends the form with the page's pass; true if the relay took it. The pass
   * is used up either way, so the check (wherever it is) gets a fresh one. */
  const send = useCallback(async (body: FormData): Promise<boolean> => {
    if (shared.token) body.set("cf-turnstile-response", shared.token);
    keepToken(null);
    setBusy(true);
    let ok = false;
    try {
      const res = await fetch(RELAY + formId, { method: "POST", headers: { Accept: "application/json" }, body });
      const json = await res.json();
      ok = res.ok && json.ok === true;
      return ok;
    } catch {
      return false;
    } finally {
      if (!ok) setBusy(false);
      if (checkerWidget !== undefined) window.turnstile?.reset(checkerWidget);
    }
  }, [formId]);

  return { widgetEl, widgetShown, verified, send };
}
