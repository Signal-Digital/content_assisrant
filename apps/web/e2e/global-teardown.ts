import { deleteTestUsers } from "./supabase-admin";

export default async function globalTeardown() {
  await deleteTestUsers();
}
