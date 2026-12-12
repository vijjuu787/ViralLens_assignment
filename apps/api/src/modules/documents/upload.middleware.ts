import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import os from "node:os";
import { env } from "../../config/env.js";
import { HttpError } from "../../middleware/error-handler.js";

const upload = multer({
  storage: multer.diskStorage({
    destination: (_request, _file, callback) => {
      callback(null, os.tmpdir());
    },
    filename: (_request, _file, callback) => {
      callback(null, `virallens-${randomUUID()}.pdf`);
    },
  }),
  limits: {
    fileSize: env.MAX_FILE_SIZE_BYTES,
    files: 1,
    fields: 8,
    fieldSize: 1024,
  },
  fileFilter: (_request, file, callback) => {
    if (file.mimetype.toLowerCase() !== "application/pdf") {
      callback(new HttpError(400, "Only PDF files can be uploaded"));
      return;
    }
    callback(null, true);
  },
});

function uploadFailure(error: unknown): HttpError {
  if (error instanceof HttpError) {
    return error;
  }
  if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
    return new HttpError(413, `File exceeds the ${env.MAX_FILE_SIZE_MB} MB limit`);
  }
  return new HttpError(400, "Invalid file");
}

async function removeTempFile(filePath: string | undefined): Promise<void> {
  if (!filePath) {
    return;
  }
  await rm(filePath, { force: true });
}

export function handlePdfUpload(request: Request, response: Response, next: NextFunction): void {
  upload.single("file")(request, response, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    void removeTempFile(request.file?.path).finally(() => {
      next(uploadFailure(error));
    });
  });
}

export async function discardUploadedTempFile(request: Request): Promise<void> {
  await removeTempFile(request.file?.path);
}
