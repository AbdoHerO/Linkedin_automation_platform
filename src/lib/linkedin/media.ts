import { LINKEDIN_REST_BASE } from "./config";
import { LinkedInApiError } from "./errors";
import { getFetch, linkedinRequest } from "./http";

/**
 * Media uploads for member-owned posts (owner = urn:li:person:{id}; the caller must match the owner).
 * Images API / Videos API / Documents API — learn.microsoft.com/linkedin/.../shares/*-api (2026).
 */

export const IMAGE_MAX_PIXELS = 36_152_320;
export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/gif"];
export const VIDEO_MIME_TYPES = ["video/mp4"];
export const VIDEO_MIN_BYTES = 75 * 1024;
export const VIDEO_MAX_BYTES = 500 * 1024 * 1024;
export const DOCUMENT_MIME_TYPES = ["application/pdf"];
export const DOCUMENT_MAX_BYTES = 100 * 1024 * 1024;

async function putBinary(url: string, token: string | null, data: Uint8Array, contentType?: string): Promise<Response> {
  const fetchFn = getFetch();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (contentType) headers["Content-Type"] = contentType;
  let response: Response;
  try {
    response = await fetchFn(url, { method: "PUT", headers, body: data as unknown as BodyInit, cache: "no-store" });
  } catch {
    throw new LinkedInApiError("NETWORK", "Upload to LinkedIn failed (network).", null, null, true);
  }
  if (!response.ok) {
    throw new LinkedInApiError("VALIDATION", `LinkedIn upload failed (${response.status}).`, response.status, null, response.status >= 500);
  }
  return response;
}

export async function uploadImage(params: { token: string; ownerUrn: string; data: Uint8Array; mimeType: string }): Promise<string> {
  if (!IMAGE_MIME_TYPES.includes(params.mimeType)) {
    throw new LinkedInApiError("VALIDATION", "LinkedIn images must be JPG, PNG or GIF.", null);
  }
  const init = await linkedinRequest<{ value?: { uploadUrl?: string; image?: string } }>({
    method: "POST",
    url: `${LINKEDIN_REST_BASE}/images?action=initializeUpload`,
    token: params.token,
    body: { initializeUploadRequest: { owner: params.ownerUrn } },
    versioned: true,
    restli: true,
  });
  const uploadUrl = init.data?.value?.uploadUrl;
  const image = init.data?.value?.image;
  if (!uploadUrl || !image) throw new LinkedInApiError("UNEXPECTED", "LinkedIn did not return an image upload URL.", init.status);
  // "The upload call requires a valid OAuth token in the 'Authorization' header."
  await putBinary(uploadUrl, params.token, params.data, params.mimeType);
  return image;
}

export async function uploadDocument(params: { token: string; ownerUrn: string; data: Uint8Array }): Promise<string> {
  if (params.data.byteLength > DOCUMENT_MAX_BYTES) {
    throw new LinkedInApiError("VALIDATION", "LinkedIn documents must be under 100 MB.", null);
  }
  const init = await linkedinRequest<{ value?: { uploadUrl?: string; document?: string } }>({
    method: "POST",
    url: `${LINKEDIN_REST_BASE}/documents?action=initializeUpload`,
    token: params.token,
    body: { initializeUploadRequest: { owner: params.ownerUrn } },
    versioned: true,
    restli: true,
  });
  const uploadUrl = init.data?.value?.uploadUrl;
  const document = init.data?.value?.document;
  if (!uploadUrl || !document) throw new LinkedInApiError("UNEXPECTED", "LinkedIn did not return a document upload URL.", init.status);
  await putBinary(uploadUrl, params.token, params.data);
  return document;
}

interface VideoInit {
  value?: {
    video?: string;
    uploadToken?: string;
    uploadInstructions?: Array<{ uploadUrl: string; firstByte: number; lastByte: number }>;
  };
}

export async function uploadVideo(params: {
  token: string;
  ownerUrn: string;
  data: Uint8Array;
  pollIntervalMs?: number;
  maxPolls?: number;
}): Promise<{ urn: string; processingStatus: string }> {
  const size = params.data.byteLength;
  if (size < VIDEO_MIN_BYTES || size > VIDEO_MAX_BYTES) {
    throw new LinkedInApiError("VALIDATION", "LinkedIn videos must be MP4 between 75 KB and 500 MB (3 s to 30 min).", null);
  }
  const init = await linkedinRequest<VideoInit>({
    method: "POST",
    url: `${LINKEDIN_REST_BASE}/videos?action=initializeUpload`,
    token: params.token,
    body: { initializeUploadRequest: { owner: params.ownerUrn, fileSizeBytes: size, uploadCaptions: false, uploadThumbnail: false } },
    versioned: true,
    restli: true,
  });
  const video = init.data?.value?.video;
  const instructions = init.data?.value?.uploadInstructions ?? [];
  if (!video || !instructions.length) throw new LinkedInApiError("UNEXPECTED", "LinkedIn did not return video upload instructions.", init.status);

  // Upload each part in order; keep the ETag of every part ("Ensure that you save eTag").
  const etags: string[] = [];
  for (const part of instructions) {
    const chunk = params.data.subarray(part.firstByte, part.lastByte + 1);
    const res = await putBinary(part.uploadUrl, null, chunk, "application/octet-stream");
    const etag = res.headers.get("etag");
    if (!etag) throw new LinkedInApiError("UNEXPECTED", "LinkedIn did not return an ETag for a video part.", res.status);
    etags.push(etag);
  }

  await linkedinRequest({
    method: "POST",
    url: `${LINKEDIN_REST_BASE}/videos?action=finalizeUpload`,
    token: params.token,
    body: { finalizeUploadRequest: { video, uploadToken: init.data?.value?.uploadToken ?? "", uploadedPartIds: etags } },
    versioned: true,
    restli: true,
  });

  // Status polling may be forbidden for write-only (w_member_social) tokens; treat 403 as "unknown, continue".
  const maxPolls = params.maxPolls ?? 20;
  for (let i = 0; i < maxPolls; i++) {
    try {
      const res = await linkedinRequest<{ status?: string; processingFailureReason?: string }>({
        method: "GET",
        url: `${LINKEDIN_REST_BASE}/videos/${encodeURIComponent(video)}`,
        token: params.token,
        versioned: true,
        restli: true,
      });
      const status = res.data?.status ?? "UNKNOWN";
      if (status === "AVAILABLE") return { urn: video, processingStatus: status };
      if (status === "PROCESSING_FAILED") {
        throw new LinkedInApiError("VALIDATION", `LinkedIn could not process the video: ${res.data?.processingFailureReason ?? "unknown reason"}.`, res.status);
      }
    } catch (error) {
      if (error instanceof LinkedInApiError && error.kind === "PERMISSION_DENIED") {
        return { urn: video, processingStatus: "UNKNOWN (status check not permitted with w_member_social)" };
      }
      throw error;
    }
    await new Promise((r) => setTimeout(r, params.pollIntervalMs ?? 5000));
  }
  return { urn: video, processingStatus: "PROCESSING" };
}
