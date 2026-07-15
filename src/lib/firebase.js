import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth'

const firebaseConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId:             import.meta.env.VITE_FIREBASE_APP_ID,
}

const app  = initializeApp(firebaseConfig)
export const auth = getAuth(app)

const provider = new GoogleAuthProvider()
provider.setCustomParameters({ hd: 'connect.inc' })

export async function signInWithGoogle() {
  const result = await signInWithPopup(auth, provider)
  const email  = result.user.email || ''
  if (!email.endsWith('@connect.inc')) {
    await signOut(auth)
    throw new Error('Tu cuenta no tiene acceso a esta plataforma.')
  }
  return result.user
}

export { signOut }
