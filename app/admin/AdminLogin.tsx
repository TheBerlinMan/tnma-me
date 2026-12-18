"use client";

import { useActionState } from "react";
import Header from "@/app/(root)/components/Header";
import { logIn, type LogInState } from "@/app/admin/actions";

const fieldClass =
  "w-full border border-gray-300 px-3 py-2 text-base md:text-sm font-light focus:outline-none focus:border-gray-500 bg-white";

/** The password form shown at /admin until you've logged in. */
const AdminLogin = () => {
  const [state, action, pending] = useActionState<LogInState, FormData>(logIn, null);

  return (
    <div className="min-h-screen flex flex-col justify-center p-6 md:p-24">
      <div className="w-full max-w-xs">
        <Header />
        <form action={action} className="flex flex-col gap-3 font-light">
          <input
            type="password"
            name="password"
            placeholder="Password"
            aria-label="Password"
            autoComplete="current-password"
            autoFocus
            required
            className={fieldClass}
          />
          <button
            type="submit"
            disabled={pending}
            className="w-full border border-gray-300 px-3 py-2 text-base md:text-sm font-light cursor-pointer disabled:opacity-50 text-center transition-colors hover:bg-black hover:text-white hover:border-black"
          >
            {pending ? "Checking…" : "Enter"}
          </button>
          {state?.error && <p className="text-xs text-gray-500">{state.error}</p>}
        </form>
      </div>
    </div>
  );
};

export default AdminLogin;
