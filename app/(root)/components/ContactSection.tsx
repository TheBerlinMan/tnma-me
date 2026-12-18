"use client";

import { useState } from "react";
import { MESSAGE_MAX, useFormRelay, widgetClass } from "@/app/(root)/components/useFormRelay";

const fieldClass =
  "w-full border border-gray-300 px-3 py-2 text-base md:text-sm font-light focus:outline-none focus:border-gray-500 bg-white";

/**
 * Contact, shown in the carousel's place: the message form,
 * exactly the carousel's 400px tall. It mounts fresh each time the section
 * opens, so a sent message is cleared the next time.
 */
const ContactSection = () => {
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);
  const { widgetEl, widgetShown, verified, send } = useFormRelay(!sent);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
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
    // Centred in the space, side to side and top to bottom, from lg up. On
    // small screens it fills the phone's height, the form at the top.
    <div className="flex max-w-md flex-col font-light max-md:h-full md:h-[400px] lg:mx-auto lg:justify-center">
      {sent ? (
        <p>Thank you! Your message has been sent.</p>
      ) : (
        <form onSubmit={handleSubmit} className="relative flex flex-col">
          {/* Spaced from the fields like they're spaced from each other */}
          <p className="mb-3 text-center">Get in touch</p>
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
              placeholder="Message"
              aria-label="Message"
              required
              maxLength={MESSAGE_MAX}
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

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="submit"
              disabled={sending || !verified}
              className="w-full border border-gray-300 px-3 py-2 text-base md:text-sm font-light cursor-pointer text-center transition-colors hover:bg-black hover:text-white hover:border-black disabled:cursor-default disabled:text-gray-400 disabled:hover:border-gray-300 disabled:hover:bg-transparent disabled:hover:text-gray-400"
            >
              {sending ? "Sending..." : verified ? "Send" : "Verifying…"}
            </button>
            {error && (
              <p className="text-xs text-gray-500">
                Something went wrong — please try again.
              </p>
            )}
          </div>

          {/* The Cloudflare check: empty (and unspaced) unless it needs a click;
              then spaced like the form's other groups. Below Send so the form
              doesn't move while it's empty. */}
          <div ref={widgetEl} className={`${widgetClass} ${widgetShown ? "mt-4" : ""}`} />
        </form>
      )}
    </div>
  );
};

export default ContactSection;
