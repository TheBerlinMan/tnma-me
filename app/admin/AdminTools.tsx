"use client";

import { useRouter } from "next/navigation";
import EditModal, { type EditTarget } from "@/app/admin/EditModal";
import UploadModal from "@/app/admin/UploadModal";
import type { GalleryView } from "@/lib/galleries";

/**
 * The admin popups, and the hint shown while edit mode is on. Loaded only in
 * admin mode (see HomeContent), so the public page never downloads them.
 */
const AdminTools = ({
  uploadOpen,
  onCloseUpload,
  defaultGallery,
  onUploaded,
  editMode,
  editing,
  onCloseEdit,
}: {
  uploadOpen: boolean;
  onCloseUpload: () => void;
  defaultGallery: GalleryView;
  onUploaded: (gallery: GalleryView) => void;
  editMode: boolean;
  editing: EditTarget | null;
  onCloseEdit: () => void;
}) => {
  const router = useRouter();

  return (
    <>
      <UploadModal
        open={uploadOpen}
        onClose={onCloseUpload}
        defaultGallery={defaultGallery}
        onUploaded={(gallery) => {
          // Fetch the galleries' file lists again, now with the new files.
          router.refresh();
          onUploaded(gallery);
        }}
      />
      <EditModal target={editing} onClose={onCloseEdit} onSaved={() => router.refresh()} />
      {editMode && !editing && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-6 left-1/2 z-40 -translate-x-1/2 rounded-full bg-black px-4 py-1.5 text-sm font-light text-white"
        >
          Click a photo to edit its details · Esc to stop
        </div>
      )}
    </>
  );
};

export default AdminTools;
