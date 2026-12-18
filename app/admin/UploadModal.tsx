"use client";

import { useEffect, useState } from "react";
import AdminModal from "@/app/admin/AdminModal";
import MetadataEditor, { buttonClass, fieldClass, sectionTitle } from "@/app/admin/MetadataEditor";
import { finishUpload, startUpload } from "@/app/admin/r2-actions";
import { galleries, galleryViews, type GalleryView } from "@/lib/galleries";
import { cleanEdit, customProblem, EMPTY_HTTP, type MetadataEdit } from "@/lib/image-metadata";

type Status =
  | { state: "waiting" }
  | { state: "uploading"; progress: number }
  | { state: "finishing" }
  | { state: "done"; key: string }
  | { state: "failed"; error: string };

const TYPES_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  avif: "image/avif",
};

const typeOf = (file: File) =>
  file.type || TYPES_BY_EXTENSION[file.name.split(".").pop()?.toLowerCase() ?? ""] || "application/octet-stream";

const sizeText = (bytes: number) =>
  bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`;

/** PUTs a file to a signed R2 URL, reporting progress. */
const putFile = (url: string, file: File, type: string, onProgress: (fraction: number) => void) =>
  new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", type);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`R2 refused it (${xhr.status}).`));
    xhr.onerror = () => reject(new Error("It didn't reach R2 (network, or the bucket's CORS rule)."));
    xhr.send(file);
  });

/**
 * The upload popup: pick files, a gallery and folder, and the metadata they
 * all get; then each file goes straight to R2 from the browser, gets its
 * metadata and resized copies, and shows up in the gallery.
 */
const UploadModal = ({
  open,
  onClose,
  defaultGallery,
  onUploaded,
}: {
  open: boolean;
  onClose: () => void;
  defaultGallery: GalleryView;
  /** Called once a batch is finished with at least one file in. */
  onUploaded: (gallery: GalleryView) => void;
}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [gallery, setGallery] = useState<GalleryView>(defaultGallery);
  const [folder, setFolder] = useState(galleries[defaultGallery].folders[0]);
  const [edit, setEdit] = useState<MetadataEdit>({ http: EMPTY_HTTP, custom: [["title", ""]] });
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [running, setRunning] = useState(false);

  // Opening it points it at the gallery on screen, unless files are already
  // picked.
  useEffect(() => {
    if (open && files.length === 0) {
      setGallery(defaultGallery);
      setFolder(galleries[defaultGallery].folders[0]);
    }
    // Only on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const finished = statuses.length > 0 && !running;
  const problem = customProblem(edit.custom);

  const reset = () => {
    setFiles([]);
    setStatuses([]);
  };

  const close = () => {
    if (running) return;
    if (statuses.some((s) => s.state === "done")) onUploaded(gallery);
    reset();
    onClose();
  };

  const chooseGallery = (next: GalleryView) => {
    setGallery(next);
    setFolder(galleries[next].folders[0]);
  };

  const setStatus = (i: number, status: Status) =>
    setStatuses((prev) => prev.map((s, j) => (j === i ? status : s)));

  const upload = async () => {
    const { bucket } = galleries[gallery];
    const shared = cleanEdit(edit);
    setRunning(true);
    setStatuses(files.map(() => ({ state: "waiting" })));
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const type = typeOf(file);
      try {
        const started = await startUpload({ bucket, folder, fileName: file.name, contentType: type });
        if (!started.ok) {
          setStatus(i, { state: "failed", error: started.error });
          continue;
        }
        setStatus(i, { state: "uploading", progress: 0 });
        await putFile(started.url, file, type, (progress) => setStatus(i, { state: "uploading", progress }));
        setStatus(i, { state: "finishing" });
        const done = await finishUpload({
          bucket,
          key: started.key,
          edit: { ...shared, http: { ...shared.http, contentType: type } },
        });
        setStatus(i, done.ok ? { state: "done", key: started.key } : { state: "failed", error: done.error });
      } catch (error) {
        setStatus(i, { state: "failed", error: error instanceof Error ? error.message : String(error) });
      }
    }
    setRunning(false);
  };

  const statusText = (status: Status | undefined) => {
    switch (status?.state) {
      case "waiting":
        return "Waiting";
      case "uploading":
        return `Uploading ${Math.round(status.progress * 100)}%`;
      case "finishing":
        return "Saving metadata and thumbnails…";
      case "done":
        return "Done";
      case "failed":
        return status.error;
      default:
        return null;
    }
  };

  const doneCount = statuses.filter((s) => s.state === "done").length;

  return (
    <AdminModal
      open={open}
      onClose={close}
      title="Upload"
      busy={running}
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-gray-500">
            {finished
              ? `${doneCount} of ${statuses.length} uploaded.`
              : problem ?? (files.length > 1 ? "The same metadata goes on every file." : "")}
          </p>
          <div className="flex gap-2">
            {finished ? (
              <>
                <button type="button" onClick={reset} className={buttonClass}>
                  Upload more
                </button>
                <button type="button" onClick={close} className={buttonClass}>
                  Close
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={upload}
                disabled={running || files.length === 0 || problem !== null}
                className={buttonClass}
              >
                {running ? "Uploading…" : files.length > 1 ? `Upload ${files.length} files` : "Upload"}
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <section>
          <h3 className={sectionTitle}>Files</h3>
          <input
            type="file"
            multiple
            accept="image/*"
            disabled={running}
            onChange={(e) => {
              setFiles(Array.from(e.target.files ?? []));
              setStatuses([]);
            }}
            className="block w-full text-sm file:mr-3 file:cursor-pointer file:border file:border-gray-300 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-light hover:file:bg-black hover:file:text-white"
          />
          {files.length > 0 && (
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {files.map((file, i) => {
                const status = statuses[i];
                return (
                  <li key={`${file.name}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
                    <span className="truncate">
                      {folder}/{file.name}
                    </span>
                    <span className="text-gray-500">
                      {sizeText(file.size)} · {typeOf(file)}
                    </span>
                    {status && (
                      <span
                        className={`col-span-2 text-xs ${status.state === "failed" ? "text-red-600" : "text-gray-500"}`}
                      >
                        {statusText(status)}
                      </span>
                    )}
                    {status?.state === "uploading" && (
                      <span className="col-span-2 h-px bg-gray-200">
                        <span className="block h-px bg-black" style={{ width: `${status.progress * 100}%` }} />
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <h3 className={sectionTitle}>Destination</h3>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-gray-600">Gallery</span>
              <select
                value={gallery}
                onChange={(e) => chooseGallery(e.target.value as GalleryView)}
                disabled={running}
                className={fieldClass}
              >
                {galleryViews.map((v) => (
                  <option key={v} value={v}>
                    {galleries[v].label} ({galleries[v].bucket})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-gray-600">Folder</span>
              <select
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                disabled={running}
                className={fieldClass}
              >
                {galleries[gallery].folders.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <MetadataEditor
          value={edit}
          onChange={setEdit}
          disabled={running}
          contentTypeNote="Taken from each file"
        />
      </div>
    </AdminModal>
  );
};

export default UploadModal;
