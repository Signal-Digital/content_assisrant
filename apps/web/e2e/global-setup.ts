import {
  completeOnboarding,
  createTestUser,
  deleteTestUsers,
  seedDashboardData,
  grantCredits,
  seedGeneratorAccount,
  seedStripeTestPlans,
  setPlatformRole,
  seedStudioAccount,
} from "./supabase-admin";

export default async function globalSetup() {
  await deleteTestUsers();
  await createTestUser("alice", {
    full_name: "Alice Martin",
    company_name: "Boulangerie Alice",
  });
  await createTestUser("bruno", {
    full_name: "Bruno Petit",
    company_name: "Garage Bruno",
  });
  await createTestUser("mobile", {
    full_name: "Mona Mobile",
    company_name: "Fleurs Mona",
  });
  const novice = await createTestUser("novice", {
    full_name: "Nina Novice",
    company_name: "Atelier Nina",
  });
  await completeOnboarding(novice.email);
  const claire = await createTestUser("claire", {
    full_name: "Claire Dubois",
    company_name: "Cordonnerie Claire",
  });
  await seedDashboardData(claire.email);
  const gaston = await createTestUser("gaston", {
    full_name: "Gaston Lefèvre",
    company_name: "Pâtisserie Gaston",
  });
  // 7 crédits : idées (2) + idées en double envoi (2, payé une fois) + échec remboursé (0) + publication (3) = 0.
  await seedGeneratorAccount(gaston.email, 7);
  const pauline = await createTestUser("pauline", {
    full_name: "Pauline Roux",
    company_name: "Fleurs Pauline",
  });
  await seedStudioAccount(pauline.email);
  const ines = await createTestUser("ines", {
    full_name: "Inès Garnier",
    company_name: "Fleurs Inès",
  });
  await seedStudioAccount(ines.email);
  // 20 crédits : détourage (2) + résolution (1) + retouche en échec (0) + création (8) + retouche (8) = 19.
  await grantCredits(ines.email, 20, "e2e-studio-ia");
  const victor = await createTestUser("victor", {
    full_name: "Victor Lambert",
    company_name: "Fromagerie Victor",
  });
  await seedStudioAccount(victor.email);
  // Sous-titres d'une vidéo de moins d'une minute : 1 crédit.
  await grantCredits(victor.email, 3, "e2e-studio-video");
  // Abonnement : Zoé garde ses 30 crédits offerts à l'inscription ; Yann sert de témoin.
  const zoe = await createTestUser(
    "zoe",
    { full_name: "Zoé Laurent", company_name: "Épicerie Zoé" },
    { keepSignupBonus: true },
  );
  await completeOnboarding(zoe.email);
  const yann = await createTestUser("yann", {
    full_name: "Yann Morel",
    company_name: "Vélos Yann",
  });
  await completeOnboarding(yann.email);
  await seedStripeTestPlans();
  // Administration : Ada (administratrice, double authentification à activer) et Cyril (client).
  const ada = await createTestUser("ada", {
    full_name: "Ada Admin",
    company_name: "Équipe Brio",
  });
  await completeOnboarding(ada.email);
  await setPlatformRole(ada.email, "admin");
  const cyril = await createTestUser("cyril", {
    full_name: "Cyril Client",
    company_name: "Crêperie Cyril",
  });
  await seedGeneratorAccount(cyril.email, 10);
  // RGPD : Rita exporte puis supprime son compte et son entreprise.
  const rita = await createTestUser("rita", {
    full_name: "Rita Morel",
    company_name: "Boulangerie Rita",
  });
  await seedStudioAccount(rita.email);
}
