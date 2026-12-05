/**
 * Deploys firestore.rules using the service account (no Firebase CLI needed).
 * Usage: npm run deploy:rules
 * Indexes still need the CLI: firebase deploy --only firestore:indexes
 */
import { readFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getSecurityRules } from "firebase-admin/security-rules";

const app = initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  }),
});

getSecurityRules(app)
  .releaseFirestoreRulesetFromSource(readFileSync("firestore.rules", "utf8"))
  .then((rs) => console.log(`✓ Firestore rules deployed (${rs.createTime})`))
  .catch((e) => {
    console.error("✗ Deploy failed:", e instanceof Error ? e.message : e);
    process.exit(1);
  });
