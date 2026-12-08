import { completeOnboarding, createTestUser, deleteTestUsers, seedDashboardData } from "./supabase-admin";

export default async function globalSetup() {
  await deleteTestUsers();
  await createTestUser("alice", { full_name: "Alice Martin", company_name: "Boulangerie Alice" });
  await createTestUser("bruno", { full_name: "Bruno Petit", company_name: "Garage Bruno" });
  await createTestUser("mobile", { full_name: "Mona Mobile", company_name: "Fleurs Mona" });
  const novice = await createTestUser("novice", { full_name: "Nina Novice", company_name: "Atelier Nina" });
  await completeOnboarding(novice.email);
  const claire = await createTestUser("claire", { full_name: "Claire Dubois", company_name: "Cordonnerie Claire" });
  await seedDashboardData(claire.email);
}
