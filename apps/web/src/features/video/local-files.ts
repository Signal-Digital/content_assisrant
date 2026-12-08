"use client";

/**
 * Les vidéos d'origine ne quittent jamais l'appareil. Pour pouvoir rouvrir un projet sans
 * resélectionner les fichiers, une copie est gardée dans l'espace privé du navigateur (OPFS),
 * propre à ce site et à cet appareil. Si le navigateur ne le permet pas, l'utilisateur
 * resélectionne simplement ses fichiers.
 */
const ROOT = "brio-video";

async function projectDir(projectId: string, create: boolean): Promise<FileSystemDirectoryHandle | null> {
  try {
    if (!navigator.storage?.getDirectory) return null;
    const root = await navigator.storage.getDirectory();
    const base = await root.getDirectoryHandle(ROOT, { create });
    return await base.getDirectoryHandle(projectId, { create });
  } catch {
    return null;
  }
}

export async function keepLocalCopy(projectId: string, clipId: string, file: File): Promise<boolean> {
  try {
    const dir = await projectDir(projectId, true);
    if (!dir) return false;
    void navigator.storage.persist?.().catch(() => {});
    const handle = await dir.getFileHandle(clipId, { create: true });
    const writable = await handle.createWritable();
    await file.stream().pipeTo(writable);
    return true;
  } catch {
    return false;
  }
}

export async function readLocalCopy(projectId: string, clipId: string, name: string): Promise<File | null> {
  try {
    const dir = await projectDir(projectId, false);
    if (!dir) return null;
    const file = await (await dir.getFileHandle(clipId)).getFile();
    return file.size > 0 ? new File([file], name, { type: file.type || "video/mp4", lastModified: file.lastModified }) : null;
  } catch {
    return null;
  }
}

export async function forgetLocalCopies(projectId: string, keep?: Set<string>): Promise<void> {
  try {
    const dir = await projectDir(projectId, false);
    if (!dir) return;
    if (!keep) {
      const root = await navigator.storage.getDirectory();
      await (await root.getDirectoryHandle(ROOT)).removeEntry(projectId, { recursive: true });
      return;
    }
    for await (const name of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) {
      if (!keep.has(name)) await dir.removeEntry(name).catch(() => {});
    }
  } catch {
    /* rien à nettoyer */
  }
}
