export type LocalUser = {
  username: string;
  createdAt: string;
};

type StoredLocalUser = LocalUser & {
  passwordHash: string;
};

const USERS_KEY = "markpage:local-users";
const CURRENT_USER_KEY = "markpage:local-current-user";

export function getCurrentLocalUser(): LocalUser | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(CURRENT_USER_KEY);
    return raw ? (JSON.parse(raw) as LocalUser) : null;
  } catch {
    return null;
  }
}

export async function loginOrCreateLocalUser(username: string, password: string): Promise<LocalUser> {
  const cleanUsername = username.trim();

  if (cleanUsername.length < 2) {
    throw new Error("idTooShort");
  }

  if (password.length < 4) {
    throw new Error("passwordTooShort");
  }

  const users = loadUsers();
  const passwordHash = await hashPassword(cleanUsername, password);
  const existing = users[cleanUsername.toLowerCase()];

  if (existing && existing.passwordHash !== passwordHash) {
    throw new Error("passwordMismatch");
  }

  const user: StoredLocalUser =
    existing ??
    {
      username: cleanUsername,
      passwordHash,
      createdAt: new Date().toISOString()
    };

  users[cleanUsername.toLowerCase()] = user;
  window.localStorage.setItem(USERS_KEY, JSON.stringify(users));
  window.localStorage.setItem(
    CURRENT_USER_KEY,
    JSON.stringify({
      username: user.username,
      createdAt: user.createdAt
    })
  );

  return {
    username: user.username,
    createdAt: user.createdAt
  };
}

export function logoutLocalUser() {
  window.localStorage.removeItem(CURRENT_USER_KEY);
}

function loadUsers(): Record<string, StoredLocalUser> {
  try {
    const raw = window.localStorage.getItem(USERS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, StoredLocalUser>) : {};
  } catch {
    return {};
  }
}

async function hashPassword(username: string, password: string) {
  const encoded = new TextEncoder().encode(`markpage:${username.toLowerCase()}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", encoded);

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
