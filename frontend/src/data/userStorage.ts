import { user as demoUserData } from './mockData'

export interface AppUser {
  id?: number
  firstName: string
  lastName: string
  email: string
  password: string
}

export const demoUser: AppUser = demoUserData

const usersKey = 'sobreseguro-users-v1'
const currentUserKey = 'sobreseguro-current-user'
const legacyUserKeys = ['sobreseguro-registered-user', 'sobreseguro-user', 'storedUser']

function parseUser(value: string | null): AppUser | null {
  if (!value) return null
  try {
    const parsed = JSON.parse(value) as Partial<AppUser>
    if (
      typeof parsed.email !== 'string' ||
      typeof parsed.password !== 'string' ||
      typeof parsed.firstName !== 'string' ||
      typeof parsed.lastName !== 'string'
    ) {
      return null
    }
    return { ...parsed, email: parsed.email.trim().toLowerCase() } as AppUser
  } catch {
    return null
  }
}

function readUsers(): AppUser[] {
  const stored = window.localStorage.getItem(usersKey)
  let users: AppUser[] = []
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as unknown
      if (!Array.isArray(parsed)) {
        throw new Error('El formato de las cuentas locales no es válido.')
      }
      users = parsed as AppUser[]
    } catch (cause) {
      if (cause instanceof SyntaxError) {
        throw new Error('Las cuentas locales están dañadas y no se pudieron leer.')
      }
      throw cause
    }
  }

  for (const key of legacyUserKeys) {
    const legacyUser = parseUser(window.localStorage.getItem(key))
    if (legacyUser && !users.some(user => user.email === legacyUser.email)) {
      users.push(legacyUser)
    }
  }
  const demoUserIndex = users.findIndex(
    user => user.email.toLowerCase() === demoUser.email.toLowerCase(),
  )
  if (demoUserIndex < 0) {
    users.push(demoUser)
  } else {
    users[demoUserIndex] = { ...users[demoUserIndex], firstName: demoUser.firstName }
  }
  if (users.length > 0) writeUsers(users)
  return users
}

function writeUsers(users: AppUser[]) {
  window.localStorage.setItem(usersKey, JSON.stringify(users))
}

export function getRegisteredUsers(): AppUser[] {
  return readUsers()
}

export function findStoredUser(email: string): AppUser | null {
  const normalizedEmail = email.trim().toLowerCase()
  return readUsers().find(user => user.email.toLowerCase() === normalizedEmail) ?? null
}

export function getStoredUser(): AppUser | null {
  return parseUser(window.localStorage.getItem(currentUserKey))
}

export function saveStoredUser(user: AppUser) {
  const normalizedUser = { ...user, email: user.email.trim().toLowerCase() }
  const users = readUsers()
  const index = users.findIndex(existing => existing.email === normalizedUser.email)
  if (index >= 0) {
    users[index] = normalizedUser
  } else {
    users.push(normalizedUser)
  }
  writeUsers(users)
  window.localStorage.setItem(currentUserKey, JSON.stringify(normalizedUser))
  for (const key of legacyUserKeys) window.localStorage.removeItem(key)
}

export function signInUser(email: string, password: string) {
  const user = findStoredUser(email)
  if (!user || user.password !== password) {
    throw new Error('Correo o contraseña incorrectos.')
  }
  window.localStorage.setItem(currentUserKey, JSON.stringify(user))
}

export function signOutUser() {
  window.localStorage.removeItem(currentUserKey)
}
