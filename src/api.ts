import { db as dexieDb } from "./db/dexieDb";

/**
 * Validates a file server URL by adding trailing slash protocol corrections if necessary.
 */
export function formatServerUrl(rawUrl: string): string {
  let url = rawUrl.trim();
  if (!url) return "";
  if (!/^https?:\/\//i.test(url)) {
    url = "http://" + url;
  }
  // Trim trailing slash
  return url.replace(/\/+$/, "");
}

/**
 * Checks connection to the file server.
 */
export async function testServerConnection(serverUrl: string): Promise<{ success: boolean; message: string }> {
  const formatted = formatServerUrl(serverUrl);
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000); // 7s timeout

    // Try normal and /api endpoints
    let response;
    try {
      response = await fetch(`${formatted}/status`, {
        method: "GET",
        signal: controller.signal,
        headers: { "Accept": "application/json" },
      });
    } catch {
      response = await fetch(`${formatted}/api/status`, {
        method: "GET",
        signal: controller.signal,
        headers: { "Accept": "application/json" },
      });
    }

    clearTimeout(timeoutId);

    if (!response.ok) {
      return { success: false, message: `Server returned status ${response.status}` };
    }

    const data = await response.json();
    return {
      success: true,
      message: data.message || "File Server Connect Successful!",
    };
  } catch (err: any) {
    if (err.name === "AbortError") {
      return { success: false, message: "Connection timed out. Check if server is running." };
    }
    return { success: false, message: err.message || "Unable to reach server" };
  }
}

/**
 * Uploads file to custom file server.
 */
export async function uploadFileToServer(
  serverUrl: string,
  file: File | Blob,
  filename: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  const formatted = formatServerUrl(serverUrl);
  const formData = new FormData();
  formData.append("file", file, filename);

  const uploadEndpoint = `${formatted}/upload`;

  // Use XMLHttpRequest to get accurate progress updates on Android WebViews!
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", uploadEndpoint);

    // Track upload progress
    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const percent = Math.round((event.loaded / event.total) * 100);
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const res = JSON.parse(xhr.responseText);
          if (res.url) {
            resolve(res.url);
          } else {
            reject(new Error("Upload response missing url"));
          }
        } catch (e) {
          reject(new Error("Failed to parse upload server response"));
        }
      } else {
        reject(new Error(`Server responded with state ${xhr.status}: ${xhr.statusText}`));
      }
    };

    xhr.onerror = () => {
      reject(new Error("File upload failed due to network error"));
    };

    xhr.send(formData);
  });
}
export { dexieDb };
