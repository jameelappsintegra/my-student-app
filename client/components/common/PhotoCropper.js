import { useCallback, useEffect, useState } from "react";
import Cropper from "react-easy-crop";
import { Dialog } from "./index";
import Icon from "./Icon";

const SIZE = 512; // saved photos are 512 × 512

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Draws the chosen square (in the rotated image's pixels) onto a 512px
// canvas and returns it as a JPEG file.
export async function cropToFile(src, area, rotation, name = "photo.jpg") {
  const img = await loadImage(src);
  const rad = (rotation * Math.PI) / 180;
  const sin = Math.abs(Math.sin(rad));
  const cos = Math.abs(Math.cos(rad));
  const bw = img.width * cos + img.height * sin;
  const bh = img.width * sin + img.height * cos;
  // Rotate the whole image first, then cut the square out of it.
  const turned = document.createElement("canvas");
  turned.width = bw;
  turned.height = bh;
  const t = turned.getContext("2d");
  t.translate(bw / 2, bh / 2);
  t.rotate(rad);
  t.drawImage(img, -img.width / 2, -img.height / 2);
  const out = document.createElement("canvas");
  out.width = SIZE;
  out.height = SIZE;
  const o = out.getContext("2d");
  o.fillStyle = "#fff"; // transparent PNGs get a white background
  o.fillRect(0, 0, SIZE, SIZE);
  o.drawImage(turned, area.x, area.y, area.width, area.height, 0, 0, SIZE, SIZE);
  const blob = await new Promise((r) => out.toBlob(r, "image/jpeg", 0.9));
  return new File([blob], name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

// Crop dialog for a chosen photo: drag to move, pinch / slider to zoom,
// rotate in 90° steps. onDone(file) gets the cropped square; if the browser
// can't open the image (e.g. HEIC outside Safari) the original is passed on
// and the server converts it.
export default function PhotoCropper({ file, onDone, onCancel, title = "Crop photo", round = true }) {
  const [src, setSrc] = useState(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [area, setArea] = useState(null);
  const [busy, setBusy] = useState(false);
  const [unreadable, setUnreadable] = useState(false);

  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setSrc(url);
    loadImage(url).catch(() => setUnreadable(true));
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const onCropComplete = useCallback((_, pixels) => setArea(pixels), []);

  const save = async () => {
    setBusy(true);
    try {
      onDone(unreadable || !area ? file : await cropToFile(src, area, rotation, file.name));
    } catch {
      onDone(file);
    }
  };

  return (
    <Dialog
      title={title}
      onClose={onCancel}
      footer={<>
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className={`btn btn-primary gap-1 ${busy ? "loading" : ""}`} onClick={save} disabled={busy || !src}>
          {!busy && <Icon name="check" className="w-4 h-4" />}Use photo
        </button>
      </>}
    >
      {unreadable ? (
        <p className="text-sm text-slate-600">This photo can&apos;t be previewed here. It will be uploaded as it is and cropped to a square automatically.</p>
      ) : (
        <>
          <div className="relative w-full aspect-square max-h-[60vh] rounded-xl overflow-hidden bg-slate-900" data-testid="crop-area">
            {src && (
              <Cropper
                image={src}
                crop={crop}
                zoom={zoom}
                rotation={rotation}
                aspect={1}
                objectFit="cover"
                cropShape={round ? "round" : "rect"}
                showGrid={false}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
              />
            )}
          </div>
          <div className="flex items-center gap-3 mt-3">
            <Icon name="search" className="w-4 h-4 text-slate-500 shrink-0" />
            <input type="range" className="range range-primary range-sm flex-1" min={1} max={3} step={0.05} value={zoom}
              aria-label="Zoom" onChange={(e) => setZoom(Number(e.target.value))} />
            <button type="button" className="btn btn-ghost btn-sm btn-square" aria-label="Rotate" title="Rotate"
              onClick={() => setRotation((r) => (r + 90) % 360)}>
              <Icon name="refresh" className="w-5 h-5" />
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
