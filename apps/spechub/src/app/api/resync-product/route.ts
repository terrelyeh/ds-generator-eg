import { NextResponse } from "next/server";
import { createAdminClient } from "@eg/db/admin";
import { throwIfDbError } from "@eg/db/errors";
import { canClear, syncLocalizedHardwareImage, syncProductImages } from "@/lib/google/drive-images";
import { gate } from "@eg/auth/session";

/**
 * POST /api/resync-product?model=ECC500Z
 *
 * Triggers an immediate image-only resync for a single product: walks the
 * English DS Images folder AND every enabled locale's DS Images folder,
 * updates the products / product_translations rows, and propagates
 * deletes (file missing in Drive → DB field cleared).
 *
 * Does NOT re-read Google Sheets or touch spec data — use /api/sync for that.
 */
/**
 * Same image work as a line sync, for one product. Raised with it.
 */
export const maxDuration = 300;

export async function POST(request: Request) {
  const denied = await gate("sync.run");
  if (denied) return denied;
  const { searchParams } = new URL(request.url);
  const model = searchParams.get("model");
  if (!model) {
    return NextResponse.json({ error: "Missing ?model=" }, { status: 400 });
  }

  const supabase = createAdminClient();

  const { data: product, error: productError } = await supabase
    .from("products")
    .select("id, model_name, product_image, hardware_image, hardware_image_2, current_versions, product_line_id")
    .eq("model_name", model)
    .single();

  if (productError || !product) {
    return NextResponse.json(
      { error: `Product "${model}" not found` },
      { status: 404 },
    );
  }

  const { data: line } = await supabase
    .from("product_lines")
    .select("name, ds_images_folder_id")
    .eq("id", product.product_line_id)
    .single();

  if (!line?.ds_images_folder_id) {
    return NextResponse.json(
      { error: "Product line has no ds_images_folder_id configured" },
      { status: 400 },
    );
  }

  // English sync (handles product + hardware + delete propagation).
  //
  // Always forced: someone pressed a button because the picture is wrong.
  // The timestamp check would skip exactly that case — a file re-uploaded to
  // Drive keeps the modified time it had on the PM's disk, which can be older
  // than our last copy, and then no number of presses ever refreshes it.
  const imgResult = await syncProductImages(model, supabase, line.ds_images_folder_id, {
    force: true,
  });

  // `""`, never `null`: these columns are NOT NULL DEFAULT '' (pitfall #60).
  // Writing null raised 23502, and because nothing read the error the WHOLE
  // statement was dropped — including a perfectly good new URL for the other
  // column in the same object — while the response reported it as cleared.
  const imageUpdate: Record<string, string> = {};
  for (const field of ["product_image", "hardware_image", "hardware_image_2"] as const) {
    const url = imgResult[`${field}_url`];
    if (url) {
      if (url !== product[field]) imageUpdate[field] = url;
    } else if (canClear(imgResult, field) && product[field]) {
      imageUpdate[field] = "";
    }
  }
  if (Object.keys(imageUpdate).length > 0) {
    throwIfDbError(`${model} products image update`)(
      await supabase.from("products").update(imageUpdate).eq("id", product.id),
    );
  }

  // Per-locale hardware sync (updates product_translations.hardware_image
  // and clears it when the Drive file is gone)
  const enabledLocales = Object.keys(
    (product.current_versions as Record<string, string> | null) ?? {},
  ).filter((l) => l && l !== "en");

  const localeResults: Record<string, { url: string | null; folder_listed: boolean }> = {};
  for (const locale of enabledLocales) {
    try {
      const res = await syncLocalizedHardwareImage({
        modelName: model,
        locale,
        lineName: line.name,
        enDsImagesFolderId: line.ds_images_folder_id,
        supabase,
      });
      localeResults[locale] = res;
    } catch (err) {
      console.error(`resync ${locale} failed:`, err);
      localeResults[locale] = { url: null, folder_listed: false };
    }
  }

  return NextResponse.json({
    ok: true,
    model,
    english: {
      folder_listed: imgResult.folder_listed,
      folder_empty: imgResult.folder_empty,
      updated: Object.keys(imageUpdate).filter((k) => imageUpdate[k] !== ""),
      cleared: Object.keys(imageUpdate).filter((k) => imageUpdate[k] === ""),
      failed: imgResult.failed,
    },
    locales: localeResults,
  });
}
