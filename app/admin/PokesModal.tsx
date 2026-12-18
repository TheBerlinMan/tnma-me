"use client";

import { useEffect } from "react";
import AdminModal from "@/app/admin/AdminModal";
import { sectionTitle } from "@/app/admin/MetadataEditor";
import type { PokeLog } from "@/lib/pokes";

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** The pokes popup: how many, and who poked lately. */
const PokesModal = ({
  open,
  pokes,
  onClose,
  onOpen,
}: {
  open: boolean;
  pokes: PokeLog | null;
  onClose: () => void;
  onOpen: () => void;
}) => {
  useEffect(() => {
    if (open) onOpen();
    // Only on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <AdminModal open={open} onClose={onClose} title="Pokes">
      {!pokes ? (
        <p className="text-sm text-gray-500">Couldn&rsquo;t read the pokes.</p>
      ) : (
        <div className="flex flex-col gap-6">
          <p>
            <span className="text-4xl tabular-nums">{pokes.count}</span>{" "}
            <span className="text-gray-500">{pokes.count === 1 ? "poke" : "pokes"} so far</span>
          </p>
          {pokes.recent.length > 0 && (
            <section>
              <h3 className={sectionTitle}>
                {pokes.count > pokes.recent.length ? `Latest ${pokes.recent.length}` : "Who"}
              </h3>
              <ul className="flex flex-col gap-1.5 text-sm">
                {pokes.recent.map((p, i) => (
                  <li key={`${p.at}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
                    <span className="truncate">{p.name}</span>
                    <span className="text-gray-500">{when(p.at)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </AdminModal>
  );
};

export default PokesModal;
