"use client";

import { Plus, X } from "lucide-react";
import {
  HTTP_FIELD_LABELS,
  SUGGESTED_FIELDS,
  isValidMetaKey,
  type HttpFields,
  type MetadataEdit,
} from "@/lib/image-metadata";

export const fieldClass =
  "w-full min-w-0 border border-gray-300 px-2.5 py-1.5 text-sm font-light focus:outline-none focus:border-gray-500 bg-white disabled:bg-gray-50 disabled:text-gray-500";

export const buttonClass =
  "inline-flex items-center justify-center gap-1.5 border border-gray-300 px-3 py-1.5 text-sm font-light cursor-pointer transition-colors hover:bg-black hover:text-white hover:border-black disabled:opacity-40 disabled:cursor-default disabled:hover:bg-transparent disabled:hover:text-black disabled:hover:border-gray-300";

export const sectionTitle = "mb-2 text-xs uppercase tracking-wide text-gray-500";

const HTTP_HINTS: Record<keyof HttpFields, string> = {
  contentType: "image/jpeg",
  cacheControl: "public, max-age=31536000",
  contentDisposition: "inline",
  contentLanguage: "en",
};

/**
 * The editable metadata of a file: its HTTP headers, and its custom
 * key/value pairs, with the usual fields offered as one-click additions.
 * `contentTypeNote`, when given, replaces the Content-Type field (on upload,
 * each file's own type is used).
 */
const MetadataEditor = ({
  value,
  onChange,
  disabled = false,
  contentTypeNote,
}: {
  value: MetadataEdit;
  onChange: (next: MetadataEdit) => void;
  disabled?: boolean;
  contentTypeNote?: string;
}) => {
  const setHttp = (field: keyof HttpFields, text: string) =>
    onChange({ ...value, http: { ...value.http, [field]: text } });
  const setRow = (i: number, row: [string, string]) =>
    onChange({ ...value, custom: value.custom.map((r, j) => (j === i ? row : r)) });
  const addRow = (key = "") => onChange({ ...value, custom: [...value.custom, [key, ""]] });
  const removeRow = (i: number) => onChange({ ...value, custom: value.custom.filter((_, j) => j !== i) });

  const used = new Set(value.custom.map(([k]) => k));
  const suggestions = SUGGESTED_FIELDS.filter((k) => !used.has(k));
  const counts = new Map<string, number>();
  value.custom.forEach(([k]) => counts.set(k, (counts.get(k) ?? 0) + 1));

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h3 className={sectionTitle}>Custom metadata</h3>
        {value.custom.length === 0 && (
          <p className="mb-2 text-sm text-gray-500">None yet. Add a field below.</p>
        )}
        <div className="flex flex-col gap-2">
          {value.custom.map(([key, text], i) => {
            const keyProblem =
              key && !isValidMetaKey(key)
                ? "Lowercase letters, digits and hyphens only."
                : key && (counts.get(key) ?? 0) > 1
                  ? "Used twice."
                  : null;
            return (
              <div key={i}>
                <div className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] gap-2">
                  <input
                    value={key}
                    onChange={(e) => setRow(i, [e.target.value.toLowerCase(), text])}
                    placeholder="name"
                    aria-label="Metadata name"
                    disabled={disabled}
                    className={fieldClass}
                  />
                  <input
                    value={text}
                    onChange={(e) => setRow(i, [key, e.target.value])}
                    placeholder="value"
                    aria-label={`Value of ${key || "metadata"}`}
                    disabled={disabled}
                    className={fieldClass}
                  />
                  <button
                    type="button"
                    onClick={() => removeRow(i)}
                    disabled={disabled}
                    aria-label={`Remove ${key || "field"}`}
                    className="inline-flex h-8 w-8 items-center justify-center text-gray-400 transition-colors hover:text-black disabled:opacity-40 cursor-pointer"
                  >
                    <X size={16} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </div>
                {keyProblem && <p className="mt-1 text-xs text-red-600">{keyProblem}</p>}
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => addRow()} disabled={disabled} className={buttonClass}>
            <Plus size={14} strokeWidth={1.5} aria-hidden="true" /> Add field
          </button>
          {suggestions.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => addRow(k)}
              disabled={disabled}
              className="rounded-full border border-gray-200 px-2.5 py-1 text-xs text-gray-600 transition-colors hover:border-black hover:text-black disabled:opacity-40 cursor-pointer"
            >
              + {k}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3 className={sectionTitle}>Headers</h3>
        <div className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-sm">
          {(Object.keys(HTTP_FIELD_LABELS) as (keyof HttpFields)[]).map((field) => (
            <label key={field} className="contents">
              <span className="text-gray-600">{HTTP_FIELD_LABELS[field]}</span>
              {field === "contentType" && contentTypeNote ? (
                <span className="py-1.5 text-gray-500">{contentTypeNote}</span>
              ) : (
                <input
                  value={value.http[field]}
                  onChange={(e) => setHttp(field, e.target.value)}
                  placeholder={HTTP_HINTS[field]}
                  disabled={disabled}
                  className={fieldClass}
                />
              )}
            </label>
          ))}
        </div>
      </section>
    </div>
  );
};

export default MetadataEditor;
