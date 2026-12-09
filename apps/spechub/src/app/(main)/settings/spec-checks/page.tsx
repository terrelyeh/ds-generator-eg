import { requirePagePermission } from "@eg/auth/page-guards";
import { SpecChecksEditor } from "@/components/settings/spec-checks-editor";

export default async function SpecChecksPage() {
  await requirePagePermission("spec_checks.edit");
  return (
    <div className="mx-auto max-w-[1100px] px-6 py-8">
      <SpecChecksEditor />
    </div>
  );
}
