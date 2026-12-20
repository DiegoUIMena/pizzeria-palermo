"use client"

import type React from "react"

import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { EmailAuthProvider, reauthenticateWithCredential, verifyBeforeUpdateEmail } from "firebase/auth"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  ArrowLeft,
  Save,
  User,
  Loader2,
  Package,
  Sparkles,
  Lock,
  CheckCircle2,
  RotateCcw,
  Mail,
  X,
} from "lucide-react"
import { useAuth } from "../../context/AuthContext"
import { toast } from "@/hooks/use-toast"

// Extrae los 8 dígitos locales del celular chileno (sin prefijo +56 9)
function extractLocalChileanPhone(rawPhone?: string): string {
  const digits = (rawPhone || "").replace(/\D/g, "")
  if (digits.startsWith("569") && digits.length >= 11) {
    return digits.slice(3, 11)
  }
  if (digits.startsWith("9") && digits.length === 9) {
    return digits.slice(1, 9)
  }
  return digits.slice(0, 8)
}

function formatChileanPhoneForStorage(local8Digits: string): string {
  const clean = local8Digits.replace(/\D/g, "").slice(0, 8)
  if (clean.length !== 8) return ""
  return `+56 9 ${clean.slice(0, 4)} ${clean.slice(4)}`
}

export default function PerfilPage() {
  const router = useRouter()
  const { user, firebaseUser, updateUser, isAuthenticated, isLoading: authLoading } = useAuth()
  const [isSaving, setIsSaving] = useState(false)
  const [isRedirecting, setIsRedirecting] = useState(false)

  // Estado del formulario principal
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [phoneLocal, setPhoneLocal] = useState("")
  const [formErrors, setFormErrors] = useState<{ name?: string; phone?: string }>({})

  // Estado para modal de cambio de correo (Opción B)
  const [showEmailModal, setShowEmailModal] = useState(false)
  const [newEmail, setNewEmail] = useState("")
  const [currentPassword, setCurrentPassword] = useState("")
  const [emailModalError, setEmailModalError] = useState("")
  const [isUpdatingEmail, setIsUpdatingEmail] = useState(false)
  const [emailVerificationSentTo, setEmailVerificationSentTo] = useState<string | null>(null)

  const canChangeEmail = useMemo(() => {
    return Boolean(firebaseUser?.providerData?.some((p) => p.providerId === "password"))
  }, [firebaseUser])

  // Esperar a que AuthContext termine de inicializar antes de redirigir
  useEffect(() => {
    if (authLoading) return

    if (!isAuthenticated) {
      setIsRedirecting(true)
      router.push("/auth?redirect=/perfil")
    } else if (user) {
      setName(user.name || "")
      const activeEmail = firebaseUser?.email || user.email || ""
      setEmail(activeEmail)
      setPhoneLocal(extractLocalChileanPhone(user.phone))
      setFormErrors({})

      // Si el usuario confirmó un cambio de correo en Firebase Auth, sincronizar Firestore
      if (firebaseUser?.email && user.email && firebaseUser.email !== user.email) {
        updateUser({ email: firebaseUser.email }).catch((err) =>
          console.error("Error sincronizando correo en Firestore:", err)
        )
      }
    }
  }, [authLoading, isAuthenticated, user, firebaseUser, router])

  // Detectar si el usuario realizó cambios respecto a los datos guardados
  const hasChanges = useMemo(() => {
    if (!user) return false
    const savedPhoneLocal = extractLocalChileanPhone(user.phone)
    return name.trim() !== (user.name || "").trim() || phoneLocal !== savedPhoneLocal
  }, [user, name, phoneLocal])

  const handleResetChanges = () => {
    if (!user) return
    setName(user.name || "")
    setPhoneLocal(extractLocalChileanPhone(user.phone))
    setFormErrors({})
  }

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 8)
    setPhoneLocal(digits)
    if (formErrors.phone) {
      setFormErrors((prev) => ({ ...prev, phone: undefined }))
    }
  }

  const validateForm = (): boolean => {
    const errors: { name?: string; phone?: string } = {}

    if (!name.trim()) {
      errors.name = "Por favor ingresa tu nombre completo."
    } else if (name.trim().length < 2) {
      errors.name = "El nombre debe tener al menos 2 caracteres."
    }

    if (phoneLocal.length !== 8) {
      errors.phone = "Ingresa los 8 dígitos de tu celular (ej: 12345678)."
    }

    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!hasChanges || isSaving) return

    if (!validateForm()) return

    setIsSaving(true)
    try {
      await updateUser({
        name: name.trim(),
        phone: formatChileanPhoneForStorage(phoneLocal),
      })

      toast({
        title: "Perfil actualizado",
        description: "Tus datos personales se guardaron correctamente.",
      })
    } catch (error) {
      console.error("Error al actualizar perfil:", error)
      toast({
        title: "No se pudieron guardar los cambios",
        description: "Ocurrió un problema de conexión. Por favor, inténtalo nuevamente.",
        variant: "destructive",
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleOpenEmailModal = () => {
    setNewEmail("")
    setCurrentPassword("")
    setEmailModalError("")
    setEmailVerificationSentTo(null)
    setShowEmailModal(true)
  }

  const handleChangeEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!firebaseUser || !firebaseUser.email) return

    const trimmedNewEmail = newEmail.trim().toLowerCase()
    if (!trimmedNewEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedNewEmail)) {
      setEmailModalError("Ingresa un correo electrónico válido.")
      return
    }
    if (trimmedNewEmail === firebaseUser.email.toLowerCase()) {
      setEmailModalError("El nuevo correo debe ser diferente a tu correo actual.")
      return
    }
    if (!currentPassword) {
      setEmailModalError("Ingresa tu contraseña actual para confirmar tu identidad.")
      return
    }

    setIsUpdatingEmail(true)
    setEmailModalError("")
    try {
      const credential = EmailAuthProvider.credential(firebaseUser.email, currentPassword)
      await reauthenticateWithCredential(firebaseUser, credential)
      await verifyBeforeUpdateEmail(firebaseUser, trimmedNewEmail)

      setEmailVerificationSentTo(trimmedNewEmail)
      toast({
        title: "Enlace de verificación enviado",
        description: `Revisa tu bandeja en ${trimmedNewEmail} para confirmar el cambio.`,
      })
    } catch (error: any) {
      console.error("Error al solicitar cambio de correo:", error)
      const code = error?.code || ""
      if (code === "auth/wrong-password" || code === "auth/invalid-credential") {
        setEmailModalError("La contraseña actual es incorrecta.")
      } else if (code === "auth/email-already-in-use") {
        setEmailModalError("Ese correo electrónico ya está registrado en otra cuenta.")
      } else if (code === "auth/invalid-email") {
        setEmailModalError("El formato del nuevo correo electrónico no es válido.")
      } else if (code === "auth/too-many-requests") {
        setEmailModalError("Demasiados intentos. Espera unos minutos e inténtalo nuevamente.")
      } else {
        setEmailModalError("No se pudo iniciar el cambio de correo. Inténtalo nuevamente.")
      }
    } finally {
      setIsUpdatingEmail(false)
    }
  }

  // Mostrar loading mientras AuthContext inicializa, se redirige o no hay usuario
  if (authLoading || !isAuthenticated || isRedirecting || !user) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <main className="flex-1 container mx-auto px-4 py-12 flex items-center justify-center">
          <div className="max-w-2xl mx-auto text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-pink-500 mx-auto mb-4"></div>
            <p className="text-gray-600">Cargando perfil...</p>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">

      <main className="flex-1 container mx-auto px-4 py-8 md:py-12">
        <div className="max-w-2xl mx-auto space-y-6">
          {/* Cabecera de la sección */}
          <div className="bg-white rounded-2xl shadow-xl p-6 md:p-8">
            <Link
              href="/"
              className="inline-flex items-center text-gray-600 mb-4 hover:text-pink-600 transition-colors text-sm font-medium"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Volver al inicio
            </Link>
            <h1 className="text-3xl font-bold text-gray-800">Mi Perfil</h1>
            <p className="text-gray-600 text-sm md:text-base mt-1">
              Administra tus datos personales y accede rápidamente a tu cuenta
            </p>
          </div>

          {/* Resumen rápido de cuenta y accesos directos */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Link
              href="/perfil/puntos"
              className="bg-white rounded-2xl border border-pink-100 p-4 shadow-sm hover:shadow-md hover:border-pink-300 transition-all flex items-center gap-3.5 group"
            >
              <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-pink-50 flex items-center justify-center border border-pink-100">
                <img
                  src="/iconos/puntos.webp"
                  alt="Puntos Palermo"
                  className="w-8 h-8 object-contain group-hover:scale-105 transition-transform"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-gray-800 text-sm group-hover:text-pink-600 transition-colors">
                    Puntos Palermo
                  </span>
                  <Sparkles className="w-3.5 h-3.5 text-pink-500" />
                </div>
                {user.rut ? (
                  <p className="text-xs text-green-700 font-medium flex items-center gap-1 mt-0.5 truncate">
                    <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                    Activa · RUT {user.rut}
                  </p>
                ) : (
                  <p className="text-xs text-pink-600 font-medium mt-0.5">
                    Activa tu cuenta con tu RUT
                  </p>
                )}
              </div>
            </Link>

            <Link
              href="/pedidos"
              className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm hover:shadow-md hover:border-pink-300 transition-all flex items-center gap-3.5 group"
            >
              <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-gray-100 flex items-center justify-center text-gray-600 group-hover:bg-pink-50 group-hover:text-pink-600 transition-colors">
                <Package className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="font-bold text-gray-800 text-sm group-hover:text-pink-600 transition-colors block">
                  Mis Pedidos
                </span>
                <p className="text-xs text-gray-500 mt-0.5">
                  Revisa tu estado o repite un pedido
                </p>
              </div>
            </Link>
          </div>

          {/* Formulario de información personal */}
          <Card className="border-gray-200 rounded-2xl overflow-hidden shadow-md">
            <CardHeader className="bg-gray-50 border-b border-gray-200">
              <div className="flex items-center">
                <User className="h-5 w-5 text-pink-600 mr-2" />
                <CardTitle className="text-xl text-gray-800">Información Personal</CardTitle>
              </div>
              <CardDescription className="text-gray-600">
                Estos datos se utilizan para contactarte y agilizar tus pedidos
              </CardDescription>
            </CardHeader>

            <form onSubmit={handleSubmit} noValidate>
              <CardContent className="pt-6 space-y-5">
                {/* Nombre completo */}
                <div className="space-y-1.5">
                  <Label htmlFor="name" className="text-gray-700 font-medium">
                    Nombre completo <span className="text-pink-600">*</span>
                  </Label>
                  <Input
                    id="name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value)
                      if (formErrors.name) setFormErrors((prev) => ({ ...prev, name: undefined }))
                    }}
                    placeholder="Ej: Juan Pérez"
                    required
                    aria-invalid={!!formErrors.name}
                    className={formErrors.name ? "border-red-400 focus-visible:ring-red-400" : ""}
                  />
                  {formErrors.name && (
                    <p className="text-xs text-red-600 font-medium">{formErrors.name}</p>
                  )}
                </div>

                {/* Correo electrónico */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="email" className="text-gray-700 font-medium flex items-center gap-1.5">
                      Correo electrónico
                      <Lock className="w-3.5 h-3.5 text-gray-400" />
                    </Label>
                    {canChangeEmail && (
                      <button
                        type="button"
                        onClick={handleOpenEmailModal}
                        className="text-xs font-semibold text-pink-600 hover:text-pink-700 hover:underline transition-colors cursor-pointer"
                      >
                        Cambiar correo
                      </button>
                    )}
                  </div>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    disabled
                    readOnly
                    className="bg-gray-100 text-gray-600 cursor-not-allowed border-gray-200"
                  />
                  <p className="text-xs text-gray-500">
                    {canChangeEmail
                      ? "Este es tu correo de acceso. Si lo cambias, deberás confirmar el nuevo correo."
                      : "Tu cuenta está vinculada a Google, por lo que el correo se gestiona desde tu cuenta de Google."}
                  </p>
                </div>

                {/* Teléfono obligatorio con prefijo fijo +56 9 */}
                <div className="space-y-1.5">
                  <Label htmlFor="phone" className="text-gray-700 font-medium">
                    Teléfono de contacto <span className="text-pink-600">*</span>
                  </Label>
                  <div className="flex items-stretch">
                    <span className="inline-flex items-center px-3.5 rounded-l-md border border-r-0 border-gray-200 bg-gray-100 text-gray-700 font-semibold text-sm select-none whitespace-nowrap shrink-0">
                      +56 9
                    </span>
                    <Input
                      id="phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={8}
                      value={phoneLocal}
                      onChange={handlePhoneChange}
                      placeholder="12345678"
                      required
                      aria-invalid={!!formErrors.phone}
                      className={`rounded-l-none ${
                        formErrors.phone ? "border-red-400 focus-visible:ring-red-400" : ""
                      }`}
                    />
                  </div>
                  <p className="text-xs text-gray-500">
                    El repartidor se comunicará a este número para entregar tu pedido.
                  </p>
                  {formErrors.phone && (
                    <p className="text-xs text-red-600 font-medium">{formErrors.phone}</p>
                  )}
                </div>
              </CardContent>

              <CardFooter className="flex flex-col-reverse sm:flex-row justify-between items-stretch sm:items-center gap-3 border-t border-gray-200 pt-4 bg-gray-50">
                <div>
                  {hasChanges && !isSaving && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={handleResetChanges}
                      className="w-full sm:w-auto text-gray-600 hover:text-gray-900"
                    >
                      <RotateCcw className="mr-2 h-4 w-4" />
                      Descartar cambios
                    </Button>
                  )}
                </div>

                <Button
                  type="submit"
                  disabled={!hasChanges || isSaving}
                  className="w-full sm:w-auto bg-pink-600 text-white hover:bg-pink-700 font-bold py-3 px-8 rounded-lg shadow-md hover:shadow-lg transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Guardando...
                    </>
                  ) : (
                    <>
                      <Save className="mr-2 h-4 w-4" />
                      Guardar Cambios
                    </>
                  )}
                </Button>
              </CardFooter>
            </form>
          </Card>
        </div>
      </main>

      {/* Modal para cambiar correo electrónico con verificación */}
      {showEmailModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full border-2 border-pink-100 shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            <button
              type="button"
              onClick={() => setShowEmailModal(false)}
              aria-label="Cerrar"
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 p-1.5 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {emailVerificationSentTo ? (
              <div className="text-center space-y-5 py-2">
                <div className="inline-flex items-center justify-center bg-green-100 p-4 rounded-full text-green-600 shadow-sm">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-2xl font-black text-gray-900">¡Revisa tu nuevo correo!</h3>
                  <p className="text-sm text-gray-600 leading-relaxed">
                    Enviamos un enlace de verificación a{" "}
                    <span className="font-bold text-gray-900">{emailVerificationSentTo}</span>. Haz clic en ese
                    enlace para completar el cambio de correo.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEmailModal(false)}
                  className="w-full bg-pink-600 hover:bg-pink-700 text-white font-bold py-3 px-4 rounded-xl shadow-md transition-all cursor-pointer text-sm"
                >
                  Entendido
                </button>
              </div>
            ) : (
              <form onSubmit={handleChangeEmailSubmit} className="space-y-5" noValidate>
                <div className="text-center space-y-2">
                  <div className="inline-flex items-center justify-center bg-pink-50 p-3.5 rounded-full text-pink-600 border border-pink-100">
                    <Mail className="w-7 h-7" />
                  </div>
                  <h3 className="text-2xl font-black text-gray-900">Cambiar correo electrónico</h3>
                  <p className="text-xs sm:text-sm text-gray-600">
                    Por seguridad, confirma tu contraseña actual y te enviaremos un enlace de verificación al nuevo
                    correo.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="new-email" className="text-gray-700 font-medium">
                      Nuevo correo electrónico <span className="text-pink-600">*</span>
                    </Label>
                    <Input
                      id="new-email"
                      type="email"
                      value={newEmail}
                      onChange={(e) => {
                        setNewEmail(e.target.value)
                        if (emailModalError) setEmailModalError("")
                      }}
                      placeholder="nuevo@correo.com"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="current-password" className="text-gray-700 font-medium">
                      Contraseña actual <span className="text-pink-600">*</span>
                    </Label>
                    <Input
                      id="current-password"
                      type="password"
                      value={currentPassword}
                      onChange={(e) => {
                        setCurrentPassword(e.target.value)
                        if (emailModalError) setEmailModalError("")
                      }}
                      placeholder="Ingresa tu contraseña actual"
                      required
                    />
                  </div>

                  {emailModalError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                      {emailModalError}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <Button
                    type="submit"
                    disabled={isUpdatingEmail}
                    className="w-full bg-pink-600 hover:bg-pink-700 text-white font-bold py-3 rounded-xl shadow-md"
                  >
                    {isUpdatingEmail ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Enviando verificación...
                      </>
                    ) : (
                      "Enviar enlace de verificación"
                    )}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setShowEmailModal(false)}
                    disabled={isUpdatingEmail}
                    className="w-full text-gray-500 hover:text-gray-700 font-semibold py-2 text-sm cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

    </div>
  )
}