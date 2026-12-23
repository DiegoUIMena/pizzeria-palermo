/**
 * Script de migración completa: Development (pizzeria-palermo-17f6d) -> Production (palermo-pizzas-prod)
 *
 * Qué migra:
 * 1. Firestore: Todas las colecciones raíz y subcolecciones recursivamente,
 *    preservando Timestamp, GeoPoint, DocumentReference y reemplazando URLs del bucket de dev por prod.
 * 2. Firebase Storage: Todos los archivos del bucket de dev al bucket de prod,
 *    preservando contentType y metadata (incluidos tokens de descarga).
 * 3. Firebase Auth: Todos los usuarios con su mismo UID, email, datos y customClaims (rol admin).
 *
 * Requisitos:
 * - serviceAccountKey.json        (Development: pizzeria-palermo-17f6d)
 * - serviceAccountKey-prod.json   (Production:  palermo-pizzas-prod)
 *
 * Uso:
 *   node scripts/migrate-dev-to-prod.js --dry-run   (solo inspecciona sin escribir)
 *   node scripts/migrate-dev-to-prod.js             (ejecuta la migración completa)
 */

const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');

const isDryRun = process.argv.includes('--dry-run');

const rootDir = path.join(__dirname, '..');
const devKeyPath = path.join(rootDir, 'serviceAccountKey.json');
const prodKeyPath = path.join(rootDir, 'serviceAccountKey-prod.json');

if (!fs.existsSync(devKeyPath)) {
  console.error('❌ Falta serviceAccountKey.json (Development) en la raíz del proyecto.');
  process.exit(1);
}
if (!fs.existsSync(prodKeyPath)) {
  console.error('❌ Falta serviceAccountKey-prod.json (Production) en la raíz del proyecto.');
  console.error('   Descárgalo desde Firebase Console -> palermo-pizzas-prod -> Configuración -> Cuentas de servicio -> Generar nueva clave privada.');
  process.exit(1);
}

const devSA = require(devKeyPath);
const prodSA = require(prodKeyPath);

if (devSA.project_id === prodSA.project_id) {
  console.error(`❌ Ambos archivos apuntan al mismo proyecto (${devSA.project_id}). Abortando por seguridad.`);
  process.exit(1);
}

console.log('============================================================');
console.log(`🚀 MIGRACIÓN COMPLETA ${isDryRun ? '[MODO DRY-RUN / SIMULACIÓN]' : '[MODO REAL]'}`);
console.log(`   Origen (DEV):  ${devSA.project_id}`);
console.log(`   Destino (PROD): ${prodSA.project_id}`);
console.log('============================================================\n');

const devApp = admin.initializeApp({
  credential: admin.credential.cert(devSA),
}, 'dev');

const prodApp = admin.initializeApp({
  credential: admin.credential.cert(prodSA),
}, 'prod');

const devDb = devApp.firestore();
const prodDb = prodApp.firestore();
const devAuth = devApp.auth();
const prodAuth = prodApp.auth();

const DEV_PROJECT_ID = devSA.project_id;
const PROD_PROJECT_ID = prodSA.project_id;

/**
 * Transforma recursivamente valores de Firestore:
 * - Convierte DocumentReference del proyecto dev al proyecto prod.
 * - Reemplaza URLs de Storage que apunten al proyecto dev por el de prod.
 * - Preserva Timestamp, GeoPoint, Buffer/Uint8Array tal cual.
 */
function transformValue(val) {
  if (val === null || val === undefined) return val;

  // Timestamp o GeoPoint
  if (val instanceof admin.firestore.Timestamp || val instanceof admin.firestore.GeoPoint) {
    return val;
  }

  // DocumentReference -> convertir al proyecto destino
  if (val instanceof admin.firestore.DocumentReference) {
    return prodDb.doc(val.path);
  }

  // Buffer / Uint8Array
  if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
    return val;
  }

  // String -> reemplazar posibles URLs de Storage de dev por prod
  if (typeof val === 'string') {
    if (val.includes(DEV_PROJECT_ID)) {
      return val
        .replaceAll(`${DEV_PROJECT_ID}.firebasestorage.app`, `${PROD_PROJECT_ID}.firebasestorage.app`)
        .replaceAll(`${DEV_PROJECT_ID}.appspot.com`, `${PROD_PROJECT_ID}.appspot.com`);
    }
    return val;
  }

  // Array
  if (Array.isArray(val)) {
    return val.map(transformValue);
  }

  // Plain object
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = transformValue(v);
    }
    return out;
  }

  return val;
}

/**
 * Copia una colección y todas sus subcolecciones recursivamente
 */
async function copyCollection(devColRef, prodColRef, stats, depth = 0) {
  const indent = '  '.repeat(depth);
  const snapshot = await devColRef.get();
  const docs = snapshot.docs;

  console.log(`${indent}📂 ${devColRef.path}: ${docs.length} documentos`);
  stats.collections++;
  stats.documents += docs.length;

  const BATCH_SIZE = 400;
  let batch = prodDb.batch();
  let batchCount = 0;

  for (const docSnap of docs) {
    const data = transformValue(docSnap.data());
    const prodDocRef = prodColRef.doc(docSnap.id);

    if (!isDryRun) {
      batch.set(prodDocRef, data);
      batchCount++;

      if (batchCount >= BATCH_SIZE) {
        await batch.commit();
        batch = prodDb.batch();
        batchCount = 0;
      }
    }

    // Revisar subcolecciones del documento
    const subcollections = await docSnap.ref.listCollections();
    for (const subCol of subcollections) {
      await copyCollection(subCol, prodDocRef.collection(subCol.id), stats, depth + 1);
    }
  }

  if (!isDryRun && batchCount > 0) {
    await batch.commit();
  }
}

async function migrateFirestore() {
  console.log('\n--- 1. MIGRANDO FIRESTORE ---');
  const rootCollections = await devDb.listCollections();
  const stats = { collections: 0, documents: 0 };

  for (const col of rootCollections) {
    await copyCollection(col, prodDb.collection(col.id), stats, 0);
  }

  console.log(`✅ Firestore listo: ${stats.collections} colecciones/subcolecciones, ${stats.documents} documentos.`);
}

async function resolveBucket(app, projectId) {
  const candidates = [
    `${projectId}.firebasestorage.app`,
    `${projectId}.appspot.com`,
  ];
  for (const name of candidates) {
    try {
      const bucket = app.storage().bucket(name);
      const [exists] = await bucket.exists();
      if (exists) return bucket;
    } catch (_) {
      // probar siguiente candidato
    }
  }
  return null;
}

async function migrateStorage() {
  console.log('\n--- 2. MIGRANDO FIREBASE STORAGE ---');
  const devBucket = await resolveBucket(devApp, DEV_PROJECT_ID);
  const prodBucket = await resolveBucket(prodApp, PROD_PROJECT_ID);

  if (!devBucket) {
    console.log('ℹ️  No se encontró bucket de Storage en DEV. Se omite.');
    return;
  }
  if (!prodBucket) {
    console.log('⚠️  No se encontró bucket de Storage en PROD. Verifica que Storage esté habilitado en palermo-pizzas-prod.');
    return;
  }

  console.log(`   Bucket DEV:  ${devBucket.name}`);
  console.log(`   Bucket PROD: ${prodBucket.name}`);

  const [files] = await devBucket.getFiles();
  console.log(`   Archivos encontrados: ${files.length}`);

  let copied = 0;
  for (const file of files) {
    if (file.name.endsWith('/')) continue; // carpetas virtuales
    if (!isDryRun) {
      const [metadata] = await file.getMetadata();
      const [buffer] = await file.download();
      const destFile = prodBucket.file(file.name);
      await destFile.save(buffer, {
        metadata: {
          contentType: metadata.contentType,
          metadata: metadata.metadata || {},
        },
        resumable: false,
      });
    }
    copied++;
  }

  console.log(`✅ Storage listo: ${copied} archivos ${isDryRun ? 'detectados' : 'copiados'}.`);
}

async function migrateAuth() {
  console.log('\n--- 3. MIGRANDO USUARIOS (FIREBASE AUTH) ---');
  const allUsers = [];
  let nextPageToken;

  do {
    const result = await devAuth.listUsers(1000, nextPageToken);
    allUsers.push(...result.users);
    nextPageToken = result.pageToken;
  } while (nextPageToken);

  console.log(`   Usuarios encontrados en DEV: ${allUsers.length}`);

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const u of allUsers) {
    const role = u.customClaims?.role || 'sin rol';
    console.log(`   - ${u.email || u.uid} (UID: ${u.uid}, role: ${role})`);

    if (isDryRun) continue;

    try {
      // Verificar si ya existe en PROD
      let exists = false;
      try {
        await prodAuth.getUser(u.uid);
        exists = true;
      } catch (e) {
        if (e.code !== 'auth/user-not-found') throw e;
      }

      if (!exists) {
        const createPayload = {
          uid: u.uid,
          email: u.email,
          emailVerified: u.emailVerified,
          displayName: u.displayName,
          photoURL: u.photoURL,
          disabled: u.disabled,
        };
        if (u.phoneNumber) createPayload.phoneNumber = u.phoneNumber;
        await prodAuth.createUser(createPayload);
        created++;
      } else {
        updated++;
      }

      // Copiar customClaims (ej: { role: 'admin' })
      if (u.customClaims && Object.keys(u.customClaims).length > 0) {
        await prodAuth.setCustomUserClaims(u.uid, u.customClaims);
      }
    } catch (err) {
      console.error(`   ⚠️  Error migrando usuario ${u.email || u.uid}: ${err.message}`);
      skipped++;
    }
  }

  if (!isDryRun) {
    console.log(`✅ Auth listo: ${created} creados, ${updated} ya existían (claims actualizados), ${skipped} con error.`);
    console.log('ℹ️  Nota: Las contraseñas de Firebase Auth no son exportables vía Admin SDK sin los hash parameters.');
    console.log('   Si deseas conservar exactamente las mismas contraseñas, usa firebase auth:export / auth:import o restablece la clave de los admins en Firebase Console.');
  }
}

async function main() {
  try {
    await migrateFirestore();
    await migrateStorage();
    await migrateAuth();
    console.log('\n🎉 PROCESO FINALIZADO CON ÉXITO.');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ ERROR CRÍTICO EN MIGRACIÓN:', err);
    process.exit(1);
  }
}

main();
