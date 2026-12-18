"use client";

import { useEffect, useState } from "react";
import AdminModal from "@/app/admin/AdminModal";
import MetadataEditor, { buttonClass, sectionTitle } from "@/app/admin/MetadataEditor";
import { getImageDetails, saveImageMetadata } from "@/app/admin/r2-actions";
import { cleanEdit, customProblem, type ImageDetails, type MetadataEdit } from "@/lib/image-metadata";
import { thumbnailFallbackUrl, thumbnailUrl } from "@/lib/r2-images";

export type EditTarget = { bucket: string; key: string };

const sizeText = (bytes: number) =>
  bytes >= 1e6 ? `${(bytes / 1e6).toFixed(2)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`;

const dateText = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";

const editOf = (details: ImageDetails): MetadataEdit => ({ http: details.http, custom: details.custom });

const ReadOnlyRows = ({ rows }: { rows: [string, string][] }) => (
  <dl className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
    {rows.map(([label, value]) => (
      <div key={label} className="contents">
        <dt className="truncate text-gray-600" title={label}>
          {label}
        </dt>
        <dd className="break-words">{value}</dd>
      </div>
    ))}
  </dl>
);

/**
 * The edit popup for one image: what R2 keeps about the file (read-only), its
 * headers and custom metadata (editable), and what's written inside the photo
 * (read-only).
 */
const EditModal = ({
  target,
  onClose,
  onSaved,
}: {
  target: EditTarget | null;
  onClose: () => void;
  /** After a save (a new title can reorder a gallery). */
  onSaved?: () => void;
}) => {
  const [details, setDetails] = useState<ImageDetails | null>(null);
  const [edit, setEdit] = useState<MetadataEdit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);

  // Load the image's details each time a photo is picked.
  useEffect(() => {
    if (!target) return;
    let current = true;
    setDetails(null);
    setEdit(null);
    setError(null);
    setSaved(false);
    setThumbFailed(false);
    getImageDetails(target)
      .then((result) => {
        if (!current) return;
        if (result.ok) {
          setDetails(result.details);
          setEdit(editOf(result.details));
        } else setError(result.error);
      })
      .catch((e) => current && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      current = false;
    };
  }, [target]);

  const dirty = details !== null && edit !== null && JSON.stringify(cleanEdit(edit)) !== JSON.stringify(editOf(details));
  const problem = edit ? customProblem(edit.custom) : null;

  const save = async () => {
    if (!target || !edit) return;
    setSaving(true);
    setError(null);
    try {
      const result = await saveImageMetadata({ ...target, edit: cleanEdit(edit) });
      if (result.ok) {
        setDetails(result.details);
        setEdit(editOf(result.details));
        setSaved(true);
        onSaved?.();
      } else setError(result.error);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setSaving(false);
  };

  const fileRows: [string, string][] = details
    ? [
        ["Bucket", details.bucket],
        ["Key", details.key],
        ["Size", sizeText(details.size)],
        ...(details.width && details.height
          ? [["Dimensions", `${details.width} × ${details.height}`] as [string, string]]
          : []),
        ["Last modified", dateText(details.lastModified)],
        ["ETag", details.etag ?? "—"],
        ...(details.contentEncoding ? [["Content-Encoding", details.contentEncoding] as [string, string]] : []),
        ...(details.expires ? [["Expires", dateText(details.expires)] as [string, string]] : []),
      ]
    : [];

  return (
    <AdminModal
      open={target !== null}
      onClose={() => !saving && onClose()}
      title={target ? target.key.split("/").pop()! : "Edit"}
      busy={saving}
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className={`text-xs ${error ? "text-red-600" : "text-gray-500"}`}>
            {error ?? problem ?? (saved && !dirty ? "Saved." : dirty ? "Unsaved changes." : "")}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} disabled={saving} className={buttonClass}>
              {dirty ? "Cancel" : "Close"}
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!dirty || saving || problem !== null}
              className={buttonClass}
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      }
    >
      {!details || !edit ? (
        <p className="text-sm text-gray-500">{error ? "Couldn't load this image." : "Loading…"}</p>
      ) : (
        <div className="flex flex-col gap-6">
          <section className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={thumbFailed ? thumbnailFallbackUrl(details.bucket, details.key) : thumbnailUrl(details.bucket, details.key)}
              onError={() => setThumbFailed(true)}
              alt=""
              className="h-24 w-24 rounded-sm bg-gray-100 object-cover"
            />
            <div>
              <h3 className={sectionTitle}>File</h3>
              <ReadOnlyRows rows={fileRows} />
            </div>
          </section>

          <MetadataEditor value={edit} onChange={setEdit} disabled={saving} />

          <section>
            <h3 className={sectionTitle}>In the photo ({details.embedded.length})</h3>
            {details.embedded.length === 0 ? (
              <p className="text-sm text-gray-500">No EXIF, GPS, IPTC or XMP data found in the file.</p>
            ) : (
              <>
                <p className="mb-2 text-xs text-gray-500">
                  Written inside the image file by the camera or editing app. Read-only here.
                </p>
                <ReadOnlyRows rows={details.embedded} />
              </>
            )}
          </section>
        </div>
      )}
    </AdminModal>
  );
};

export default EditModal;
