import { useAuth } from "@clerk/react";
import { useCallback } from "react";

export class RequestError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export function useApi() {
  const { getToken } = useAuth();
  return useCallback(
    async <T>(path: string, options: RequestInit = {}): Promise<T> => {
      const token = await getToken();
      if (!token)
        throw new RequestError(
          "UNAUTHORIZED",
          "Your session expired. Sign in again.",
          401,
        );
      let response: Response;
      try {
        response = await fetch(
          `${(import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "")}/api${path}`,
          {
            ...options,
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
              ...options.headers,
            },
          },
        );
      } catch {
        throw new RequestError(
          "NETWORK_ERROR",
          "Could not reach StudyLocker. Check your connection and try again.",
          0,
        );
      }
      const body = await response
        .json()
        .catch(() => ({
          message: "The server returned an unexpected response.",
        }));
      if (!response.ok)
        throw new RequestError(
          body.code ?? "REQUEST_FAILED",
          body.message ?? "Please try again.",
          response.status,
        );
      return body as T;
    },
    [getToken],
  );
}
export const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
export function signedUpload(
  url: string,
  file: File,
  mime: string,
  onProgress: (value: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.timeout = 180000;
    xhr.setRequestHeader("Content-Type", mime);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable)
        onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onerror = () =>
      reject(new Error("The upload connection failed. Retry this file."));
    xhr.ontimeout = () =>
      reject(new Error("The upload timed out. Retry this file."));
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(
            new Error(
              "Storage could not accept this file. Check your allowance and try again.",
            ),
          );
    xhr.send(file);
  });
}
