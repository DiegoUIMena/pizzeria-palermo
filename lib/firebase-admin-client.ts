import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app"
import { getAuth, browserLocalPersistence, setPersistence } from "firebase/auth"
import { getFirestore } from "firebase/firestore"
import { getStorage } from "firebase/storage"
import { getFunctions } from "firebase/functions"
import { firebaseConfig } from "./firebase"

/**
 * Nombre de la instancia secundaria de Firebase exclusiva para el panel Admin.
 * Al usar una app nombrada distinta de "[DEFAULT]", Firebase Auth almacena la
 * sesión del administrador bajo una clave independiente en el navegador,
 * evitando que iniciar sesión en /admin abra automáticamente sesión en el
 * sitio público (y viceversa).
 */
export const ADMIN_FIREBASE_APP_NAME = "admin"

let adminApp: FirebaseApp
try {
  const existing = getApps().find((a) => a.name === ADMIN_FIREBASE_APP_NAME)
  adminApp = existing ? getApp(ADMIN_FIREBASE_APP_NAME) : initializeApp(firebaseConfig, ADMIN_FIREBASE_APP_NAME)
} catch (error) {
  console.error("Error al inicializar Firebase Admin (cliente):", error)
  throw new Error("No se pudo inicializar la sesión independiente del panel administrador.")
}

export const adminAuth = getAuth(adminApp)
export const adminDb = getFirestore(adminApp)
export const adminStorage = getStorage(adminApp)
export const adminFunctions = getFunctions(adminApp)

// Mantener la sesión del administrador abierta hasta que cierre sesión manualmente
if (typeof window !== "undefined") {
  setPersistence(adminAuth, browserLocalPersistence).catch((error) => {
    console.warn("No se pudo establecer persistencia local para adminAuth:", error)
  })
}

export default adminApp
