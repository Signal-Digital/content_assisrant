import { createTestUser, deleteTestUsers } from "./supabase-admin";

export default async function globalSetup() {
  await deleteTestUsers();
  await createTestUser("alice", { full_name: "Alice Martin", company_name: "Boulangerie Alice" });
  await createTestUser("bruno", { full_name: "Bruno Petit", company_name: "Garage Bruno" });
  await createTestUser("mobile", { full_name: "Mona Mobile", company_name: "Fleurs Mona" });
}
