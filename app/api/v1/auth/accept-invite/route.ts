import { fail } from "@/lib/server/api";

export function POST() {
  return fail(410, "INVITATION_RETIRED", "Undangan akun sudah dihentikan.");
}
