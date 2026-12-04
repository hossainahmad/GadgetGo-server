import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { ApiError } from "../utils/ApiError.js";

export const uploadRouter = Router();

const uploadSchema = z.object({
  image: z.string().min(20, "An image is required"),
});

/**
 * Proxies imgbb so the API key never reaches the browser. Accepts a data URL
 * or a bare base64 string and returns the hosted URL.
 */
uploadRouter.post("/", verifyToken, async (req, res) => {
  if (!env.IMGBB_API_KEY) {
    throw new ApiError(
      503,
      "Image uploads are not configured. Add IMGBB_API_KEY to the server environment.",
    );
  }

  const { image } = uploadSchema.parse(req.body);
  const base64 = image.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");

  if (base64.length > 8_000_000) {
    throw ApiError.badRequest("Image is too large — keep it under about 6 MB");
  }

  const form = new FormData();
  form.append("image", base64);

  let response: Response;
  try {
    response = await fetch(
      `https://api.imgbb.com/1/upload?key=${env.IMGBB_API_KEY}`,
      {
        method: "POST",
        body: form,
        // Without a deadline a slow image host would hold the request open.
        signal: AbortSignal.timeout(15_000),
      },
    );
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new ApiError(504, "The image host took too long to respond");
    }
    throw new ApiError(502, "Could not reach the image host");
  }

  const payload = (await response.json().catch(() => null)) as
    | {
        success?: boolean;
        data?: { display_url?: string; url?: string };
        error?: { message?: string };
      }
    | null;

  if (!response.ok || !payload?.success || !payload.data) {
    throw new ApiError(
      502,
      payload?.error?.message ?? "The image host rejected the upload",
    );
  }

  res.status(201).json({
    url: payload.data.display_url ?? payload.data.url,
  });
});
