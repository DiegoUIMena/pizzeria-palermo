"use client"

import { createContext, useContext, useState, useEffect, type ReactNode } from "react"
import {
  type User as FirebaseUser,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
} from "firebase/auth"
import { doc, getDoc } from "firebase/firestore"
import { adminAuth, adminDb } from "@/lib/firebase-admin-client"

export interface AdminUser {
  id: string
  name: string
  email: string
  phone?: string
  address?: string
  rut?: string
  role: "admin" | "staff" | "customer"
}

interface AdminAuthState {
  user: AdminUser | null
  firebaseUser: FirebaseUser | null
  isAuthenticated: boolean
  isLoading: boolean
}

interface AdminAuthContextType extends AdminAuthState {
  loginAdmin: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AdminAuthContext = createContext<AdminAuthContextType | null>(null)

async function resolveAdminUser(fbUser: FirebaseUser): Promise<AdminUser | null> {
  try {
    const tokenResult = await fbUser.getIdTokenResult()
    const claimRole = tokenResult.claims?.role as string | undefined

    const userDocRef = doc(adminDb, "users", fbUser.uid)
    const userDoc = await getDoc(userDocRef)
    const data = userDoc.exists() ? userDoc.data() : {}

    const role = (data?.role || claimRole || "customer") as "admin" | "staff" | "customer"
    if (role !== "admin" && role !== "staff") {
      return null
    }

    return {
      id: fbUser.uid,
      name: data?.name || fbUser.displayName || fbUser.email?.split("@")[0] || "Administrador",
      email: fbUser.email || data?.email || "",
      phone: data?.phone,
      address: data?.address,
      rut: data?.rut,
      role,
    }
  } catch (error) {
    console.error("Error al resolver perfil de administrador:", error)
    return null
  }
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AdminAuthState>({
    user: null,
    firebaseUser: null,
    isAuthenticated: false,
    isLoading: true,
  })

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(adminAuth, async (fbUser) => {
      if (!fbUser) {
        setState({
          user: null,
          firebaseUser: null,
          isAuthenticated: false,
          isLoading: false,
        })
        return
      }

      const adminUser = await resolveAdminUser(fbUser)
      if (!adminUser) {
        // Si la sesión en adminAuth no tiene rol admin/staff, cerrarla inmediatamente
        await signOut(adminAuth).catch(() => {})
        setState({
          user: null,
          firebaseUser: null,
          isAuthenticated: false,
          isLoading: false,
        })
        return
      }

      setState({
        user: adminUser,
        firebaseUser: fbUser,
        isAuthenticated: true,
        isLoading: false,
      })
    })

    return () => unsubscribe()
  }, [])

  const loginAdmin = async (email: string, password: string): Promise<void> => {
    await setPersistence(adminAuth, browserLocalPersistence)
    const credential = await signInWithEmailAndPassword(adminAuth, email.trim(), password)
    const adminUser = await resolveAdminUser(credential.user)

    if (!adminUser) {
      await signOut(adminAuth).catch(() => {})
      throw new Error("No tienes permisos de administrador para acceder a este panel.")
    }

    setState({
      user: adminUser,
      firebaseUser: credential.user,
      isAuthenticated: true,
      isLoading: false,
    })
  }

  const logout = async (): Promise<void> => {
    await signOut(adminAuth)
    setState({
      user: null,
      firebaseUser: null,
      isAuthenticated: false,
      isLoading: false,
    })
  }

  return (
    <AdminAuthContext.Provider value={{ ...state, loginAdmin, logout }}>
      {children}
    </AdminAuthContext.Provider>
  )
}

export function useAdminAuth(): AdminAuthContextType {
  const ctx = useContext(AdminAuthContext)
  if (!ctx) {
    throw new Error("useAdminAuth debe usarse dentro de un AdminAuthProvider")
  }
  return ctx
}
