import { google } from "googleapis";
import { Readable } from "stream";
import { getGoogleAuth } from "@eg/google/auth";
import { getLocaleSuffix } from "./drive-versions";
import { throwIfDbError } from "@eg/db/errors";
import { versionedImageUrl } from "@/lib/image-version";

const DS_IMAGES_FOLDER_NAME = "DS Images";

/**
 * Find a file by exact name within a specific Google Drive folder.
 * Returns the Drive file ID and mimeType, or null if not found.
 */
export interface DriveFileInfo {
  id: string;
  mimeType: string;
  modifiedTime?: string;
}

async function findFileInFolder(
  folderId: string,
  fileName: string
): Promise<DriveFileInfo | null> {
  const auth = getGoogleAuth();
  const drive = google.drive({ version: "v3", auth });

  const res = await drive.files.list({
    q: `'${folderId}' in parents and name = '${fileName}' and mimeType contains 'image/' and trashed = false`,
    fields: "files(id, name, mimeType, modifiedTime)",
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
    pageSize: 1,
  });

  const file = res.data.files?.[0];
  if (!file?.id || !file.mimeType) return null;
  return { id: file.id, mimeType: file.mimeType, modifiedTime: file.modifiedTime ?? undefined };
}

/**
 * Download a file from Google Drive by file ID.
 * Returns the file bytes as a Buffer.
 */
async function downloadFile(fileId: string): Promise<Buffer> {
  const auth = getGoogleAuth();
  const drive = google.drive({ version: "v3", auth });

  const res = await drive.files.get(
    { fileId, alt: "media", supportsAllDrives: true },
    { responseType: "arraybuffer" }
  );

  return Buffer.from(res.data as ArrayBuffer);
}

/**
 * Delete every file in a Drive folder whose name starts with the given
 * prefix (e.g. "ECW526_hardware_zh") regardless of extension.
 * Returns the number of files trashed. Non-fatal: errors are logged
 * but don't throw.
 */
export async function deleteDriveFilesByPrefix(
  folderId: string,
  namePrefix: string,
): Promise<number> {
  const auth = getGoogleAuth();
  const drive = google.drive({ version: "v3", auth });

  try {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false and name contains '${namePrefix.replace(/'/g, "\\'")}'`,
      fields: "files(id, name)",
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      pageSize: 100,
    });
    const files = (res.data.files ?? []).filter((f) =>
      f.name?.toLowerCase().startsWith(namePrefix.toLowerCase()),
    );
    let trashed = 0;
    for (const f of files) {
      if (!f.id) continue;
      try {
        await drive.files.update({
          fileId: f.id,
          requestBody: { trashed: true },
          supportsAllDrives: true,
        });
        trashed++;
      } catch (err) {
        console.error(
          `[deleteDriveFilesByPrefix] trash ${f.name} failed:`,
          err instanceof Error ? err.message : String(err),
        );
      }
    }
    return trashed;
  } catch (err) {
    console.error(
      `[deleteDriveFilesByPrefix] list failed:`,
      err instanceof Error ? err.message : String(err),
    );
    return 0;
  }
}

/**
 * Resolve the DS Images folder for a given product line + locale.
 *
 * Drive layout convention:
 *   Model Datasheet/
 *   ├── Cloud AP/              ← EN product line folder
 *   │   └── DS Images/         ← this is enDsImagesFolderId
 *   ├── Cloud AP_ja/           ← JA product line folder (sibling)
 *   │   └── DS Images/
 *   └── Cloud AP_zh/           ← ZH product line folder (sibling)
 *       └── DS Images/
 *
 * Given the EN DS Images folder ID + the product line name + a locale, this
 * function walks up to the Model Datasheet root, finds the `<name>_<suffix>`
 * sibling, and returns the `DS Images` subfolder inside it.
 *
 * If `DS Images` doesn't exist inside the locale product line folder, it is
 * auto-created. If the locale product line folder itself doesn't exist,
 * throws — creating whole product lines is a PM decision, not automatic.
 *
 * For English (locale === "en" or falsy) this short-circuits and returns
 * enDsImagesFolderId directly.
 */
// In-memory cache for resolved locale DS Images folder IDs. Keyed by
// `${enDsImagesFolderId}:${locale}`. Persists within a single serverless
// invocation (one sync run) and is discarded after. This eliminates
// redundant Drive API lookups when syncing multiple products that share
// the same product line + locale.
const _localeFolderCache = new Map<string, Promise<string>>();

// Same idea, but for the locale product-line folder itself (e.g.
// "Cloud Camera_zh"). Keyed by `${enLineFolderId}:${locale}`.
const _localeLineFolderCache = new Map<string, Promise<string>>();

/**
 * Memoise the PROMISE, not the value.
 *
 * Both caches above used to be filled only once a lookup had finished. With
 * products syncing one at a time that was fine; with several in flight, the
 * first N callers all miss together, all walk Drive, and — because the
 * lookups auto-create a missing folder — all create one. Sharing the pending
 * promise means the second caller waits on the first instead.
 *
 * A failed lookup is evicted so a transient Drive error does not become the
 * answer for the rest of a warm instance's life.
 */
function memoInFlight(
  cache: Map<string, Promise<string>>,
  key: string,
  run: () => Promise<string>,
): Promise<string> {
  const hit = cache.get(key);
  if (hit) return hit;
  const pending = run();
  cache.set(key, pending);
  pending.catch(() => {
    if (cache.get(key) === pending) cache.delete(key);
  });
  return pending;
}

/**
 * Look up the locale-sibling product line folder (e.g. "Cloud Camera_zh")
 * given the EN line folder ID + locale. Auto-creates the locale line folder
 * if missing — PMs forget to set it up and we'd rather just create the
 * canonical name than fail every sync until they remember.
 *
 * Tolerates a few common PM typos before giving up and creating fresh:
 * canonical "Cloud Camera_zh", "Cloud Camera_zh-TW", "Cloud Camera_ZH", etc.
 *
 * Returns the locale line folder's Drive ID. Throws only on unrecoverable
 * errors (root not found, Drive API failure).
 */
export async function resolveLocaleLineFolder(params: {
  enLineFolderId: string;
  lineName: string;
  locale: string | null | undefined;
}): Promise<string> {
  const { enLineFolderId, lineName, locale } = params;

  if (!locale || locale === "en") return enLineFolderId;

  const suffix = getLocaleSuffix(locale);
  if (!suffix || suffix === "en") return enLineFolderId;

  return memoInFlight(_localeLineFolderCache, `${enLineFolderId}:${locale}`, () =>
    lookupLocaleLineFolder(enLineFolderId, lineName, suffix, locale),
  );
}

async function lookupLocaleLineFolder(
  enLineFolderId: string,
  lineName: string,
  suffix: string,
  locale: string,
): Promise<string> {
  const auth = getGoogleAuth();
  const drive = google.drive({ version: "v3", auth });

  // Walk up: enLineFolderId → rootFolderId
  const enLineFolder = await drive.files.get({
    fileId: enLineFolderId,
    fields: "parents",
    supportsAllDrives: true,
  });
  const rootFolderId = enLineFolder.data.parents?.[0];
  if (!rootFolderId) {
    throw new Error(
      `EN product line folder ${enLineFolderId} has no parent — cannot search for locale sibling`,
    );
  }

  const canonicalName = `${lineName}_${suffix}`;

  // Try canonical name first, then a few common PM-typo variants. We
  // accept the first match silently when canonical, warn otherwise.
  const candidateNames = [
    canonicalName,
    // PM typos we'll forgive (logged but used)
    `${lineName}_${locale}`,                   // e.g. Cloud Camera_zh-TW
    `${lineName}_${locale.replace("-", "_")}`, // Cloud Camera_zh_TW
    `${lineName}_${suffix.toUpperCase()}`,     // Cloud Camera_ZH
    locale === "ja" ? `${lineName}_jp` : null, // legacy JP naming
  ].filter((n): n is string => !!n && n !== "");

  for (const name of candidateNames) {
    const res = await drive.files.list({
      q: `'${rootFolderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and name = '${name.replace(/'/g, "\\'")}' and trashed = false`,
      fields: "files(id, name)",
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      pageSize: 1,
    });
    const found = res.data.files?.[0]?.id;
    if (found) {
      if (name !== canonicalName) {
        console.warn(
          `[drive] Locale line folder name "${name}" doesn't match canonical "${canonicalName}". ` +
            `Using it for now; consider renaming in Drive for consistency.`,
        );
      }
      return found;
    }
  }

  // Nothing found — auto-create the canonical sibling so generate-pdf /
  // upload-image / sync don't keep failing until the PM realises.
  console.info(
    `[drive] Auto-creating locale line folder "${canonicalName}" under root ${rootFolderId}.`,
  );
  const createRes = await drive.files.create({
    requestBody: {
      name: canonicalName,
      mimeType: "application/vnd.google-apps.folder",
      parents: [rootFolderId],
    },
    supportsAllDrives: true,
    fields: "id",
  });
  const newId = createRes.data.id;
  if (!newId) {
    throw new Error(`Failed to create locale line folder "${canonicalName}"`);
  }
  return newId;
}

export async function resolveLocaleDsImagesFolder(params: {
  enDsImagesFolderId: string;
  lineName: string;
  locale: string | null | undefined;
}): Promise<string> {
  const { enDsImagesFolderId, lineName, locale } = params;

  if (!locale || locale === "en") return enDsImagesFolderId;

  const suffix = getLocaleSuffix(locale);
  if (!suffix || suffix === "en") return enDsImagesFolderId;

  return memoInFlight(_localeFolderCache, `${enDsImagesFolderId}:${locale}`, () =>
    lookupLocaleDsImagesFolder(enDsImagesFolderId, lineName, suffix, locale),
  );
}

async function lookupLocaleDsImagesFolder(
  enDsImagesFolderId: string,
  lineName: string,
  suffix: string,
  locale: string,
): Promise<string> {
  const auth = getGoogleAuth();
  const drive = google.drive({ version: "v3", auth });

  // Walk up: enDsImagesFolderId → enLineFolderId
  const enDsFolder = await drive.files.get({
    fileId: enDsImagesFolderId,
    fields: "parents",
    supportsAllDrives: true,
  });
  const enLineFolderId = enDsFolder.data.parents?.[0];
  if (!enLineFolderId) {
    throw new Error(
      `EN DS Images folder ${enDsImagesFolderId} has no parent — cannot locate ${lineName}_${suffix}`,
    );
  }

  // Resolve sibling locale line folder (auto-creates if missing).
  const localeLineFolderId = await resolveLocaleLineFolder({
    enLineFolderId,
    lineName,
    locale,
  });

  // Find DS Images subfolder inside the locale line folder
  const imagesSearchRes = await drive.files.list({
    q: `'${localeLineFolderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and name = '${DS_IMAGES_FOLDER_NAME}' and trashed = false`,
    fields: "files(id)",
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
    pageSize: 1,
  });

  const existingDsImagesId = imagesSearchRes.data.files?.[0]?.id;
  if (existingDsImagesId) {
    return existingDsImagesId;
  }

  // Auto-create DS Images subfolder
  console.info(`[drive] Creating "${DS_IMAGES_FOLDER_NAME}" inside "${lineName}_${suffix}"`);
  const createRes = await drive.files.create({
    requestBody: {
      name: DS_IMAGES_FOLDER_NAME,
      mimeType: "application/vnd.google-apps.folder",
      parents: [localeLineFolderId],
    },
    supportsAllDrives: true,
    fields: "id",
  });
  const newId = createRes.data.id;
  if (!newId) {
    throw new Error(`Failed to create DS Images folder in ${lineName}_${suffix}`);
  }
  return newId;
}

/**
 * Upload an image file to a Google Drive folder.
 * If a file with the same name exists, it will be updated (overwritten).
 * Returns the Drive file ID.
 */
export async function uploadImageToDrive(
  folderId: string,
  fileName: string,
  buffer: Buffer,
  mimeType: string
): Promise<string> {
  const auth = getGoogleAuth();
  const drive = google.drive({ version: "v3", auth });

  // Check if file already exists in the folder
  const existing = await findFileInFolder(folderId, fileName);

  if (existing) {
    // Update existing file
    const res = await drive.files.update({
      fileId: existing.id,
      media: {
        mimeType,
        body: Readable.from(buffer),
      },
      supportsAllDrives: true,
    });
    return res.data.id!;
  } else {
    // Create new file
    const res = await drive.files.create({
      requestBody: {
        name: fileName,
        parents: [folderId],
      },
      media: {
        mimeType,
        body: Readable.from(buffer),
      },
      fields: "id",
      supportsAllDrives: true,
    });
    return res.data.id!;
  }
}

/**
 * Trim uniform transparent padding from PNG images. PM-supplied renders
 * often sit on a huge transparent canvas (SE110: the product occupied only
 * 61% × 24% of a 3800×2850 canvas), which makes the datasheet <img> render
 * the product tiny inside its box. Trimming at sync time fixes every
 * consumer (cover, hardware page, dashboards) at once.
 *
 * PNG-only on purpose: sharp's trim() keys off the top-left pixel, which is
 * reliably the transparent canvas for renders but could eat legitimate
 * white margins from lossy JPG photos. Failures pass the buffer through.
 */
async function trimTransparentEdges(buffer: Buffer, mimeType: string): Promise<Buffer> {
  if (mimeType !== "image/png") return buffer;
  try {
    const sharp = (await import("sharp")).default;
    return await sharp(buffer).trim().png().toBuffer();
  } catch (err) {
    console.warn(
      "[trimTransparentEdges] pass-through:",
      err instanceof Error ? err.message : String(err),
    );
    return buffer;
  }
}

/**
 * Crop the flat margin around an antenna-pattern plot.
 *
 * Same idea as trimTransparentEdges with one deliberate difference: this
 * also trims OPAQUE borders, so the white surround on a JPG export goes
 * too. That is safe here and wrong there — a radio pattern is a lab plot
 * whose border is padding, while a product photo's white edge may be part
 * of the shot.
 *
 * Why it matters: PM exports of the same 850x620 canvas run anywhere from
 * 84% to 100% content fill, so two plots that look identical in Drive used
 * to print at noticeably different sizes. Trimming makes the datasheet
 * column the ONLY thing that decides how big a plot prints.
 *
 * Threshold 15/255 tolerates JPEG ringing around the border without
 * reaching the chart's lightest gridline (measured across all 72 uploaded
 * plots: same crop as a per-channel Pillow reference, no over-trims).
 * Failures pass the buffer through — an untrimmed plot still renders.
 */
export async function trimPlotMargin(
  buffer: Buffer,
  mimeType: string,
): Promise<Buffer> {
  if (!["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(mimeType)) {
    return buffer;
  }
  try {
    const sharp = (await import("sharp")).default;
    // No format call: sharp re-encodes as the input format, so the URL's
    // extension keeps matching the bytes behind it.
    return await sharp(buffer).trim({ threshold: 15 }).toBuffer();
  } catch (err) {
    console.warn(
      "[trimPlotMargin] pass-through:",
      err instanceof Error ? err.message : String(err),
    );
    return buffer;
  }
}

export interface ImageSyncResult {
  product_image_url: string | null;
  hardware_image_url: string | null;
  /** Optional second hardware render ({model}_hardware_2.*) — DC lines. */
  hardware_image_2_url: string | null;
  /**
   * True when the Drive folder was successfully listed, so the caller can
   * trust `null` fields to mean "the file is not in Drive" (and therefore
   * safe to clear the corresponding DB column). When false (Drive lookup
   * failed for any reason), the caller must NOT treat nulls as deletes.
   */
  folder_listed: boolean;
  /**
   * DB columns whose sync ERRORED — a download that 429'd, a Storage upload
   * that failed. `folder_listed` alone cannot express this: the listing
   * worked, the file is there, and the URL is still null. Reading that as
   * "deleted from Drive" is how a transient Google hiccup wiped a product's
   * artwork until somebody noticed the datasheet had no picture in it.
   * Callers must not clear a column named here.
   */
  failed: ("product_image" | "hardware_image" | "hardware_image_2")[];
  /**
   * The folder listed successfully and contained NOTHING. Almost always a
   * misconfiguration rather than a mass deletion — `ds_images_folder_id`
   * pointed at the product-line folder instead of its DS Images child is a
   * documented recurring mistake, and it would otherwise clear every image
   * on the line in one pass.
   */
  folder_empty: boolean;
}

/**
 * May the caller clear the DB column for `field`?
 *
 * Only when Drive gave a straight answer: the folder listed, it was not
 * empty, and this particular image did not error on the way through. Every
 * other combination means "we do not know", and the safe reading of "we do
 * not know" is to leave what is on record alone — a stale image is a much
 * smaller problem than a datasheet with no picture in it.
 */
export function canClear(
  result: Pick<ImageSyncResult, "folder_listed" | "folder_empty" | "failed">,
  field: ImageSyncResult["failed"][number],
): boolean {
  return result.folder_listed && !result.folder_empty && !result.failed.includes(field);
}


/**
 * List every file in a Drive folder and return a map from lowercase
 * filename → DriveFileInfo. Used by sync to do one listing call instead
 * of per-file lookups.
 */
async function listFilesInFolder(
  folderId: string,
): Promise<Map<string, DriveFileInfo> | null> {
  const auth = getGoogleAuth();
  const drive = google.drive({ version: "v3", auth });

  try {
    const out = new Map<string, DriveFileInfo>();
    let pageToken: string | undefined;
    do {
      const res = await drive.files.list({
        q: `'${folderId}' in parents and trashed = false and mimeType contains 'image/'`,
        fields: "nextPageToken, files(id, name, mimeType, modifiedTime)",
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
        pageSize: 1000,
        pageToken,
      });
      for (const f of res.data.files ?? []) {
        if (!f.id || !f.name || !f.mimeType) continue;
        out.set(f.name.toLowerCase(), {
          id: f.id,
          mimeType: f.mimeType,
          modifiedTime: f.modifiedTime ?? undefined,
        });
      }
      pageToken = res.data.nextPageToken ?? undefined;
    } while (pageToken);
    return out;
  } catch (err) {
    console.error(
      `[listFilesInFolder] ${folderId} failed:`,
      err instanceof Error ? err.message : String(err),
    );
    return null;
  }
}

/**
 * Naming rule:
 *   {Model}_product.png   — product photo (cover page)
 *   {Model}_hardware.png  — hardware overview photo
 *   {Model}_radio_{Band}_{Plane}.png — radio pattern (AP only, e.g. ECW526_radio_2.4G_H.png)
 *
 * Images are searched in the product line's DS Images folder first,
 * then fall back to a global Drive search.
 */
/**
 * Options for syncProductImages.
 * Pass existingImages to enable smart sync — only re-download if Drive file is newer.
 */
export interface ImageSyncOptions {
  /**
   * Share one folder listing across every product of a run. Omit and this
   * call lists the folder itself, exactly as before.
   */
  listing?: DriveListingCache;
  /** Existing image URLs from DB — used to check Storage timestamps */
  existingImages?: {
    product_image?: string;
    hardware_image?: string;
    hardware_image_2?: string;
  };
  /**
   * Force re-download even when Drive modifiedTime <= Storage last-modified.
   * The smart-sync timestamp check is unreliable when a Drive file is
   * MOVED into the folder (Google preserves the original modifiedTime) or
   * replaced with content whose timestamp ends up older than the last
   * sync — the stale Storage copy then never refreshes. Force mode bypasses
   * the check so "Force full re-sync" actually re-pulls every image.
   */
  force?: boolean;
}

/**
 * One Drive listing per folder per sync run.
 *
 * Every product on a line shares the line's DS Images folder, and every
 * locale image shares the locale folder — yet each product listed them
 * again: two Drive calls per product for the EN folder (is it trashed? what
 * is in it?) and one more per locale. Cloud AP is 27 products, 17 with a
 * locale, so one run made roughly 70 identical listings of three folders.
 *
 * Memoises the PROMISE so that products syncing concurrently share one
 * in-flight request instead of all missing at once. Scoped to a run on
 * purpose: a module-level cache would survive on a warm instance and show
 * the next sync a listing from before the PM uploaded the file they are
 * waiting on. The two fetchers are injectable for the tests only.
 */
export class DriveListingCache {
  private readonly listings = new Map<string, Promise<Map<string, DriveFileInfo> | null>>();
  private readonly availability = new Map<string, Promise<boolean>>();

  constructor(
    private readonly listFolder: (
      folderId: string,
    ) => Promise<Map<string, DriveFileInfo> | null> = listFilesInFolder,
    private readonly folderIsUnavailable: (folderId: string) => Promise<boolean> = folderUnavailable,
  ) {}

  /** `listFilesInFolder`, once per folder. */
  list(folderId: string): Promise<Map<string, DriveFileInfo> | null> {
    let pending = this.listings.get(folderId);
    if (!pending) {
      pending = this.listFolder(folderId);
      this.listings.set(folderId, pending);
    }
    return pending;
  }

  /** `folderUnavailable`, once per folder. */
  unavailable(folderId: string): Promise<boolean> {
    let pending = this.availability.get(folderId);
    if (!pending) {
      pending = this.folderIsUnavailable(folderId);
      this.availability.set(folderId, pending);
    }
    return pending;
  }
}

export interface LocalizedImageSyncResult {
  /** Resolved public URL if a file was found, otherwise null */
  url: string | null;
  /**
   * True if the locale DS Images folder was successfully listed. When
   * combined with `url === null`, signals that the file has been deleted
   * from Drive (so the translation row's hardware_image should be cleared).
   * False if the folder couldn't be resolved / listed — caller must NOT
   * interpret nulls as deletes.
   */
  folder_listed: boolean;
}

/**
 * Sync a single locale's hardware image for a product from its locale-
 * specific DS Images folder, writing the result into product_translations.
 *
 * Unlike syncProductImages (which covers the EN canonical image in
 * products.hardware_image), this targets the per-locale translation row and
 * only handles hardware_image (product_image and radio patterns are shared
 * across locales and live in the products table).
 *
 * Return value includes `folder_listed` so the caller can distinguish "file
 * deleted from Drive" (clear product_translations.hardware_image) from
 * "Drive lookup failed" (leave alone).
 */
export async function syncLocalizedHardwareImage(params: {
  modelName: string;
  /**
   * NOTE: there is no `productId` here on purpose. `product_translations`
   * references `products(model_name)`, not `products(id)`, so the three call
   * sites that passed a uuid produced a foreign-key violation on every
   * insert — swallowed, because nothing read the error. Locale hardware
   * images have therefore never once been recorded. Taking the parameter
   * away is what stops it coming back.
   */
  locale: string;
  lineName: string;
  enDsImagesFolderId: string;
  supabase: ReturnType<typeof import("@eg/db/admin").createAdminClient>;
  /** See ImageSyncOptions.listing. */
  listing?: DriveListingCache;
}): Promise<LocalizedImageSyncResult> {
  const { modelName, locale, lineName, enDsImagesFolderId, supabase, listing } = params;

  const suffix = getLocaleSuffix(locale);
  if (!suffix || suffix === "en") return { url: null, folder_listed: false };

  let localeFolderId: string;
  try {
    localeFolderId = await resolveLocaleDsImagesFolder({
      enDsImagesFolderId,
      lineName,
      locale,
    });
  } catch (err) {
    // Locale product line folder missing → nothing to sync yet (do NOT
    // treat this as a delete signal)
    console.info(
      `[syncLocalizedHardwareImage] Skipping ${modelName} ${locale}: ${err instanceof Error ? err.message : String(err)}`,
    );
    return { url: null, folder_listed: false };
  }

  // One authoritative view of the folder — shared across the run when the
  // caller passed a cache, listed here otherwise.
  const fileMap = await (listing ?? new DriveListingCache()).list(localeFolderId);
  if (!fileMap) {
    return { url: null, folder_listed: false };
  }

  // Find matching file
  let matched: { file: DriveFileInfo; ext: string; fileName: string } | null = null;
  for (const ext of ["png", "jpg", "jpeg", "webp"]) {
    const fileName = `${modelName}_hardware_${suffix}.${ext}`;
    const file = fileMap.get(fileName.toLowerCase());
    if (file) {
      matched = { file, ext, fileName };
      break;
    }
  }

  if (!matched) {
    // Folder listed successfully but file not present → delete signal.
    // Clear product_translations.hardware_image (only this field).
    const { data: existingTranslation } = await supabase
      .from("product_translations" as "products")
      .select("id, hardware_image")
      .eq("product_id", modelName)
      .eq("locale", locale)
      .single() as { data: { id: string; hardware_image: string | null } | null };

    if (existingTranslation?.hardware_image) {
      throwIfDbError(`${modelName} ${locale} hardware_image clear`)(
        await supabase
          .from("product_translations" as "products")
          .update({ hardware_image: null })
          .eq("id", existingTranslation.id),
      );
    }
    return { url: null, folder_listed: true };
  }

  const { file, fileName } = matched;
  const buffer = await trimTransparentEdges(await downloadFile(file.id), file.mimeType);
  const storagePath = `images/${modelName}/${fileName}`;

  const { error } = await supabase.storage
    .from("datasheets")
    .upload(storagePath, buffer, {
      contentType: file.mimeType,
      upsert: true,
    });
  if (error) {
    console.error(`[syncLocalizedHardwareImage] Storage upload failed for ${fileName}: ${error.message}`);
    return { url: null, folder_listed: true };
  }

  const { data: urlData } = supabase.storage.from("datasheets").getPublicUrl(storagePath);
  const publicUrl = versionedImageUrl(urlData.publicUrl, buffer);

  // Upsert into product_translations (hardware_image field only —
  // other fields untouched)
  const { data: existingTranslation } = await supabase
    .from("product_translations" as "products")
    .select("id")
    .eq("product_id", modelName)
    .eq("locale", locale)
    .single() as { data: { id: string } | null };

  if (existingTranslation) {
    throwIfDbError(`${modelName} ${locale} hardware_image update`)(
      await supabase
        .from("product_translations" as "products")
        .update({ hardware_image: publicUrl })
        .eq("id", existingTranslation.id),
    );
  } else {
    throwIfDbError(`${modelName} ${locale} hardware_image insert`)(
      await supabase
        .from("product_translations" as "products")
        .insert({ product_id: modelName, locale, hardware_image: publicUrl }),
    );
  }

  return { url: publicUrl, folder_listed: true };
}

/**
 * True when the folder is missing or in the trash.
 *
 * Matters because a trashed folder still LISTS cleanly — its children are
 * trashed too, so the query returns zero files rather than an error. Callers
 * that treat "listed, but empty" as "the PM deleted the images" would then
 * wipe the DB columns. Treat it as "couldn't look" instead.
 */
async function folderUnavailable(folderId: string): Promise<boolean> {
  const auth = getGoogleAuth();
  const drive = google.drive({ version: "v3", auth });
  try {
    const { data } = await drive.files.get({
      fileId: folderId,
      fields: "trashed, name",
      supportsAllDrives: true,
    });
    if (data.trashed) {
      console.warn(
        `[drive-images] folder "${data.name}" (${folderId}) is in the trash — ` +
          `treating as unreadable so its images aren't mistaken for deletions.`,
      );
      return true;
    }
    return false;
  } catch (err) {
    console.warn(`[drive-images] folder ${folderId} unreadable: ${(err as Error).message}`);
    return true;
  }
}

export async function syncProductImages(
  modelName: string,
  supabase: ReturnType<typeof import("@eg/db/admin").createAdminClient>,
  dsImagesFolderId?: string | null,
  options?: ImageSyncOptions
): Promise<ImageSyncResult> {
  const result: ImageSyncResult = {
    product_image_url: null,
    hardware_image_url: null,
    hardware_image_2_url: null,
    folder_listed: false,
    failed: [],
    folder_empty: false,
  };

  // No folder → nothing to sync, nothing to delete (caller should keep
  // whatever it already has). Same for a trashed one: it lists as empty,
  // which would otherwise read as "every image was deleted".
  if (!dsImagesFolderId) return result;
  // A throwaway cache is exactly the old behaviour: one listing per call.
  const listing = options?.listing ?? new DriveListingCache();
  if (await listing.unavailable(dsImagesFolderId)) return result;

  // One list call gives us a complete view of what's in the folder. If
  // this fails we leave folder_listed = false so the caller doesn't
  // misinterpret missing files as deletions.
  const fileMap = await listing.list(dsImagesFolderId);
  if (!fileMap) return result;
  result.folder_listed = true;
  result.folder_empty = fileMap.size === 0;

  const imageTypes = [
    { suffix: "product", key: "product_image_url" as const, dbField: "product_image" as const },
    { suffix: "hardware", key: "hardware_image_url" as const, dbField: "hardware_image" as const },
    // Optional second hardware render (e.g. rear view) — Data Center lines.
    { suffix: "hardware_2", key: "hardware_image_2_url" as const, dbField: "hardware_image_2" as const },
  ];

  for (const { suffix, key, dbField } of imageTypes) {
    // Try .png first, then .jpg
    let matched: { file: DriveFileInfo; ext: string; fileName: string } | null = null;
    for (const ext of ["png", "jpg", "jpeg", "webp"]) {
      const fileName = `${modelName}_${suffix}.${ext}`;
      const file = fileMap.get(fileName.toLowerCase());
      if (file) {
        matched = { file, ext, fileName };
        break;
      }
    }

    if (!matched) {
      // File not in Drive — result[key] stays null. Combined with
      // folder_listed = true, caller treats this as a delete signal
      // when an existing URL was on record.
      continue;
    }

    const { file, ext, fileName } = matched;

    try {
      const storagePath = `images/${modelName}/${modelName}_${suffix}.${ext}`;

      // Smart sync: if we have an existing image, compare Drive modifiedTime
      // with Storage last-modified to skip unnecessary re-downloads.
      // Force mode skips this check entirely (always re-download).
      const existingUrl = options?.existingImages?.[dbField];
      if (!options?.force && existingUrl && file.modifiedTime) {
        try {
          const headRes = await fetch(existingUrl, { method: "HEAD" });
          const storageLastMod = headRes.headers.get("last-modified");
          if (storageLastMod) {
            const driveTime = new Date(file.modifiedTime).getTime();
            const storageTime = new Date(storageLastMod).getTime();
            if (storageTime >= driveTime) {
              // Storage is up-to-date, skip re-download
              result[key] = existingUrl;
              continue;
            }
            // Drive is newer — fall through to re-download
            console.info(`${fileName}: Drive updated (${file.modifiedTime}), re-syncing...`);
          }
        } catch {
          // HEAD request failed — fall through to re-download
        }
      }

      const buffer = await trimTransparentEdges(await downloadFile(file.id), file.mimeType);

      const { error } = await supabase.storage
        .from("datasheets")
        .upload(storagePath, buffer, {
          contentType: file.mimeType,
          upsert: true,
        });

      if (error) {
        console.error(`Failed to upload ${fileName}:`, error.message);
        result.failed.push(dbField);
        continue;
      }

      const { data: urlData } = supabase.storage
        .from("datasheets")
        .getPublicUrl(storagePath);

      result[key] = versionedImageUrl(urlData.publicUrl, buffer);
    } catch (err) {
      console.error(
        `Failed to sync ${fileName}:`,
        err instanceof Error ? err.message : String(err)
      );
      result.failed.push(dbField);
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Series datasheet images (ds_scope='series' lines)
// ---------------------------------------------------------------------------

/**
 * Images JSONB shape stored on line_datasheets.images.
 * hw_pages entries are ORDERED: page 1 = base models (no "W" suffix),
 * page 2 = "W" variants. A page with no images is omitted.
 */
export interface SeriesImages {
  hero: string | null;
  cover_product: string | null;
  architecture: string | null;
  hw_pages: { subtitle: string; images: string[] }[];
}

/**
 * Naming rule (flat files in the line's DS Images folder — NO global
 * Drive fallback, unlike per-model images):
 *   series_hero.{png|jpg|jpeg|webp}          — cover full-bleed background
 *   series_cover_product.*                   — cover floating product shot
 *   series_architecture.*                    — architecture diagram (page 2;
 *                                              caption baked into the image)
 *   series_hw1_a.* / series_hw1_b.*          — Hardware Overview page 1
 *                                              (non-W models), top / bottom
 *   series_hw2_a.* / series_hw2_b.*          — Hardware Overview page 2
 *                                              ("W" models), top / bottom
 *
 * Always re-downloads on sync (7 small files; skipping the smart HEAD check
 * keeps this simple and immune to the Drive move/timestamp pitfalls).
 */
export async function syncSeriesImages(params: {
  lineName: string;
  dsImagesFolderId: string | null | undefined;
  /** model_names of the line — used to derive hw-page subtitles */
  modelNames: string[];
  supabase: ReturnType<typeof import("@eg/db/admin").createAdminClient>;
}): Promise<{ images: SeriesImages; folder_listed: boolean }> {
  const { lineName, dsImagesFolderId, modelNames, supabase } = params;

  // Subtitles derived by W-variant grouping, alphabetical (matches the
  // draft: "E5-NA08/ E5-NB08/ E5-NB16").
  const sorted = [...modelNames].sort((a, b) => a.localeCompare(b));
  const baseModels = sorted.filter((m) => !/w$/i.test(m));
  const wModels = sorted.filter((m) => /w$/i.test(m));

  const images: SeriesImages = {
    hero: null,
    cover_product: null,
    architecture: null,
    hw_pages: [],
  };

  if (!dsImagesFolderId) return { images, folder_listed: false };

  const fileMap = await listFilesInFolder(dsImagesFolderId);
  if (!fileMap) return { images, folder_listed: false };

  const lineSlug = lineName.replace(/\s+/g, "_");

  /** Find series_{slot}.{ext} in the folder, upload to Storage, return URL. */
  async function pull(slot: string): Promise<string | null> {
    for (const ext of ["png", "jpg", "jpeg", "webp"]) {
      const fileName = `series_${slot}.${ext}`;
      const file = fileMap!.get(fileName.toLowerCase());
      if (!file) continue;
      try {
        const buffer = await trimTransparentEdges(await downloadFile(file.id), file.mimeType);
        const storagePath = `images/_series/${lineSlug}/${fileName}`;
        const { error } = await supabase.storage
          .from("datasheets")
          .upload(storagePath, buffer, { contentType: file.mimeType, upsert: true });
        if (error) {
          console.error(`[syncSeriesImages] upload ${fileName} failed:`, error.message);
          return null;
        }
        const { data } = supabase.storage.from("datasheets").getPublicUrl(storagePath);
        return versionedImageUrl(data.publicUrl, buffer);
      } catch (err) {
        console.error(
          `[syncSeriesImages] ${fileName} failed:`,
          err instanceof Error ? err.message : String(err),
        );
        return null;
      }
    }
    return null;
  }

  const [hero, coverProduct, architecture, hw1a, hw1b, hw2a, hw2b] =
    await Promise.all([
      pull("hero"),
      pull("cover_product"),
      pull("architecture"),
      pull("hw1_a"),
      pull("hw1_b"),
      pull("hw2_a"),
      pull("hw2_b"),
    ]);

  images.hero = hero;
  images.cover_product = coverProduct;
  images.architecture = architecture;

  const hw1 = [hw1a, hw1b].filter((u): u is string => !!u);
  const hw2 = [hw2a, hw2b].filter((u): u is string => !!u);
  if (hw1.length > 0 || baseModels.length > 0) {
    images.hw_pages.push({ subtitle: baseModels.join("/ "), images: hw1 });
  }
  if (hw2.length > 0 || wModels.length > 0) {
    images.hw_pages.push({ subtitle: wModels.join("/ "), images: hw2 });
  }

  return { images, folder_listed: true };
}
