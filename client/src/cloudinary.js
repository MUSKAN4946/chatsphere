const CLOUD = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

export const cloudinaryReady = () => !!(CLOUD && PRESET);

// resourceType: "image" | "video" (audio bhi) | "raw" (documents)
export function uploadToCloudinary(file, resourceType = "video", onProgress) {
  return new Promise((resolve, reject) => {
    if (!cloudinaryReady()) {
      return reject(new Error("Cloudinary is not set up"));
    }

    const form = new FormData();
    form.append("file", file);
    form.append("upload_preset", PRESET);

    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${CLOUD}/${resourceType}/upload`
    );

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(data.secure_url);
        else reject(new Error(data?.error?.message || "Upload failed"));
      } catch {
        reject(new Error("Upload failed"));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload"));

    xhr.send(form);
  });
}