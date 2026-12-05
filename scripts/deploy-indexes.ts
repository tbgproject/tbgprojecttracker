/**
 * Creates the composite indexes in firestore.indexes.json via the Firestore Admin REST API,
 * using the service account (no Firebase CLI needed). Existing indexes are skipped.
 * Usage: npm run deploy:indexes
 */
import { readFileSync } from "node:fs";
import { cert } from "firebase-admin/app";

type Field = { fieldPath: string; order?: string; arrayConfig?: string };
type Index = { collectionGroup: string; queryScope: string; fields: Field[] };
type FieldOverride = {
  collectionGroup: string;
  fieldPath: string;
  indexes: { queryScope: string; order?: string; arrayConfig?: string }[];
};

async function main() {
  const projectId = process.env.FIREBASE_PROJECT_ID!;
  const credential = cert({
    projectId,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  });
  const { access_token } = await credential.getAccessToken();
  const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/collectionGroups`;
  const { indexes, fieldOverrides = [] } = JSON.parse(
    readFileSync("firestore.indexes.json", "utf8"),
  ) as {
    indexes: Index[];
    fieldOverrides?: FieldOverride[];
  };

  for (const idx of indexes) {
    const label = `${idx.collectionGroup}(${idx.fields.map((f) => `${f.fieldPath} ${f.order ?? f.arrayConfig}`).join(", ")})`;
    const res = await fetch(`${base}/${idx.collectionGroup}/indexes`, {
      method: "POST",
      headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ queryScope: idx.queryScope, fields: idx.fields }),
    });
    if (res.ok) console.log(`✓ building ${label}`);
    else if (res.status === 409) console.log(`• exists ${label}`);
    else {
      console.error(`✗ ${label}: ${res.status} ${(await res.text()).slice(0, 300)}`);
      process.exitCode = 1;
    }
  }
  for (const f of fieldOverrides) {
    const label = `${f.collectionGroup}.${f.fieldPath} (single-field overrides)`;
    const res = await fetch(
      `${base}/${f.collectionGroup}/fields/${f.fieldPath}?updateMask=indexConfig`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          indexConfig: {
            indexes: f.indexes.map((i) => ({
              queryScope: i.queryScope,
              fields: [
                {
                  fieldPath: f.fieldPath,
                  ...(i.order ? { order: i.order } : { arrayConfig: i.arrayConfig }),
                },
              ],
            })),
          },
        }),
      },
    );
    if (res.ok) console.log(`✓ updating ${label}`);
    else {
      console.error(`✗ ${label}: ${res.status} ${(await res.text()).slice(0, 300)}`);
      process.exitCode = 1;
    }
  }
  console.log("Indexes can take a few minutes to finish building.");
}

main().catch((e) => {
  console.error("✗", e instanceof Error ? e.message : e);
  process.exit(1);
});
